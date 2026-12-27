import { createClient } from "@neon/neon-js/supabase";
import type { Database } from "@/integrations/supabase/types";
import { getNeonEndpoints } from "@/lib/neon-config";

export type UserContext = {
  userId: string;
  email: string | null;
  emailVerified: boolean;
  neon: ReturnType<typeof createClient<Database>>;
};

export async function userFromRequest(request: Request): Promise<UserContext | null> {
  const authHeader = request.headers.get("authorization");
  if (!authHeader?.startsWith("Bearer ")) return null;
  const token = authHeader.slice(7).trim();
  if (!token || token.split(".").length !== 3) return null;

  const { authUrl, dataApiUrl } = getNeonEndpoints();
  const neonClient = createClient<Database>({
    auth: { url: authUrl },
    dataApi: {
      url: dataApiUrl,
      options: { global: { fetch: globalThis.fetch, headers: { Authorization: authHeader } } },
    },
  });
  const { data, error } = await neonClient.auth.getClaims(token);
  const claims = data?.claims;
  if (error || typeof claims?.sub !== "string") return null;
  return {
    userId: claims.sub,
    email: typeof claims.email === "string" ? claims.email : null,
    emailVerified: claims.emailVerified === true,
    neon: neonClient,
  };
}

export function json(data: unknown, status = 200, extra: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "content-type": "application/json", "cache-control": "no-store", ...extra },
  });
}
