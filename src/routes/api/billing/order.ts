import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/api/billing/order")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const { verifyAndGetOrder, BillingError } = await import("@/lib/credits.server");
        const raw = await request.text();
        if (raw.length > 2000) return Response.json({ error: "Too large" }, { status: 413 });
        let body: { orderId?: string };
        try { body = JSON.parse(raw); } catch { return Response.json({ error: "Invalid JSON" }, { status: 400 }); }
        try {
          const r = await verifyAndGetOrder(request, String(body.orderId ?? ""));
          const { setCookie, ...rest } = r;
          const headers: Record<string, string> = { "cache-control": "no-store" };
          if (setCookie) headers["set-cookie"] = setCookie;
          return Response.json(rest, { headers });
        } catch (err) {
          const status = err instanceof BillingError ? err.status : 500;
          return Response.json({ error: err instanceof Error ? err.message : "Could not check order." }, { status });
        }
      },
    },
  },
});
