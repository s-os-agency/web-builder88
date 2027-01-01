export type ProviderFlags = { ziina: boolean; ziinaTest: boolean; paypal: boolean; paypalSandbox: boolean };

export type WalletSummary = {
  billingReady: boolean;
  balance: number | null;
  invitationCode?: string;
  boundInviterCode?: string | null;
  referralRewardClaimed?: boolean;
  referralExpiresAt?: string | null;
  referralWindowHours?: number;
  bonusCredits?: number;
  starterCredits?: number;
  ledger?: Array<{ delta: number; reason: string; created_at: string; balance_after: number }>;
  invites?: Array<{ boundAt: string | null; rewardUnlocked: boolean }>;
  providers: ProviderFlags;
};

export type OrderStatus = {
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

export async function fetchWalletSummary(): Promise<WalletSummary> {
  const res = await fetch("/api/billing/balance", { cache: "no-store" });
  const j = (await res.json().catch(() => ({}))) as Partial<WalletSummary> & { error?: string };
  if (!res.ok) throw new Error(j.error || "Couldn't load wallet.");
  return {
    billingReady: Boolean(j.billingReady),
    balance: j.balance ?? null,
    ...(j.invitationCode ? { invitationCode: j.invitationCode } : {}),
    boundInviterCode: j.boundInviterCode ?? null,
    referralRewardClaimed: Boolean(j.referralRewardClaimed),
    referralExpiresAt: j.referralExpiresAt ?? null,
    referralWindowHours: j.referralWindowHours ?? 24,
    bonusCredits: j.bonusCredits ?? 300,
    starterCredits: j.starterCredits ?? 30,
    ledger: j.ledger ?? [],
    invites: j.invites ?? [],
    providers: j.providers ?? { ziina: false, ziinaTest: false, paypal: false, paypalSandbox: false },
  };
}

export async function startPackCheckout(packId: string, provider: "ziina" | "paypal"): Promise<string> {
  const res = await fetch("/api/billing/checkout", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ packId, provider }),
  });
  const j = (await res.json().catch(() => ({}))) as { checkoutUrl?: string; error?: string };
  if (!res.ok || !j.checkoutUrl) throw new Error(j.error || "Could not start checkout.");
  return j.checkoutUrl;
}

export async function fetchOrderStatus(orderId: string): Promise<OrderStatus> {
  const res = await fetch("/api/billing/order", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ orderId }),
  });
  const j = (await res.json().catch(() => ({}))) as Partial<OrderStatus> & { error?: string };
  if (!res.ok) throw new Error(j.error || "Could not check order.");
  return j as OrderStatus;
}

export async function billingAction(body: Record<string, unknown>): Promise<Record<string, unknown>> {
  const res = await fetch("/api/billing/redeem", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
  const j = (await res.json().catch(() => ({}))) as Record<string, unknown>;
  if (!res.ok || j["ok"] === false) throw new Error(String(j["error"] ?? "Request failed."));
  return j;
}
