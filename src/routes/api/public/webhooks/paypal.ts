import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/api/public/webhooks/paypal")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const { handlePaypalWebhook } = await import("@/lib/credits.server");
        return handlePaypalWebhook(request);
      },
    },
  },
});
