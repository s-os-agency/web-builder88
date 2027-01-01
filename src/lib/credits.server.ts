/** Server-only Neon Postgres wallet, verified payments, invitation cards, gift cards and rate limits.
 * Direct Postgres SQL via node-postgres — no Supabase, no PostgREST, no Cloudflare bindings.
 * Never trusts browser balances or amounts; money only moves inside atomic Postgres functions. */
import { ensureDatabase, queryOne, queryRows, callJsonFunction, callFunction } from "./neon-db.server";
import { CREDIT_PACKS, REFERRAL_BONUS_CREDITS, REFERRAL_WINDOW_HOURS, STARTER_FREE_CREDITS, estimateGenerationCredits, packById } from "./credit-packs";
import { createIntent as ziinaCreateIntent, getIntent as ziinaGetIntent, isPaidIntentExact } from "./ziina.server";
import { captureOrder, createOrder as paypalCreateOrder, getOrder as paypalGetOrder, isOrderPaidExact, paypalConfigured, verifyWebhookSignature } from "./paypal.server";

export { CREDIT_PACKS, REFERRAL_BONUS_CREDITS, STARTER_FREE_CREDITS };

export type WalletRow = {
  id: string;
  credits: number;
  invitation_code: string;
  bound_inviter_code: string | null;
  bound_at: string | null;
  referral_reward_claimed: boolean;
  created_at: string | Date;
};

type OrderRow = {
  id: string;
  wallet_id: string;
  pack_id: string;
  pack_name: string;
  kind: "topup" | "gift";
  provider: "ziina" | "paypal";
  currency: string;
  amount_minor: number;
  credits: number;
  status: string;
  provider_ref: string | null;
  gift_card_id: string | null;
};

export class BillingError extends Error {
  constructor(message: string, public status = 400) { super(message); }
}

const WALLET_COOKIE = "b88_wallet";
const ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const encoder = new TextEncoder();
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function ziinaConfigured(): boolean {
  return Boolean(process.env["ZIINA_API_KEY"]?.trim());
}

function hex(buf: ArrayBuffer | Uint8Array): string {
  return Array.from(buf instanceof Uint8Array ? buf : new Uint8Array(buf)).map((b) => b.toString(16).padStart(2, "0")).join("");
}

export async function sha256Hex(input: string): Promise<string> {
  return hex(await crypto.subtle.digest("SHA-256", encoder.encode(input)));
}

function safeEqualHex(a: string, b: string): boolean {
  const x = a.toLowerCase(), y = b.toLowerCase();
  if (x.length !== y.length || !x.length) return false;
  let diff = 0;
  for (let i = 0; i < x.length; i++) diff |= x.charCodeAt(i) ^ y.charCodeAt(i);
  return diff === 0;
}

