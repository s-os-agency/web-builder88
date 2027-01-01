import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/api/public/webhooks/ziina")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const { handleZiinaWebhook } = await import("@/lib/credits.server");
        return handleZiinaWebhook(request);
      },
    },
  },
});
