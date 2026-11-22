import { createFileRoute } from "@tanstack/react-router";
import { authenticateCronRequest } from "@/integrations/supabase/cron-auth";

// Hourly scheduler for "Every hour / day / week" automations. Called by the backend
// scheduler with the cron secret; anyone else is rejected.
export const Route = createFileRoute("/api/public/cron/automations")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const denied = await authenticateCronRequest(request);
        if (denied) return denied;
        const { runDueSchedules } = await import("@/lib/automations.server");
        const ran = await runDueSchedules();
        return new Response(JSON.stringify({ ran }), { headers: { "content-type": "application/json" } });
      },
    },
  },
});