async function hmacSha256Hex(secret: string, body: string): Promise<string> {
  const key = await crypto.subtle.importKey("raw", encoder.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return hex(await crypto.subtle.sign("HMAC", key, encoder.encode(body)));
}

function randomHex(bytes = 32): string {
  const b = new Uint8Array(bytes);
  crypto.getRandomValues(b);
  return hex(b);
}

function randomCodeSuffix(len: number): string {
  const b = new Uint8Array(len);
  crypto.getRandomValues(b);
  return Array.from(b).map((x) => ALPHABET[x % ALPHABET.length]).join("");
}

function clientIp(request: Request): string {
  return (request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || request.headers.get("x-real-ip") || "unknown").slice(0, 100);
}

function readCookie(request: Request, name: string): string | null {
  const raw = request.headers.get("cookie") ?? "";
  for (const part of raw.split(";")) {
    const [k, ...rest] = part.trim().split("=");
    if (k === name) return decodeURIComponent(rest.join("="));
  }
  return null;
}

function makeWalletCookie(request: Request, rawToken: string): string {
  const secure = new URL(request.url).protocol === "https:" ? "; Secure" : "";
  return `${WALLET_COOKIE}=${encodeURIComponent(rawToken)}; Path=/; Max-Age=31536000; HttpOnly; SameSite=Lax${secure}`;
}

export async function billingReady(force = false): Promise<boolean> {
  return ensureDatabase(force);
}

export async function getOrCreateWallet(request: Request): Promise<{ wallet: WalletRow; setCookie: string | null }> {
  if (!(await billingReady())) throw new BillingError("The billing database isn't reachable yet. Check DATABASE_URL on the server.", 503);
  const rawCookie = readCookie(request, WALLET_COOKIE);
  if (rawCookie && rawCookie.length >= 32) {
    const tokenHash = await sha256Hex(rawCookie);
    const w = await queryOne<WalletRow>("SELECT id, credits, invitation_code, bound_inviter_code, bound_at, referral_reward_claimed, created_at FROM b88_credit_wallets WHERE token_hash = $1 LIMIT 1", [tokenHash]);
    if (w) return { wallet: w, setCookie: null };
  }

  // Free starter credits have per-IP and global daily caps so clearing cookies cannot farm them.
  const ipHash = await sha256Hex(clientIp(request));
  const cutoff = new Date(Date.now() - 24 * 3600 * 1000);
  const [ipRow, globalRow] = await Promise.all([
    queryOne<{ n: number }>("SELECT count(*)::int AS n FROM b88_credit_wallets WHERE ip_hash = $1 AND starter_granted = true AND created_at > $2", [ipHash, cutoff]),
    queryOne<{ n: number }>("SELECT count(*)::int AS n FROM b88_credit_wallets WHERE starter_granted = true AND created_at > $1", [cutoff]),
  ]);
  const maxDailyFreeWallets = Math.max(1, Math.floor(Number(process.env["B88_MAX_DAILY_FREE_CREDITS"] || 15000) / STARTER_FREE_CREDITS));
  const giveStarter = Number(ipRow?.n ?? 0) < 3 && Number(globalRow?.n ?? 0) < maxDailyFreeWallets;
  const rawToken = randomHex(32);
  const tokenHash = await sha256Hex(rawToken);

  for (let attempt = 0; attempt < 6; attempt++) {
    const code = `B88-${randomCodeSuffix(6)}`;
    try {
      const w = await queryOne<WalletRow>(
        "INSERT INTO b88_credit_wallets (token_hash, credits, starter_granted, invitation_code, ip_hash) VALUES ($1, $2, $3, $4, $5) RETURNING id, credits, invitation_code, bound_inviter_code, bound_at, referral_reward_claimed, created_at",
        [tokenHash, giveStarter ? STARTER_FREE_CREDITS : 0, giveStarter, code, ipHash],
      );
      if (!w) throw new Error("No wallet returned");
      if (giveStarter) {
        await queryRows("INSERT INTO b88_credit_ledger (wallet_id, delta, reason, ref, balance_after) VALUES ($1, $2, $3, $4, $5) ON CONFLICT DO NOTHING", [w.id, STARTER_FREE_CREDITS, "Welcome starter credits", "welcome", STARTER_FREE_CREDITS]).catch(() => undefined);
      }
      return { wallet: w, setCookie: makeWalletCookie(request, rawToken) };
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      if (/invitation_code|duplicate key.*invitation/i.test(msg)) continue;
      const again = await queryOne<WalletRow>("SELECT id, credits, invitation_code, bound_inviter_code, bound_at, referral_reward_claimed, created_at FROM b88_credit_wallets WHERE token_hash = $1 LIMIT 1", [tokenHash]).catch(() => null);
      if (again) return { wallet: again, setCookie: makeWalletCookie(request, rawToken) };
      throw new BillingError("Could not create your wallet. Please try again.", 500);
    }
  }
  throw new BillingError("Could not allocate an invitation code. Please retry.", 500);
}

const memBuckets = new Map<string, { start: number; hits: number }>();
export async function checkRateLimit(key: string, windowSeconds: number, maxHits: number): Promise<boolean> {
  if (await billingReady()) {
    try {
      const r = await callFunction("b88_check_rate_limit", { p_key: key, p_window_seconds: windowSeconds, p_max_hits: maxHits });
      if (typeof r === "boolean") return r;
    } catch { /* fall back to in-memory burst limiter */ }
  }
  const now = Date.now();
  const cur = memBuckets.get(key);
  if (!cur || cur.start < now - windowSeconds * 1000) { memBuckets.set(key, { start: now, hits: 1 }); return true; }
  cur.hits++;
  return cur.hits <= maxHits;
}

export type GenerationGate =
  | { ok: false; response: Response }
  | { ok: true; headers: Record<string, string>; onEmpty?: () => Promise<void> };

export async function gateGeneration(input: { request: Request; choice: string; mode: "build" | "discuss" | "goal" }): Promise<GenerationGate> {
  const ipHash = await sha256Hex(clientIp(input.request));
  const allowed = await checkRateLimit(`gen:${ipHash}`, 60, 15);
  if (!allowed) {
    return { ok: false, response: Response.json({ error: "rate_limited", message: "Too many builds in one minute — please wait a moment and try again." }, { status: 429 }) };
  }
  const enforce = process.env["B88_BILLING_ENFORCEMENT"]?.trim().toLowerCase();
  if (!(await billingReady()) || enforce === "false" || enforce === "off") return { ok: true, headers: {} };

  const { wallet, setCookie } = await getOrCreateWallet(input.request);
  const cost = estimateGenerationCredits(input.choice, input.mode);
  const ref = crypto.randomUUID();
  let result: Record<string, unknown> = {};
  try {
    result = await callJsonFunction("b88_spend_credits", { p_wallet: wallet.id, p_amount: cost, p_reason: `Builder88 ${input.mode} (${input.choice})`, p_ref: ref });
  } catch { result = {}; }
  const headers: Record<string, string> = { "x-builder88-credits-balance": String(result["balance"] ?? wallet.credits) };
  if (setCookie) headers["set-cookie"] = setCookie;

  if (!result["applied"]) {
    return {
      ok: false,
      response: Response.json(
        { error: "insufficient_credits", message: "You're out of build credits. Get a credit pack or redeem a gift/invitation card to keep building.", balance: result["balance"] ?? wallet.credits },
        { status: 402, headers },
      ),
    };
  }
  return {
    ok: true,
    headers,
    onEmpty: async () => {
      try {
        await callJsonFunction("b88_refund_credits", { p_wallet: wallet.id, p_amount: cost, p_reason: "Automatic refund: build returned no content", p_ref: `refund:${ref}` });
      } catch { /* best-effort refund */ }
    },
  };
}

function appOrigin(request: Request): string {
  const custom = process.env["PUBLIC_APP_ORIGIN"]?.trim();
  if (custom && custom.startsWith("https://")) return custom.replace(/\/+$/, "");
  return new URL(request.url).origin.replace(/\/+$/, "");
}

function ensureSafeRedirectUrl(u: string): string {
  const parsed = new URL(u);
  if (parsed.protocol !== "https:") {
    const loopback = ["127.0.0.1", "localhost", "[::1]"].includes(parsed.hostname);
    if (!loopback) throw new BillingError("Checkout provider returned an unsafe redirect URL.", 502);
  }
  return u;
}

async function createCheckoutInternal(opts: { packId: string; provider: string; walletId: string; origin: string }): Promise<{ checkoutUrl: string; orderId: string }> {
  const pack = packById(opts.packId);
  if (!pack) throw new BillingError("Unknown credit pack.");
  if (opts.provider !== "ziina" && opts.provider !== "paypal") throw new BillingError("Choose Ziina or PayPal checkout.");

  const isZiina = opts.provider === "ziina";
  if (isZiina && !ziinaConfigured()) throw new BillingError("Ziina checkout isn't configured on the server yet.", 503);
  if (!isZiina && !paypalConfigured()) throw new BillingError("PayPal checkout isn't configured on the server yet.", 503);

  const currency = isZiina ? "AED" : "USD";
  const amountMinor = isZiina ? pack.priceAedFils : pack.priceUsdCents;

  const order = await queryOne<{ id: string }>(
    "INSERT INTO b88_credit_orders (wallet_id, pack_id, pack_name, kind, provider, currency, amount_minor, credits) VALUES ($1, $2, $3, $4, $5, $6, $7, $8) RETURNING id",
    [opts.walletId, pack.id, pack.name, pack.kind, opts.provider, currency, amountMinor, pack.credits],
  ).catch(() => null);
  if (!order) throw new BillingError("Could not create a payment order. Please try again.", 500);

  try {
    if (isZiina) {
      const back = `${opts.origin}/credits-return?provider=ziina&order=${order.id}`;
      const intent = await ziinaCreateIntent({
        amount: amountMinor,
        currency,
        message: `Builder88 ${pack.name}`,
        successUrl: `${back}&intent={PAYMENT_INTENT_ID}`,
        cancelUrl: `${back}&cancelled=1`,
        failureUrl: `${back}&failed=1`,
        expiry: Date.now() + 30 * 60 * 1000,
      });
      if (!intent.id || !intent.redirect_url) throw new Error("Missing Ziina redirect_url");
      await queryRows("UPDATE b88_credit_orders SET provider_ref = $1 WHERE id = $2", [intent.id, order.id]);
      return { checkoutUrl: ensureSafeRedirectUrl(intent.redirect_url), orderId: order.id };
    }
    const ret = `${opts.origin}/credits-return?provider=paypal&order=${order.id}`;
    const pp = await paypalCreateOrder({
      orderId: order.id,
      amountMinor,
      currency,
      description: `Builder88 ${pack.name}`,
      returnUrl: ret,
      cancelUrl: `${ret}&cancelled=1`,
    });
    await queryRows("UPDATE b88_credit_orders SET provider_ref = $1 WHERE id = $2", [pp.orderId, order.id]);
    return { checkoutUrl: ensureSafeRedirectUrl(pp.approveUrl), orderId: order.id };
  } catch (err) {
    await queryRows("UPDATE b88_credit_orders SET status = 'cancelled' WHERE id = $1 AND status = 'pending'", [order.id]).catch(() => undefined);
    if (err instanceof BillingError) throw err;
    throw new BillingError(err instanceof Error ? err.message : "Could not start checkout.", 502);
  }
}

export async function startCheckout(request: Request, input: { packId: string; provider: string }): Promise<{ checkoutUrl: string; orderId: string; setCookie: string | null }> {
  if (!(await billingReady(true))) throw new BillingError("Billing database isn't reachable yet. Check DATABASE_URL on the server.", 503);
  const { wallet, setCookie } = await getOrCreateWallet(request);
  const res = await createCheckoutInternal({ packId: input.packId, provider: input.provider, walletId: wallet.id, origin: appOrigin(request) });
  return { ...res, setCookie };
}

/** Reusable public payment link for a pack (works on any device or browser — buyer's wallet is bound at checkout). */
export function packPaymentPageUrl(packId: string, origin = "https://builder88.io"): string {
  const pack = packById(packId);
  if (!pack) throw new BillingError("Unknown credit pack.");
  const cleanOrigin = origin.trim().replace(/\/+$/, "") || "https://builder88.io";
  return `${cleanOrigin}/pay/${pack.id}`;
}

export type OrderStatusView = {
  status: string;
  packName: string;
  kind: "topup" | "gift";
  credits: number;
  amountMinor: number;
  currency: string;
  provider: string;
  balance: number;
  bonusCredits?: number;
  giftCode?: string;
  giftLink?: string;
  setCookie?: string | null;
};

async function fulfillOrder(orderId: string, captureId?: string): Promise<{ ok: boolean; data?: Record<string, unknown>; error?: string }> {
  try {
    const data = await callJsonFunction("b88_fulfill_credit_order", { p_order_id: orderId, p_capture_id: captureId ?? null });
    return { ok: true, data };
  } catch (err) {
    console.error("fulfill function error", err instanceof Error ? err.message : err);
    return { ok: false, error: "We could not apply credits automatically. Support can trace your payment ID." };
  }
}

async function giftCodeFor(cardId: string | null | undefined): Promise<string | undefined> {
  if (!cardId) return undefined;
  const gc = await queryOne<{ code: string }>("SELECT code FROM b88_gift_cards WHERE id = $1 LIMIT 1", [cardId]);
  return gc?.code;
}

export async function verifyAndGetOrder(request: Request, orderId: string): Promise<OrderStatusView> {
  if (!(await billingReady())) throw new BillingError("Billing database isn't ready.", 503);
  const { wallet, setCookie } = await getOrCreateWallet(request);
  if (!UUID_RE.test(orderId)) throw new BillingError("Payment order not found for this browser.", 404);
  const o = await queryOne<OrderRow>("SELECT * FROM b88_credit_orders WHERE id = $1 AND wallet_id = $2 LIMIT 1", [orderId, wallet.id]);
  if (!o) throw new BillingError("Payment order not found for this browser.", 404);

  if (o.status === "paid") {
    const giftCode = await giftCodeFor(o.gift_card_id);
    const bal = await freshBalance(wallet.id);
    const view: OrderStatusView = {
      status: "paid",
      packName: o.pack_name,
      kind: o.kind,
      credits: o.credits,
      amountMinor: o.amount_minor,
      currency: o.currency,
      provider: o.provider,
      balance: bal,
    };
    if (giftCode) {
      view.giftCode = giftCode;
      view.giftLink = `/invite/${giftCode}`;
    }
    if (setCookie) view.setCookie = setCookie;
    return view;
  }

  let bonusEarned: number | undefined;
  if (o.status === "pending" && o.provider_ref) {
    if (o.provider === "ziina") {
      try {
        const intent = await ziinaGetIntent(o.provider_ref);
        if (isPaidIntentExact(intent, { amount: o.amount_minor, currency: o.currency })) {
          const f = await fulfillOrder(o.id, intent.id);
          if (!f.ok) throw new BillingError(f.error ?? "Could not apply credits.", 500);
          if (typeof f.data?.["bonus_credits"] === "number") bonusEarned = f.data["bonus_credits"] as number;
        }
      } catch (err) {
        if (err instanceof BillingError) throw err;
        // Network/provider hiccup: report pending so UI keeps polling instead of failing a real payment.
      }
    } else {
      try {
        let pp = await paypalGetOrder(o.provider_ref);
        if (pp.status === "APPROVED") pp = await captureOrder(o.provider_ref, o.id);
        const check = isOrderPaidExact(pp, o.amount_minor, o.currency);
        if (check.paid) {
          const f = await fulfillOrder(o.id, check.captureId);
          if (!f.ok) throw new BillingError(f.error ?? "Could not apply credits.", 500);
          if (typeof f.data?.["bonus_credits"] === "number") bonusEarned = f.data["bonus_credits"] as number;
        }
      } catch (err) {
        if (err instanceof BillingError) throw err;
      }
    }
  }

  const fresh = await queryOne<OrderRow>("SELECT status, pack_name, kind, credits, amount_minor, currency, provider, gift_card_id FROM b88_credit_orders WHERE id = $1", [o.id]);
  const bal = await freshBalance(wallet.id);
  const out: OrderStatusView = {
    status: fresh?.status ?? "pending",
    packName: fresh?.pack_name ?? o.pack_name,
    kind: fresh?.kind ?? o.kind,
    credits: fresh?.credits ?? o.credits,
    amountMinor: fresh?.amount_minor ?? o.amount_minor,
    currency: fresh?.currency ?? o.currency,
    provider: fresh?.provider ?? o.provider,
    balance: bal,
  };
  if (bonusEarned && bonusEarned > 0) out.bonusCredits = bonusEarned;
  const freshGift = await giftCodeFor(fresh?.gift_card_id);
  if (freshGift) { out.giftCode = freshGift; out.giftLink = `/invite/${freshGift}`; }
  if (setCookie) out.setCookie = setCookie;
  return out;
}

async function freshBalance(walletId: string): Promise<number> {
  const row = await queryOne<{ credits: number }>("SELECT credits FROM b88_credit_wallets WHERE id = $1 LIMIT 1", [walletId]);
  return Number(row?.credits ?? 0);
}

export async function walletSummary(request: Request): Promise<Record<string, unknown> & { setCookie?: string | null }> {
  if (!(await billingReady())) {
    return { billingReady: false, balance: null, providers: providerFlags() };
  }
  const { wallet, setCookie } = await getOrCreateWallet(request);
  const [ledger, invites] = await Promise.all([
    queryRows("SELECT delta, reason, created_at, balance_after FROM b88_credit_ledger WHERE wallet_id = $1 ORDER BY created_at DESC LIMIT 25", [wallet.id]),
    queryRows("SELECT created_at, bound_at, referral_reward_claimed FROM b88_credit_wallets WHERE bound_inviter_code = $1 ORDER BY created_at DESC LIMIT 100", [wallet.invitation_code]),
  ]);
  const referralExpiresAt = wallet.bound_at ? new Date(new Date(wallet.bound_at).getTime() + REFERRAL_WINDOW_HOURS * 3600 * 1000).toISOString() : null;
  return {
    billingReady: true,
    balance: Number(wallet.credits),
    invitationCode: wallet.invitation_code,
    boundInviterCode: wallet.bound_inviter_code,
    referralRewardClaimed: wallet.referral_reward_claimed,
    referralExpiresAt,
    referralWindowHours: REFERRAL_WINDOW_HOURS,
    bonusCredits: REFERRAL_BONUS_CREDITS,
    starterCredits: STARTER_FREE_CREDITS,
    ledger,
    invites: invites.map((i) => ({ boundAt: i["bound_at"], rewardUnlocked: i["referral_reward_claimed"] })),
    providers: providerFlags(),
    setCookie: setCookie ?? null,
  };
}

export function providerFlags() {
  return {
    ziina: ziinaConfigured(),
    ziinaTest: process.env["ZIINA_TEST_MODE"] === "true",
    paypal: paypalConfigured(),
    paypalSandbox: process.env["PAYPAL_SANDBOX"] === "true",
  };
}

export async function redeemOrAdminAction(request: Request, body: Record<string, unknown>): Promise<Record<string, unknown>> {
  if (!(await billingReady(true))) throw new BillingError("Billing database isn't ready yet.", 503);
  const action = String(body["action"] ?? "");
  const { wallet, setCookie } = await getOrCreateWallet(request);

  if (action === "redeem_gift") {
    const code = String(body["code"] ?? "").trim().toUpperCase().slice(0, 40);
    if (!code) throw new BillingError("Enter a gift card code.");
    let r: Record<string, unknown>;
    try {
      r = await callJsonFunction("b88_claim_gift_card", { p_code: code, p_wallet: wallet.id });
    } catch { throw new BillingError("Could not redeem that code right now.", 500); }
    if (r["ok"] === false) throw new BillingError(String(r["error"] ?? "Could not redeem card."), 400);
    return { ...r, setCookie: setCookie ?? null };
  }
  if (action === "bind_invite") {
    const code = String(body["code"] ?? "").trim().toUpperCase().slice(0, 30);
    if (!code) throw new BillingError("Enter an invitation code.");
    let r: Record<string, unknown>;
    try {
      r = await callJsonFunction("b88_bind_inviter", { p_code: code, p_wallet: wallet.id });
    } catch { throw new BillingError("Could not bind invitation.", 500); }
    if (r["ok"] === false) throw new BillingError(r["error"] === "already_bound" ? "This browser is already bound to an invitation card." : String(r["error"] ?? "Could not bind invitation."), r["error"] === "already_bound" ? 409 : 400);
    return { ...r, setCookie: setCookie ?? null };
  }

  // Owner-only tools protected by B88_ADMIN_KEY.
  const expectedKey = process.env["B88_ADMIN_KEY"]?.trim();
  if (!expectedKey) throw new BillingError("Owner tools require B88_ADMIN_KEY to be set in the server's environment variables.", 503);
  const supplied = String(body["adminKey"] ?? "");
  const [h1, h2] = await Promise.all([sha256Hex(expectedKey), sha256Hex(supplied)]);
  if (!safeEqualHex(h1, h2)) throw new BillingError("Owner key is incorrect.", 403);

  if (action === "mint_gift_cards") {
    const credits = Number(body["credits"] ?? 1000);
    const count = Number(body["count"] ?? 1);
    const label = String(body["label"] ?? "Builder88 Invitation Gift").slice(0, 100);
    try {
      return { ...(await callJsonFunction("b88_mint_gift_cards", { p_credits: credits, p_count: count, p_label: label, p_created_by: wallet.id })), setCookie: setCookie ?? null };
    } catch {
      throw new BillingError("Could not mint cards. Check amounts (50–100,000 credits, 1–50 cards).", 400);
    }
  }
  if (action === "register_ziina_webhook") {
    if (!ziinaConfigured()) throw new BillingError("Set ZIINA_API_KEY in the server's environment variables first.", 503);
    const secret = process.env["ZIINA_WEBHOOK_SECRET"]?.trim() || randomHex(24);
    const baseUrl = process.env["ZIINA_API_BASE_URL"]?.trim() || "https://api-v2.ziina.com/api";
    const url = `${appOrigin(request)}/api/public/webhooks/ziina`;
    const res = await fetch(`${baseUrl}/webhook`, {
      method: "POST",
      headers: { Authorization: `Bearer ${process.env["ZIINA_API_KEY"]!.trim()}`, "Content-Type": "application/json" },
      body: JSON.stringify({ url, secret }),
      signal: AbortSignal.timeout(20_000),
    });
    if (!res.ok) throw new BillingError(`Ziina webhook registration failed (HTTP ${res.status}). Check that ZIINA_API_KEY has write_webhooks scope.`, 502);
    return { ok: true, url, webhookSecret: secret, note: "Save this ZIINA_WEBHOOK_SECRET in your server's environment variables to enable signature checks. Payments are re-verified with Ziina API either way." };
  }
  throw new BillingError("Unknown action.");
}

export async function publicInviteCard(code: string): Promise<Record<string, unknown>> {
  if (!(await billingReady())) return { ok: false };
  const clean = code.trim().toUpperCase();
  if (clean.startsWith("GIFT-")) {
    const data = await queryOne<{ code: string; credits: number; label: string; active: boolean; expires_at: string | Date | null; max_claims: number; claim_count: number }>("SELECT code, credits, label, active, expires_at, max_claims, claim_count FROM b88_gift_cards WHERE code = $1 LIMIT 1", [clean]);
    if (!data) return { ok: false, kind: "gift", error: "This gift card was not found." };
    const available = data.active && (!data.expires_at || new Date(data.expires_at) > new Date()) && data.claim_count < data.max_claims;
    return { ok: true, kind: "gift", code: data.code, credits: data.credits, label: data.label, available, expiresAt: data.expires_at };
  }
  const data = await queryOne<{ invitation_code: string }>("SELECT invitation_code FROM b88_credit_wallets WHERE invitation_code = $1 LIMIT 1", [clean]);
  if (!data) return { ok: false, kind: "referral", error: "Invitation card not found." };
  return { ok: true, kind: "referral", code: data.invitation_code, rewardCredits: REFERRAL_BONUS_CREDITS, windowHours: REFERRAL_WINDOW_HOURS };
}

export async function handleZiinaWebhook(request: Request): Promise<Response> {
  const raw = await request.text();
  if (raw.length > 200_000) return new Response("Too large", { status: 413 });
  const secret = process.env["ZIINA_WEBHOOK_SECRET"]?.trim();
  if (secret) {
    const sig = (request.headers.get("x-hmac-signature") ?? "").trim();
    const expected = await hmacSha256Hex(secret, raw);
    if (!safeEqualHex(sig, expected)) return new Response("Invalid signature", { status: 401 });
  }
  let payload: { event?: string; data?: { id?: string } };
  try { payload = JSON.parse(raw); } catch { return new Response("Bad JSON", { status: 400 }); }
  const intentId = payload.data?.id;
  if (payload.event === "payment_intent.status.updated" && intentId) {
    // Always re-fetch from Ziina API — never trust webhook body for money movement.
    try {
      const intent = await ziinaGetIntent(intentId);
      const order = await queryOne<OrderRow>("SELECT id, status, amount_minor, currency FROM b88_credit_orders WHERE provider = 'ziina' AND provider_ref = $1 ORDER BY created_at DESC LIMIT 1", [intent.id]);
      if (order && order.status === "pending" && isPaidIntentExact(intent, { amount: Number(order.amount_minor), currency: String(order.currency) })) {
        await fulfillOrder(order.id, intent.id);
      }
    } catch (err) {
      console.error("ziina webhook processing failed", err instanceof Error ? err.message : "unknown");
    }
  }
  return Response.json({ received: true });
}

export async function handlePaypalWebhook(request: Request): Promise<Response> {
  const raw = await request.text();
  if (raw.length > 200_000) return new Response("Too large", { status: 413 });
  const secretConfigured = Boolean(process.env["PAYPAL_WEBHOOK_ID"]?.trim());
  if (secretConfigured) {
    const verified = await verifyWebhookSignature(request.headers, raw);
    if (!verified) return new Response("Invalid signature", { status: 401 });
  }
  try {
    const event = JSON.parse(raw) as { event_type?: string; resource?: { supplementary_data?: { related_ids?: { order_id?: string } }; amount?: { value?: string; currency_code?: string }; custom_id?: string } };
    if (event.event_type === "PAYMENT.CAPTURE.COMPLETED") {
      const ppOrderId = event.resource?.supplementary_data?.related_ids?.order_id;
      if (ppOrderId) {
        const pp = await paypalGetOrder(ppOrderId);
        const order = await queryOne<OrderRow>("SELECT id, amount_minor, currency, status FROM b88_credit_orders WHERE provider = 'paypal' AND provider_ref = $1 ORDER BY created_at DESC LIMIT 1", [ppOrderId]);
        if (order && order.status === "pending") {
          const check = isOrderPaidExact(pp, order.amount_minor, order.currency);
          if (check.paid) await fulfillOrder(order.id, check.captureId);
        }
      }
    }
  } catch (err) {
    console.error("paypal webhook processing failed", err instanceof Error ? err.message : "unknown");
  }
  return Response.json({ received: true });
}
