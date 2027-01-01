import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/api/billing/redeem")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const { redeemOrAdminAction, BillingError } = await import("@/lib/credits.server");
        const raw = await request.text();
        if (raw.length > 6000) return Response.json({ error: "Too large" }, { status: 413 });
        let body: Record<string, unknown>;
        try { body = JSON.parse(raw); } catch { return Response.json({ error: "Invalid JSON" }, { status: 400 }); }
        try {
          const r = await redeemOrAdminAction(request, body);
          const { setCookie, ...rest } = r;
          const headers: Record<string, string> = { "cache-control": "no-store" };
          if (typeof setCookie === "string" && setCookie) headers["set-cookie"] = setCookie;
          return Response.json(rest, { headers });
        } catch (err) {
          const status = err instanceof BillingError ? err.status : 500;
          return Response.json({ ok: false, error: err instanceof Error ? err.message : "Could not process request." }, { status });
        }
      },
    },
  },
});
