import { createClient as createDataApiClient } from "@neon/neon-js";
import { createClient as createAuthClient } from "@neon/neon-js/supabase";
import type { Database } from "@/integrations/supabase/types";
import { getNeonEndpoints } from "@/lib/neon-config";
import type { NeonPostgrestClient } from "@neon/neon-js";

export type UserContext = {
  userId: string;
  email: string | null;
  emailVerified: boolean;
  neon: NeonPostgrestClient<Database>;
};

export async function userFromRequest(request: Request): Promise<UserContext | null> {
  const authHeader = request.headers.get("authorization");
  if (!authHeader?.startsWith("Bearer ")) return null;
  const token = authHeader.slice(7).trim();
  if (!token || token.split(".").length !== 3) return null;

  const { authUrl, dataApiUrl } = getNeonEndpoints();
  const authClient = createAuthClient<Database>({
    auth: { url: authUrl },
    dataApi: { url: dataApiUrl, options: { global: { fetch: globalThis.fetch } } },
  });
  const { data, error } = await authClient.auth.getClaims(token);
  const claims = data?.claims;
  if (error || typeof claims?.sub !== "string") return null;

  const neon = createDataApiClient<Database>({
    dataApi: {
      url: dataApiUrl,
      getToken: async () => token,
      options: { global: { fetch: globalThis.fetch } },
    },
  });

  return {
    userId: claims.sub,
    email: typeof claims["email"] === "string" ? claims["email"] : null,
    emailVerified: claims["emailVerified"] === true,
    neon,
  };
}

export function json(data: unknown, status = 200, extra: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "content-type": "application/json", "cache-control": "no-store", ...extra },
  });
}
