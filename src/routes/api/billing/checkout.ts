import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/api/billing/checkout")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const { startCheckout, BillingError } = await import("@/lib/credits.server");
        const raw = await request.text();
        if (raw.length > 4000) return Response.json({ error: "Request too large" }, { status: 413 });
        let body: { packId?: string; provider?: string };
        try { body = JSON.parse(raw); } catch { return Response.json({ error: "Invalid JSON" }, { status: 400 }); }
        try {
          const r = await startCheckout(request, { packId: String(body.packId ?? ""), provider: String(body.provider ?? "") });
          const headers: Record<string, string> = { "content-type": "application/json", "cache-control": "no-store" };
          if (r.setCookie) headers["set-cookie"] = r.setCookie;
          return new Response(JSON.stringify({ checkoutUrl: r.checkoutUrl, orderId: r.orderId }), { headers });
        } catch (err) {
          const status = err instanceof BillingError ? err.status : 500;
          return Response.json({ error: err instanceof Error ? err.message : "Could not start checkout." }, { status });
        }
      },
    },
  },
});
