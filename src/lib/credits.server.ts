/** Server-only wallet, verified payments, invitation cards, gift cards and rate-limit logic.
 * Uses Web Crypto only (Cloudflare Workers + Node compatible). Never trusts browser balances. */
import { createRestClient } from "./postgrest.server";
import { CREDIT_PACKS, REFERRAL_BONUS_CREDITS, REFERRAL_WINDOW_HOURS, STARTER_FREE_CREDITS, estimateGenerationCredits, packById } from "./credit-packs";
import { createIntent as ziinaCreateIntent, getIntent as ziinaGetIntent, isPaidIntentExact } from "./ziina.server";
import { captureOrder, createOrder as paypalCreateOrder, getOrder as paypalGetOrder, isOrderPaidExact, paypalConfigured, verifyWebhookSignature } from "./paypal.server";

export { CREDIT_PACKS, REFERRAL_BONUS_CREDITS, STARTER_FREE_CREDITS };

type Db = ReturnType<typeof createRestClient>;
export type WalletRow = {
  id: string;
  credits: number;
  invitation_code: string;
  bound_inviter_code: string | null;
  bound_at: string | null;
  referral_reward_claimed: boolean;
  created_at: string;
};

export class BillingError extends Error {
  constructor(message: string, public status = 400) { super(message); }
}

const WALLET_COOKIE = "b88_wallet";
const ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const encoder = new TextEncoder();

export function ziinaConfigured(): boolean {
  return Boolean(process.env["ZIINA_API_KEY"]?.trim());
}

