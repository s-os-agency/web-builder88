/**
 * App User Connector helpers.
 *
 * Server-only. Read by TanStack Start server functions (`createServerFn`)
 * to start per-user OAuth and to make authenticated provider calls on
 * behalf of the end user that completed the OAuth flow.
 *
 * Never import this from a browser bundle — these functions read
 * server-side secrets from `process.env` and call the connector gateway
 * directly. Exposing them to the browser leaks credentials for
 * every app user in the workspace.
 *
 * The gateway base URL is passed in by the caller (Lovable's connector
 * knowledge files render the correct URL for the current environment).
 * One value works for both endpoints: the connector gateway's ingress
 * exposes the OAuth endpoints under `/api/*` and the proxy under the
 * connector-id path, with environment-specific path stripping handled
 * by the upstream router.
 */

import { getUserAccessToken, lovableProvider } from "@lovable.dev/lovable-auth-js/server";
import { getRequest } from "@tanstack/react-start/server";

// Loaded via `await import(...)` from other server fns, so this module is NOT in the
// static module graph: a nested `$`-server-fn call (e.g. $getIdentityToken) is absent
// from the server-fn manifest and throws "Server function info not found" at runtime.
// Read the identity token off the request directly — what $getIdentityToken does internally.
function getIdentityToken(): string | null {
  return getRequest()?.headers.get("x-lovable-identity-token") ?? null;
}

async function getAppUserGatewayAccessToken(gatewayBaseUrl: string, operation: string): Promise<string> {
  const identityToken = getIdentityToken();
  if (!identityToken) {
    throw new Error(
      `${operation} requires a signed-in Lovable user: no identity token was found on the request. For app-authenticated users pass their stored connectionAPIKey instead.`,
    );
  }
  return getUserAccessToken({
    subjectToken: identityToken,
    audience: "urn:lovable:service:connector-gateway",
    scope: "connector:invoke",
    provider: lovableProvider({
      tenantId: requireConnectorEnv("LOVABLE_CONNECTOR_TENANT_ID"),
      clientId: requireConnectorEnv("LOVABLE_CONNECTOR_OAUTH_CLIENT_ID"),
      clientSecret: requireConnectorEnv("LOVABLE_CONNECTOR_OAUTH_CLIENT_SECRET"),
    }),
  });
}

// lovableProvider names the login vars in its own error, so report the connector
// var that is actually missing before handing values over.
function requireConnectorEnv(name: string): string {
  const value = process.env[name];
  if (!value) {
    throw new Error(
      `${name} is not set. Run connector_app_user--connect_client to provision the project connector OAuth client.`,
    );
  }
  return value;
}

function requireApiKey(): string {
  const key = process.env['LOVABLE_API_KEY'];
  if (!key) {
    throw new Error(
      "LOVABLE_API_KEY is not set. App User Connector calls require a server-side workspace token.",
    );
  }
  return key;
}

export interface AppUserOAuthAuthorizeParams {
  gatewayBaseUrl: string;
  connectorId: string;
  appUserId: string;
  clientAPIKey: string;
  returnUrl: string;
  credentialsConfiguration?: Record<string, unknown>;
  /**
   * "web_message" selects the keyless Lovable-identity flow. Redirect/default
   * selects workspace-key authorization and returns a code for server exchange.
   */
  responseMode?: "redirect" | "web_message";
  /**
   * Origin the gateway posts the web_message result to. Must be the opener's
   * live origin (window.location.origin) — inside the editor preview that
   * differs from returnUrl, and a mismatch means the browser drops the message.
   * connectAppUser supplies this; you rarely set it by hand.
   */
  webMessageTargetOrigin?: string;
}

export interface AppUserOAuthAuthorizeResponse {
  authorizationUrl: string;
  sessionId: string;
}

export async function authorizeAppUserOAuth(
  params: AppUserOAuthAuthorizeParams,
): Promise<AppUserOAuthAuthorizeResponse> {
  // web_message is keyless Lovable identity; redirect uses the workspace key
  // and returns a code even when the editor injects a Lovable identity token.
  const identityToken = getIdentityToken();
  if (params.responseMode === "web_message" && !identityToken) {
    throw new Error(
      "web_message requires a signed-in Lovable user. Use redirect mode for app-authenticated users so the connection key stays server-side.",
    );
  }
  const bearer = params.responseMode === "web_message"
    ? await getAppUserGatewayAccessToken(params.gatewayBaseUrl, "authorizeAppUserOAuth")
    : requireApiKey();
  const headers: Record<string, string> = {
    Authorization: `Bearer ${bearer}`,
    "Content-Type": "application/json",
    "X-Client-Api-Key": params.clientAPIKey,
  };
  const res = await fetch(`${params.gatewayBaseUrl}/api/v1/app-users/oauth2/authorize`, {
    method: "POST",
    headers,
    body: JSON.stringify({
      connector_id: params.connectorId,
      app_user_id: params.appUserId,
      return_url: params.returnUrl,
      credentials_configuration: params.credentialsConfiguration,
      response_mode: params.responseMode,
      web_message_target_origin: params.webMessageTargetOrigin,
      // Keyless connects resolve from the caller's identity, so ask the gateway
      // to keep the connection key out of the browser.
      omit_connection_key: params.responseMode === "web_message",
    }),
  });

  const text = await res.text();
  if (!res.ok) {
    throw new Error(`App User OAuth start failed (${res.status}): ${text || res.statusText}`);
  }

  let body: { authorization_url?: string; session_id?: string };
  try {
    body = text ? JSON.parse(text) : {};
  } catch {
    throw new Error(`App User OAuth start returned invalid JSON: ${text.slice(0, 200)}`);
  }
  if (!body.authorization_url) {
    throw new Error("App User OAuth start response missing authorization_url");
  }
  return {
    authorizationUrl: body.authorization_url,
    sessionId: body.session_id ?? "",
  };
}
/**
 * Union of the two calling conventions, one per auth mode:
 * - Lovable-signed-in users: omit connectionAPIKey — the call authenticates
 *   with the request's identity token.
 * - App-authenticated users: pass their stored per-user connection key
 *   (lovack_*). Narrow string | null lookups before calling; the union
 *   rejects a possibly-missing key.
 */
