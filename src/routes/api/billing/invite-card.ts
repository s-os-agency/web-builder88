import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/api/billing/invite-card")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const { publicInviteCard } = await import("@/lib/credits.server");
        const code = new URL(request.url).searchParams.get("code") ?? "";
        if (!code || code.length > 40) return Response.json({ ok: false }, { status: 400 });
        const r = await publicInviteCard(code);
        return Response.json(r, { status: r["ok"] ? 200 : 404 });
      },
    },
  },
});
