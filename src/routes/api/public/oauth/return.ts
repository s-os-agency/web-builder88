import { createFileRoute } from "@tanstack/react-router";

// OAuth popup landing page for Slack / Google connections. Plain HTML, no session:
// it only forwards the one-time code to the opener (same origin), which exchanges
// it through an authenticated server function.
export const Route = createFileRoute("/api/public/oauth/return")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const url = new URL(request.url);
        const connectorId = url.searchParams.get("connector_id") ?? "";
        const code = url.searchParams.get("code") ?? "";
        const success = url.searchParams.get("success") === "true";
        const offlineAccessAllowed = url.searchParams.get("offline_access_allowed");
        const error = url.searchParams.get("error");

        const result = success && offlineAccessAllowed === "false"
          ? { success: true, connectorId, code: null }
          : success && code
            ? { success: true, connectorId, code }
            : { success: false, connectorId, error: error ?? (success ? "Missing code" : "OAuth failed") };

        const escapeHtml = (str: string) => str.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
        const safeJson = JSON.stringify(result).replace(/<\//g, "<\\/");

        const html = `<!DOCTYPE html>
<html>
<head><meta name="viewport" content="width=device-width,initial-scale=1"><title>Finishing connection…</title>
<style>body{font-family:system-ui,sans-serif;background:#071a24;color:#e8f4f2;display:grid;place-items:center;min-height:100vh;margin:0}p{opacity:.85}</style></head>
<body>
  <p>${result.success ? "Connection complete, closing…" : "Couldn't connect: " + escapeHtml(("error" in result ? result.error : "") ?? "Unknown error")}</p>
  <script>
    const result = ${safeJson};
    const type = result.success ? "appUserConnectorOAuthComplete" : "appUserConnectorOAuthFailed";
    const message = { type, connectorId: result.connectorId, code: result.code ?? null, error: result.error ?? null };
    if (window.opener && window.opener !== window) {
      window.opener.postMessage(message, window.location.origin);
    }
    setTimeout(function(){ window.close(); }, result.success ? 300 : 4000);
  </script>
</body>
</html>`;

        return new Response(html, { headers: { "Content-Type": "text/html; charset=utf-8", "cache-control": "no-store" } });
      },
    },
  },
});
