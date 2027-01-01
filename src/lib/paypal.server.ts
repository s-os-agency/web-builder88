/** PayPal Orders v2 REST client (no SDK needed — zero lockfile bloat). Server-only. */
export type PayPalLink = { href?: string; rel?: string };
export type PayPalCapture = { id?: string; status?: string; amount?: { currency_code?: string; value?: string } };
export type PayPalOrder = {
  id?: string;
  status?: string;
  purchase_units?: Array<{ reference_id?: string; custom_id?: string; payments?: { captures?: PayPalCapture[] } }>;
  links?: PayPalLink[];
};

function baseUrl(): string {
  const custom = process.env["PAYPAL_API_BASE_URL"]?.trim();
  if (custom) {
    try {
      const u = new URL(custom);
      const loopback = ["127.0.0.1", "localhost", "[::1]"].includes(u.hostname);
      if (!u.username && !u.password && (u.protocol === "https:" || (loopback && u.protocol === "http:"))) return u.toString().replace(/\/+$/, "");
    } catch { /* fall through */ }
  }
  return process.env["PAYPAL_SANDBOX"] === "true" ? "https://api-m.sandbox.paypal.com" : "https://api-m.paypal.com";
}

export function paypalConfigured(): boolean {
  return Boolean(process.env["PAYPAL_CLIENT_ID"]?.trim() && process.env["PAYPAL_CLIENT_SECRET"]?.trim());
}

let cachedToken: { token: string; expiresAt: number } | null = null;

async function accessToken(): Promise<string> {
  if (cachedToken && cachedToken.expiresAt > Date.now() + 60_000) return cachedToken.token;
  const id = process.env["PAYPAL_CLIENT_ID"]?.trim();
  const secret = process.env["PAYPAL_CLIENT_SECRET"]?.trim();
  if (!id || !secret) throw new Error("PayPal is not configured yet.");
  const res = await fetch(`${baseUrl()}/v1/oauth2/token`, {
    method: "POST",
    headers: { Authorization: `Basic ${btoa(`${id}:${secret}`)}`, "Content-Type": "application/x-www-form-urlencoded" },
    body: "grant_type=client_credentials",
    signal: AbortSignal.timeout(20_000),
  });
  if (!res.ok) {
    console.error("paypal oauth failed", res.status);
    throw new Error("PayPal authentication failed. Please try again later.");
  }
  const j = (await res.json()) as { access_token?: string; expires_in?: number };
  if (!j.access_token) throw new Error("PayPal did not return an access token.");
  cachedToken = { token: j.access_token, expiresAt: Date.now() + (j.expires_in ?? 3600) * 1000 };
  return j.access_token;
}

function toValue(amountMinor: number): string {
  return (Math.round(amountMinor) / 100).toFixed(2);
}

function fromValue(value: string | undefined): number | null {
  if (!value || !/^\d+(\.\d{1,2})?$/.test(value)) return null;
  const [whole = "0", frac = ""] = value.split(".");
  return Number(whole) * 100 + Number(frac.padEnd(2, "0"));
}

