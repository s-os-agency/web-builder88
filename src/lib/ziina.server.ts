/** Minimal Ziina payment-intent client (https://docs.ziina.com/api-reference). Server-only. */
const BASE = "https://api-v2.ziina.com/api";

export type ZiinaIntent = { id: string; amount: number; currency_code: string; status: string; redirect_url?: string; settled?: { amount?: number; currency_code?: string } };

function token(): string {
  const t = process.env["ZIINA_API_KEY"];
  if (!t) throw new Error("Payments are not set up yet.");
  return t;
}

function base(): string {
  const custom = process.env["ZIINA_API_BASE_URL"]?.trim();
  if (custom) {
    try {
      const u = new URL(custom);
      const loopback = ["127.0.0.1", "localhost", "[::1]"].includes(u.hostname);
      if (!u.username && !u.password && (u.protocol === "https:" || (loopback && u.protocol === "http:"))) return u.toString().replace(/\/+$/, "");
    } catch { /* fall through */ }
  }
  return BASE;
}

async function call(path: string, init?: RequestInit): Promise<ZiinaIntent> {
  const res = await fetch(`${base()}${path}`, {
    ...init,
    headers: { Authorization: `Bearer ${token()}`, "Content-Type": "application/json" },
  });
  if (!res.ok) {
    console.error("ziina error", res.status, (await res.text()).slice(0, 300));
    throw new Error("The payment service is unavailable. Please try again.");
  }
  return (await res.json()) as ZiinaIntent;
}

export function createIntent(input: { amount: number; currency: string; message: string; successUrl: string; cancelUrl: string; failureUrl: string; expiry?: number }) {
  return call("/payment_intent", {
    method: "POST",
    body: JSON.stringify({
      amount: input.amount, currency_code: input.currency, message: input.message,
      success_url: input.successUrl, cancel_url: input.cancelUrl, failure_url: input.failureUrl,
      test: process.env["ZIINA_TEST_MODE"] === "true",
      ...(input.expiry ? { expiry: input.expiry } : {}),
    }),
  });
}

export function getIntent(id: string) {
  return call(`/payment_intent/${encodeURIComponent(id)}`);
}

/** A purchase counts only when Ziina reports it completed for the exact price. */
export function isPaidFor(intent: Pick<ZiinaIntent, "status" | "amount" | "currency_code">, price: { amount: number; currency: string }): boolean {
  return intent.status === "completed" && intent.amount === price.amount && intent.currency_code.toUpperCase() === price.currency.toUpperCase();
}

/** Strict verification: completed status, exact amount & currency, and matching settled amount when Ziina reports it. */
export function isPaidIntentExact(intent: Pick<ZiinaIntent, "status" | "amount" | "currency_code" | "settled">, price: { amount: number; currency: string }): boolean {
  if (!isPaidFor(intent, price)) return false;
  if (intent.settled && typeof intent.settled.amount === "number" && intent.settled.amount !== price.amount) return false;
  return true;
}
