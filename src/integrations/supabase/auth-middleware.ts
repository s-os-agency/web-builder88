import { createMiddleware } from "@tanstack/react-start";
import { getRequest } from "@tanstack/react-start/server";
import { createClient } from "@neon/neon-js/supabase";
import type { Database } from "./types";
import { getNeonEndpoints } from "@/lib/neon-config";

export const requireNeonAuth = createMiddleware({ type: "function" }).server(async ({ next }) => {
  const request = getRequest();
  if (!request?.headers) throw new Error("Unauthorized: No request headers available");

  const authHeader = request.headers.get("authorization");
  if (!authHeader?.startsWith("Bearer ")) throw new Error("Unauthorized: No bearer token provided");
  const token = authHeader.slice(7).trim();
  if (!token || token.split(".").length !== 3) throw new Error("Unauthorized: Invalid token");

  const { authUrl, dataApiUrl } = getNeonEndpoints();
  const neon = createClient<Database>({
    auth: { url: authUrl },
    dataApi: {
      url: dataApiUrl,
      options: { global: { fetch: globalThis.fetch, headers: { Authorization: authHeader } } },
    },
  });
  const { data, error } = await neon.auth.getClaims(token);
  if (error || !data?.claims?.sub) throw new Error("Unauthorized: Invalid token");

  return next({ context: { supabase: neon, userId: data.claims.sub, claims: data.claims } });
});

/** Temporary compatibility alias for server functions still importing the old name. */
export const requireSupabaseAuth = requireNeonAuth;
