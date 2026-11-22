import { createServerFn } from "@tanstack/react-start";
import { getRequest } from "@tanstack/react-start/server";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { CONNECTORS, GATEWAY_BASE_URL, connectorMeta, isConnectorId, type ConnectorId } from "@/lib/connectors";

function connectorInput(d: { connectorId: string }): { connectorId: ConnectorId } {
  if (!isConnectorId(d?.connectorId)) throw new Error("Unknown connection.");
  return { connectorId: d.connectorId };
}

export type MyConnection = {
  id: ConnectorId;
  /** The workspace has an OAuth client set up for this service. */
  available: boolean;
  connected: boolean;
  accountLabel: string | null;
  reconnectRequired: boolean;
  connectedAt: string | null;
};

export const getMyConnections = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }): Promise<MyConnection[]> => {
    const { listConnectionsForUser } = await import("@/lib/appUserConnections.server");
    const rows = await listConnectionsForUser(context.userId);
    return CONNECTORS.map((c) => {
      const r = rows.find((x) => x.connector_id === c.id);
      return {
        id: c.id,
        available: !!process.env[c.clientEnv],
        connected: !!r,
        accountLabel: r?.account_label ?? null,
        reconnectRequired: r?.reconnect_required ?? false,
        connectedAt: r?.updated_at ?? null,
      };
    });
  });

export const startConnect = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(connectorInput)
  .handler(async ({ data, context }) => {
    const meta = connectorMeta(data.connectorId)!;
    const clientAPIKey = process.env[meta.clientEnv];
    if (!clientAPIKey) throw new Error(`${meta.name} isn't available yet: the workspace admin still needs to set it up.`);
    const request = getRequest();
    if (!request) throw new Error("Connections must start from the app.");
    const url = new URL(request.url);
    // x-forwarded-host is proxy-sanitized only behind the sandbox's localhost
    // rewrite; elsewhere it is client-spoofable, so trust the request URL.
    const sandboxHost = url.hostname === "localhost" ? request.headers.get("x-forwarded-host") : null;
    const returnUrl = new URL("/api/public/oauth/return", sandboxHost ? `https://${sandboxHost}` : url.origin).toString();
    const { authorizeAppUserOAuth } = await import("@/integrations/lovable/appUserConnector");
    const { authorizationUrl } = await authorizeAppUserOAuth({
      gatewayBaseUrl: GATEWAY_BASE_URL,
      connectorId: data.connectorId,
      appUserId: context.userId,
      clientAPIKey,
      returnUrl,
      credentialsConfiguration: { scopes: meta.scopes },
    });
    return { authorizationUrl };
  });

export const completeConnection = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { connectorId: string; code: string }) => {
    const { connectorId } = connectorInput(d);
    if (typeof d.code !== "string" || d.code.length < 8 || d.code.length > 2000) throw new Error("Invalid sign-in code.");
    return { connectorId, code: d.code };
  })
  .handler(async ({ data, context }) => {
    const { exchangeAppUserOAuthCode } = await import("@/integrations/lovable/appUserConnector");
    const { saveConnectionKeyForUser } = await import("@/lib/appUserConnections.server");
    const { connectionAPIKey, connectorId } = await exchangeAppUserOAuthCode(GATEWAY_BASE_URL, data.code);
    if (connectorId !== data.connectorId) throw new Error("The sign-in returned a different service. Please try again.");
    await saveConnectionKeyForUser(context.userId, connectorId, connectionAPIKey, null);
    let label: string | null = connectorMeta(connectorId)!.family === "Google Workspace" ? "Google account" : null;
    if (connectorId === "slack") {
      try {
        const { slackIdentity } = await import("@/lib/providers.server");
        label = await slackIdentity(context.userId);
      } catch (e) {
        console.error("slack identity lookup failed", e);
      }
    }
    if (label) await saveConnectionKeyForUser(context.userId, connectorId, connectionAPIKey, label);
    return { ok: true as const, accountLabel: label };
  });

export const disconnectConnection = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(connectorInput)
  .handler(async ({ data, context }) => {
    const { getConnectionKeyForUser, deleteConnectionForUser } = await import("@/lib/appUserConnections.server");
    const { disconnectAppUser } = await import("@/integrations/lovable/appUserConnector");
    const key = await getConnectionKeyForUser(context.userId, data.connectorId);
    if (key) {
      try {
        await disconnectAppUser({ gatewayBaseUrl: GATEWAY_BASE_URL, connectionAPIKey: key, connectorId: data.connectorId });
      } catch (e) {
        // Already gone on the gateway side: still remove our copy.
        console.error("gateway disconnect failed", e);
      }
    }
    await deleteConnectionForUser(context.userId, data.connectorId);
    return { ok: true as const };
  });