function adminDb(): Db | null {
  const url = process.env["SUPABASE_URL"]?.trim();
  const key = process.env["SUPABASE_SERVICE_ROLE_KEY"]?.trim();
  if (!url || !key) return null;
  return createRestClient(url, key);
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
  return (request.headers.get("cf-connecting-ip") || request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown").slice(0, 100);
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

let readyCache: { ready: boolean; at: number } = { ready: false, at: 0 };
export async function billingReady(force = false): Promise<boolean> {
  const db = adminDb();
  if (!db) return false;
  if (!force && Date.now() - readyCache.at < 30_000) return readyCache.ready;
  const { error } = await db.from("b88_credit_wallets").select("id").limit(1);
  readyCache = { ready: !error, at: Date.now() };
  return !error;
}

function isMissingTableError(message: string | undefined): boolean {
  return Boolean(message && (/42P01|PGRST205|Could not find the table|does not exist/i.test(message)));
}

async function bearerUserId(request: Request): Promise<string | null> {
  try {
    const { userFromRequest } = await import("./request-auth.server");
    const u = await userFromRequest(request);
    return u?.userId ?? null;
  } catch {
    return null;
  }
}

export async function getOrCreateWallet(request: Request): Promise<{ wallet: WalletRow; setCookie: string | null }> {
  if (!(await billingReady())) throw new BillingError("The billing database is still being activated. Please try again shortly.", 503);
  const db = adminDb()!;
  const userId = await bearerUserId(request);
  const rawCookie = readCookie(request, WALLET_COOKIE);
  if (rawCookie && rawCookie.length >= 32) {
    const tokenHash = await sha256Hex(rawCookie);
    const { data } = await db.from("b88_credit_wallets").select("*").eq("token_hash", tokenHash).maybeSingle();
    if (data) {
      const w = data as WalletRow & { user_id?: string | null };
      if (userId && !w.user_id) {
        await db.from("b88_credit_wallets").update({ user_id: userId }).eq("id", w.id).is("user_id", null);
      }
      return { wallet: w, setCookie: null };
    }
  }
  if (userId) {
    const { data } = await db.from("b88_credit_wallets").select("*").eq("user_id", userId).maybeSingle();
    if (data) return { wallet: data as WalletRow, setCookie: null };
  }

  // Free starter credits have per-IP and global daily caps so clearing cookies cannot farm them.
  const ipHash = await sha256Hex(clientIp(request));
  const cutoff = new Date(Date.now() - 24 * 3600 * 1000).toISOString();
  const [{ count: ipCount }, { count: globalCount }] = await Promise.all([
    db.from("b88_credit_wallets").select("id", { count: "exact", head: true }).eq("ip_hash", ipHash).eq("starter_granted", true).gt("created_at", cutoff),
    db.from("b88_credit_wallets").select("id", { count: "exact", head: true }).eq("starter_granted", true).gt("created_at", cutoff),
  ]);
  const maxDailyFreeWallets = Math.max(1, Math.floor(Number(process.env["B88_MAX_DAILY_FREE_CREDITS"] || 15000) / STARTER_FREE_CREDITS));
  const giveStarter = Number(ipCount ?? 0) < 3 && Number(globalCount ?? 0) < maxDailyFreeWallets;
  const rawToken = randomHex(32);
  const tokenHash = await sha256Hex(rawToken);

  for (let attempt = 0; attempt < 6; attempt++) {
    const code = `B88-${randomCodeSuffix(6)}`;
    const { data, error } = await db
      .from("b88_credit_wallets")
      .insert({
        token_hash: tokenHash,
        ...(userId ? { user_id: userId } : {}),
        credits: giveStarter ? STARTER_FREE_CREDITS : 0,
        starter_granted: giveStarter,
        invitation_code: code,
        ip_hash: ipHash,
      })
      .select("*")
      .single();
    if (error) {
      if (isMissingTableError(error.message)) { readyCache = { ready: false, at: Date.now() }; throw new BillingError("Billing database is not activated yet.", 503); }
      if (/invitation_code|duplicate/i.test(error.message)) continue;
      // Race: another request created a wallet with same user_id/cookie token concurrently.
      if (tokenHash) {
        const again = await db.from("b88_credit_wallets").select("*").eq("token_hash", tokenHash).maybeSingle();
        if (again.data) return { wallet: again.data as WalletRow, setCookie: makeWalletCookie(request, rawToken) };
      }
      throw new BillingError("Could not create your wallet. Please try again.", 500);
    }
    const w = data as WalletRow;
    if (giveStarter) {
      await db.from("b88_credit_ledger").insert({ wallet_id: w.id, delta: STARTER_FREE_CREDITS, reason: "Welcome starter credits", ref: "welcome", balance_after: STARTER_FREE_CREDITS });
    }
    return { wallet: w, setCookie: makeWalletCookie(request, rawToken) };
  }
  throw new BillingError("Could not allocate an invitation code. Please retry.", 500);
}

async function walletForUserId(userId: string): Promise<WalletRow> {
  const db = adminDb()!;
  const existing = await db.from("b88_credit_wallets").select("*").eq("user_id", userId).maybeSingle();
  if (existing.data) return existing.data as WalletRow;
  const { data, error } = await db.from("b88_credit_wallets").insert({ user_id: userId, credits: 0, invitation_code: `B88-${randomCodeSuffix(6)}` }).select("*").single();
  if (error || !data) throw new BillingError("Could not prepare wallet.", 500);
  return data as WalletRow;
}

// In-memory burst limiter used as fallback before migration and as an extra per-isolate shield.
const memBuckets = new Map<string, { start: number; hits: number }>();
export async function checkRateLimit(key: string, windowSeconds: number, maxHits: number): Promise<boolean> {
  if (await billingReady()) {
    const { data, error } = await adminDb()!.rpc("b88_check_rate_limit", { p_key: key, p_window_seconds: windowSeconds, p_max_hits: maxHits });
    if (!error && typeof data === "boolean") return data;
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
  const { data, error } = await adminDb()!.rpc("b88_spend_credits", { p_wallet: wallet.id, p_amount: cost, p_reason: `Builder88 ${input.mode} (${input.choice})`, p_ref: ref });
  const result = (data ?? {}) as { applied?: boolean; balance?: number };
  const headers: Record<string, string> = { "x-builder88-credits-balance": String(result.balance ?? wallet.credits) };
  if (setCookie) headers["set-cookie"] = setCookie;

  if (error || !result.applied) {
    return {
      ok: false,
      response: Response.json(
        { error: "insufficient_credits", message: "You're out of build credits. Get a credit pack or redeem a gift/invitation card to keep building.", balance: result.balance ?? wallet.credits },
        { status: 402, headers },
      ),
    };
  }
  return {
    ok: true,
    headers,
    onEmpty: async () => {
      try {
        await adminDb()!.rpc("b88_refund_credits", { p_wallet: wallet.id, p_amount: cost, p_reason: "Automatic refund: build returned no content", p_ref: `refund:${ref}` });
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

  const db = adminDb()!;
  const isZiina = opts.provider === "ziina";
  if (isZiina && !ziinaConfigured()) throw new BillingError("Ziina checkout isn't configured on the server yet.", 503);
  if (!isZiina && !paypalConfigured()) throw new BillingError("PayPal checkout isn't configured on the server yet.", 503);

  const currency = isZiina ? "AED" : "USD";
  const amountMinor = isZiina ? pack.priceAedFils : pack.priceUsdCents;

  const { data: order, error: insertError } = await db
    .from("b88_credit_orders")
    .insert({ wallet_id: opts.walletId, pack_id: pack.id, pack_name: pack.name, kind: pack.kind, provider: opts.provider, currency, amount_minor: amountMinor, credits: pack.credits })
    .select("id")
    .single();
  if (insertError || !order) throw new BillingError("Could not create a payment order. Please try again.", 500);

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
      const { error } = await db.from("b88_credit_orders").update({ provider_ref: intent.id }).eq("id", order.id);
      if (error) throw new Error("Could not save checkout reference");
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
    const { error } = await db.from("b88_credit_orders").update({ provider_ref: pp.orderId }).eq("id", order.id);
    if (error) throw new Error("Could not save PayPal order reference");
    return { checkoutUrl: ensureSafeRedirectUrl(pp.approveUrl), orderId: order.id };
  } catch (err) {
    await db.from("b88_credit_orders").update({ status: "cancelled" }).eq("id", order.id).eq("status", "pending");
    if (err instanceof BillingError) throw err;
    throw new BillingError(err instanceof Error ? err.message : "Could not start checkout.", 502);
  }
}

export async function startCheckout(request: Request, input: { packId: string; provider: string }): Promise<{ checkoutUrl: string; orderId: string; setCookie: string | null }> {
  if (!(await billingReady(true))) throw new BillingError("Billing tables aren't ready yet. Apply the credit-pack SQL migration first.", 503);
  const { wallet, setCookie } = await getOrCreateWallet(request);
  const res = await createCheckoutInternal({ packId: input.packId, provider: input.provider, walletId: wallet.id, origin: appOrigin(request) });
  return { ...res, setCookie };
}

/** For Builder88 MCP tools: starts a checkout for an authenticated user and returns a real payment link. */
export async function createPaymentLinkForUser(userId: string, packId: string, provider: string, origin = "https://builder88.io"): Promise<{ checkoutUrl: string; orderId: string }> {
  if (!(await billingReady(true))) throw new Error("Billing database isn't activated yet.");
  const w = await walletForUserId(userId);
  return createCheckoutInternal({ packId, provider, walletId: w.id, origin });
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
};

async function fulfillOrder(orderId: string, captureId?: string): Promise<{ ok: boolean; data?: Record<string, unknown>; error?: string }> {
  const { data, error } = await adminDb()!.rpc("b88_fulfill_credit_order", { p_order_id: orderId, p_capture_id: captureId ?? null });
  if (error) {
    console.error("fulfill rpc error", error.message);
    return { ok: false, error: "We could not apply credits automatically. Support can trace your payment ID." };
  }
  return { ok: true, data: (data ?? {}) as Record<string, unknown> };
}

export async function verifyAndGetOrder(request: Request, orderId: string): Promise<OrderStatusView> {
  if (!(await billingReady())) throw new BillingError("Billing database isn't ready.", 503);
  const { wallet } = await getOrCreateWallet(request);
  const db = adminDb()!;
  const { data: o } = await db.from("b88_credit_orders").select("*").eq("id", orderId).eq("wallet_id", wallet.id).maybeSingle();
  if (!o) throw new BillingError("Payment order not found for this browser.", 404);

  if (o.status === "paid") {
    let giftCode: string | undefined;
    if (o.gift_card_id) {
      const { data: gc } = await db.from("b88_gift_cards").select("code").eq("id", o.gift_card_id).maybeSingle();
      giftCode = gc?.code;
    }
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

  const { data: fresh } = await db.from("b88_credit_orders").select("status, pack_name, kind, credits, amount_minor, currency, provider, gift_card_id").eq("id", o.id).single();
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
  if (fresh?.gift_card_id) {
    const { data: gc } = await db.from("b88_gift_cards").select("code").eq("id", fresh.gift_card_id).maybeSingle();
    if (gc?.code) { out.giftCode = gc.code; out.giftLink = `/invite/${gc.code}`; }
  }
  return out;
}

async function freshBalance(walletId: string): Promise<number> {
  const { data } = await adminDb()!.from("b88_credit_wallets").select("credits").eq("id", walletId).maybeSingle();
  return Number(data?.credits ?? 0);
}

export async function walletSummary(request: Request): Promise<Record<string, unknown> & { setCookie?: string | null }> {
  if (!(await billingReady())) {
    return { billingReady: false, balance: null, providers: providerFlags() };
  }
  const { wallet, setCookie } = await getOrCreateWallet(request);
  const db = adminDb()!;
  const [{ data: ledger }, { data: invites }] = await Promise.all([
    db.from("b88_credit_ledger").select("delta, reason, created_at, balance_after").eq("wallet_id", wallet.id).order("created_at", { ascending: false }).limit(25),
    db.from("b88_credit_wallets").select("created_at, bound_at, referral_reward_claimed").eq("bound_inviter_code", wallet.invitation_code).order("created_at", { ascending: false }).limit(100),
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
    ledger: ledger ?? [],
    invites: (invites ?? []).map((i: Record<string, unknown>) => ({ boundAt: i["bound_at"], rewardUnlocked: i["referral_reward_claimed"] })),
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
  const { wallet } = await getOrCreateWallet(request);
  const db = adminDb()!;

  if (action === "redeem_gift") {
    const code = String(body["code"] ?? "").trim().slice(0, 40);
    if (!code) throw new BillingError("Enter a gift card code.");
    const { data, error } = await db.rpc("b88_claim_gift_card", { p_code: code, p_wallet: wallet.id });
    if (error) throw new BillingError("Could not redeem that code right now.", 500);
    const r = data as Record<string, unknown>;
    if (r["ok"] === false) throw new BillingError(String(r["error"] ?? "Could not redeem card."), 400);
    return r;
  }
  if (action === "bind_invite") {
    const code = String(body["code"] ?? "").trim().slice(0, 30);
    if (!code) throw new BillingError("Enter an invitation code.");
    const { data, error } = await db.rpc("b88_bind_inviter", { p_code: code, p_wallet: wallet.id });
    if (error) throw new BillingError("Could not bind invitation.", 500);
    const r = data as Record<string, unknown>;
    if (r["ok"] === false) throw new BillingError(r["error"] === "already_bound" ? "This browser is already bound to an invitation card." : String(r["error"] ?? "Could not bind invitation."), r["error"] === "already_bound" ? 409 : 400);
    return r;
  }

  // Owner-only tools protected by B88_ADMIN_KEY.
  const expectedKey = process.env["B88_ADMIN_KEY"]?.trim();
  if (!expectedKey) throw new BillingError("Owner tools require B88_ADMIN_KEY to be set in Lovable secrets.", 503);
  const supplied = String(body["adminKey"] ?? "");
  const [h1, h2] = await Promise.all([sha256Hex(expectedKey), sha256Hex(supplied)]);
  if (!safeEqualHex(h1, h2)) throw new BillingError("Owner key is incorrect.", 403);

  if (action === "mint_gift_cards") {
    const credits = Number(body["credits"] ?? 1000);
    const count = Number(body["count"] ?? 1);
    const label = String(body["label"] ?? "Builder88 Invitation Gift").slice(0, 100);
    const { data, error } = await db.rpc("b88_mint_gift_cards", { p_credits: credits, p_count: count, p_label: label, p_created_by: wallet.id });
    if (error) throw new BillingError("Could not mint cards. Check amounts (50–100,000 credits, 1–50 cards).", 400);
    return data as Record<string, unknown>;
  }
  if (action === "register_ziina_webhook") {
    if (!ziinaConfigured()) throw new BillingError("Set ZIINA_API_KEY in Lovable secrets first.", 503);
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
    // Return generated secret only to authenticated owner request so Seif can save it in Lovable secrets.
    return { ok: true, url, webhookSecret: secret, note: "Save this ZIINA_WEBHOOK_SECRET in Lovable secrets to enable signature checks. Payments are re-verified with Ziina API either way." };
  }
  throw new BillingError("Unknown action.");
}

export async function publicInviteCard(code: string): Promise<Record<string, unknown>> {
  if (!(await billingReady())) return { ok: false };
  const db = adminDb()!;
  const clean = code.trim().toUpperCase();
  if (clean.startsWith("GIFT-")) {
    const { data } = await db.from("b88_gift_cards").select("code, credits, label, active, expires_at, max_claims, claim_count").eq("code", clean).maybeSingle();
    if (!data) return { ok: false, kind: "gift", error: "This gift card was not found." };
    const available = data.active && (!data.expires_at || new Date(data.expires_at) > new Date()) && data.claim_count < data.max_claims;
    return { ok: true, kind: "gift", code: data.code, credits: data.credits, label: data.label, available, expiresAt: data.expires_at };
  }
  const { data } = await db.from("b88_credit_wallets").select("invitation_code").eq("invitation_code", clean).maybeSingle();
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
      const { data: orders } = await adminDb()!.from("b88_credit_orders").select("id, status, amount_minor, currency").eq("provider", "ziina").eq("provider_ref", intent.id).limit(1);
      const order = orders?.[0];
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
        // Re-verify directly with PayPal before crediting.
        const pp = await paypalGetOrder(ppOrderId);
        const { data: orders } = await adminDb()!.from("b88_credit_orders").select("id, amount_minor, currency, status").eq("provider", "paypal").eq("provider_ref", ppOrderId).limit(1);
        const order = orders?.[0];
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
