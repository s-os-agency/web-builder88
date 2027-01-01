import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/api/billing/balance")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const { walletSummary } = await import("@/lib/credits.server");
        try {
          const s = await walletSummary(request);
          const headers: Record<string, string> = { "cache-control": "no-store" };
          if (s.setCookie) headers["set-cookie"] = s.setCookie;
          const { setCookie: _omit, ...rest } = s;
          return new Response(JSON.stringify(rest), { headers: { "content-type": "application/json", ...headers } });
        } catch (err) {
          return Response.json({ billingReady: false, error: err instanceof Error ? err.message : "Unavailable" }, { status: 503 });
        }
      },
    },
  },
});
