import { createFileRoute } from "@tanstack/react-router";

// Runtime API for generated apps (window.Builder88). Public by design: live apps are
// used by anonymous visitors. The handler resolves the app (published + public, or
// a signed-in teammate for previews) and checks the app's enabled plugins.
export const Route = createFileRoute("/api/public/bridge")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const { json } = await import("@/lib/request-auth.server");
        const { BridgeError, resolveBridgeTarget, runBridgeAction } = await import("@/lib/bridge.server");
        const text = await request.text();
        if (text.length > 200_000) return json({ error: "Request too large." }, 413);
        let body: { target?: unknown; action?: unknown; payload?: unknown };
        try { body = JSON.parse(text); } catch { return json({ error: "Invalid request." }, 400); }
        try {
          const { project, source } = await resolveBridgeTarget(request, body.target);
          const data = await runBridgeAction(project, String(body.action ?? ""), body.payload, source);
          return json({ data: data ?? null });
        } catch (err) {
          if (err instanceof BridgeError) return json({ error: err.message }, err.status);
          console.error("bridge error", err);
          return json({ error: "Something went wrong. Please try again." }, 500);
        }
      },
    },
  },
});