export async function createOrder(input: { orderId: string; amountMinor: number; currency: string; description: string; returnUrl: string; cancelUrl: string }): Promise<{ orderId: string; approveUrl: string }> {
  const res = await fetch(`${baseUrl()}/v2/checkout/orders`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${await accessToken()}`,
      "Content-Type": "application/json",
      "PayPal-Request-Id": `b88-create-${input.orderId}`,
    },
    body: JSON.stringify({
      intent: "CAPTURE",
      purchase_units: [
        {
          reference_id: input.orderId,
          custom_id: input.orderId,
          description: input.description.slice(0, 127),
          amount: { currency_code: input.currency, value: toValue(input.amountMinor) },
        },
      ],
      payment_source: {
        paypal: {
          experience_context: {
            brand_name: "Builder88",
            return_url: input.returnUrl,
            cancel_url: input.cancelUrl,
            user_action: "PAY_NOW",
            shipping_preference: "NO_SHIPPING",
          },
        },
      },
    }),
    signal: AbortSignal.timeout(25_000),
  });
  if (!res.ok) {
    console.error("paypal create order failed", res.status, (await res.text()).slice(0, 300));
    throw new Error("PayPal could not start checkout. Please try again or use Ziina.");
  }
  const j = (await res.json()) as PayPalOrder;
  const approve = j.links?.find((l) => l.rel === "payer-action" || l.rel === "approve")?.href;
  if (!j.id || !approve) throw new Error("PayPal did not return a checkout link.");
  return { orderId: j.id, approveUrl: approve };
}

export async function getOrder(paypalOrderId: string): Promise<PayPalOrder> {
  const res = await fetch(`${baseUrl()}/v2/checkout/orders/${encodeURIComponent(paypalOrderId)}`, {
    headers: { Authorization: `Bearer ${await accessToken()}` },
    signal: AbortSignal.timeout(20_000),
  });
  if (!res.ok) throw new Error("Could not check PayPal order status.");
  return (await res.json()) as PayPalOrder;
}

export async function captureOrder(paypalOrderId: string, internalOrderId: string): Promise<PayPalOrder> {
  const res = await fetch(`${baseUrl()}/v2/checkout/orders/${encodeURIComponent(paypalOrderId)}/capture`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${await accessToken()}`,
      "Content-Type": "application/json",
      "PayPal-Request-Id": `b88-capture-${internalOrderId}`,
    },
    body: "{}",
    signal: AbortSignal.timeout(30_000),
  });
  if (!res.ok) {
    const text = await res.text();
    if (res.status === 422 && (text.includes("ORDER_ALREADY_CAPTURED") || text.includes("ORDER_STATUS")) ) {
      return getOrder(paypalOrderId);
    }
    console.error("paypal capture failed", res.status, text.slice(0, 300));
    throw new Error("PayPal could not complete the payment capture.");
  }
  return (await res.json()) as PayPalOrder;
}

/** True ONLY when a capture exists with status COMPLETED and exact expected currency and amount. Never trusts APPROVED. */
export function isOrderPaidExact(o: PayPalOrder, expectedAmountMinor: number, expectedCurrency: string): { paid: boolean; captureId?: string } {
  if (o.status !== "COMPLETED") return { paid: false };
  for (const unit of o.purchase_units ?? []) {
    for (const cap of unit.payments?.captures ?? []) {
      if (cap.status !== "COMPLETED") continue;
      if ((cap.amount?.currency_code ?? "").toUpperCase() !== expectedCurrency.toUpperCase()) continue;
      if (fromValue(cap.amount?.value) !== expectedAmountMinor) continue;
      return { paid: true, ...(cap.id ? { captureId: cap.id } : {}) };
    }
  }
  return { paid: false };
}

export async function verifyWebhookSignature(headers: Headers, rawBody: string): Promise<boolean> {
  const webhookId = process.env["PAYPAL_WEBHOOK_ID"]?.trim();
  if (!webhookId) return false;
  try {
    const event = JSON.parse(rawBody) as Record<string, unknown>;
    const res = await fetch(`${baseUrl()}/v1/notifications/verify-webhook-signature`, {
      method: "POST",
      headers: { Authorization: `Bearer ${await accessToken()}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        auth_algo: headers.get("paypal-auth-algo") ?? "",
        cert_url: headers.get("paypal-cert-url") ?? "",
        transmission_id: headers.get("paypal-transmission-id") ?? "",
        transmission_sig: headers.get("paypal-transmission-sig") ?? "",
        transmission_time: headers.get("paypal-transmission-time") ?? "",
        webhook_id: webhookId,
        webhook_event: event,
      }),
      signal: AbortSignal.timeout(20_000),
    });
    if (!res.ok) return false;
    const j = (await res.json()) as { verification_status?: string };
    return j.verification_status === "SUCCESS";
  } catch {
    return false;
  }
}