export type CallAsAppUserParams = {
  gatewayBaseUrl: string;
  connectorId: string;
  /** Path under the connector, e.g. "/gmail/v1/users/me/profile". Leading slash optional. */
  path: string;
  init?: RequestInit;
  /** Scopes this call needs (names without spaces or commas, at most 64); a grant missing one is answered 401 credential_scopes_stale instead of reaching the provider. */
  requiredScopes?: string[];
} & ({ connectionAPIKey?: never } | { connectionAPIKey: string });

export async function callAsAppUser({
  gatewayBaseUrl,
  connectionAPIKey,
  connectorId,
  path,
  init,
  requiredScopes,
}: CallAsAppUserParams): Promise<Response> {
  const normalizedPath = path.startsWith("/") ? path : `/${path}`;
  const headers = new Headers(init?.headers);
  if (connectionAPIKey) {
    headers.set("Authorization", `Bearer ${requireApiKey()}`);
    headers.set("X-Connection-Api-Key", connectionAPIKey);
  } else {
    // No connection key: the gateway resolves the connection from the verified
    // identity token + connector. One connection per (user, connector).
    const bearer = await getAppUserGatewayAccessToken(gatewayBaseUrl, "callAsAppUser");
    headers.set("Authorization", `Bearer ${bearer}`);
  }
  if (requiredScopes?.length) {
    headers.set("X-Lovable-Required-Scopes", requiredScopes.join(" "));
  }
  return fetch(`${gatewayBaseUrl}/${connectorId}${normalizedPath}`, {
    ...init,
    headers,
  });
}

/**
 * A gateway 401 whose body type starts with "credential_" means this user's
 * connection must be re-authorized. No other 401 is a reconnect.
 */
export async function appUserReconnectRequired(res: Response): Promise<boolean> {
  if (res.status !== 401) return false;
  const body = (await res.clone().json().catch(() => null)) as { type?: unknown } | null;
  return typeof body?.type === "string" && body.type.startsWith("credential_");
}
/**
 * Same two conventions as CallAsAppUserParams: omit connectionAPIKey for
 * Lovable-signed-in users, pass the stored key for app-authenticated users.
 */
export type DisconnectAppUserParams = {
  gatewayBaseUrl: string;
  connectorId: string;
} & ({ connectionAPIKey?: never } | { connectionAPIKey: string });

export async function disconnectAppUser({
  gatewayBaseUrl,
  connectionAPIKey,
  connectorId,
}: DisconnectAppUserParams): Promise<void> {
  const headers = new Headers();
  if (connectionAPIKey) {
    headers.set("Authorization", `Bearer ${requireApiKey()}`);
    headers.set("X-Connection-Api-Key", connectionAPIKey);
  } else {
    const bearer = await getAppUserGatewayAccessToken(gatewayBaseUrl, "disconnectAppUser");
    headers.set("Authorization", `Bearer ${bearer}`);
  }
  headers.set("Content-Type", "application/json");
  const res = await fetch(`${gatewayBaseUrl}/api/v1/app-users/connection`, {
    method: "DELETE",
    headers,
    body: JSON.stringify({ connector_id: connectorId }),
  });

  const text = await res.text();
  if (!res.ok) {
    throw new Error(`App User disconnect failed (${res.status}): ${text || res.statusText}`);
  }
}

export interface ExchangeAppUserOAuthCodeResult {
  connectionAPIKey: string;
  connectorId: string;
}

/**
 * Swap the one-time `code` from a redirect landing page for the per-user
 * connection key (`lovack_*`). Server-only — it authenticates the redeem
 * call to the gateway with a server-side secret. Call it from a createServerFn
 * handler, then persist the returned connectionAPIKey server-side against the
 * signed-in app user. The code is single-use and short-lived, so exchange it as
 * soon as the redirect lands.
 */
export async function exchangeAppUserOAuthCode(
  gatewayBaseUrl: string,
  code: string,
): Promise<ExchangeAppUserOAuthCodeResult> {
  const bearer = requireApiKey();
  const res = await fetch(`${gatewayBaseUrl}/api/v1/app-users/oauth2/exchange`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${bearer}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ code }),
  });

  const text = await res.text();
  if (!res.ok) {
    throw new Error(`App User OAuth exchange failed (${res.status}): ${text || res.statusText}`);
  }

  let body: { api_key?: string; connector_id?: string };
  try {
    body = text ? JSON.parse(text) : {};
  } catch {
    throw new Error(`App User OAuth exchange returned invalid JSON: ${text.slice(0, 200)}`);
  }
  if (!body.api_key) {
    throw new Error("App User OAuth exchange response missing api_key");
  }
  if (!body.connector_id) {
    throw new Error("App User OAuth exchange response missing connector_id");
  }
  return { connectionAPIKey: body.api_key, connectorId: body.connector_id };
}
