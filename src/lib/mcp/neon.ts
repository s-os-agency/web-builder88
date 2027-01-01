import { createClient } from "@neon/neon-js/supabase";
import type { Database } from "@/integrations/supabase/types";
import type { ToolContext } from "@lovable.dev/mcp-js";
import { getNeonEndpoints } from "@/lib/neon-config";

/** Neon Data API client carrying the verified MCP caller's token, so RLS applies. */
export function neonForUser(ctx: ToolContext) {
  const token = ctx.getToken();
  if (!token) throw new Error("neonForUser requires a verified OAuth token");
  const { authUrl, dataApiUrl } = getNeonEndpoints();
  return createClient<Database>({
    auth: { url: authUrl },
    dataApi: {
      url: dataApiUrl,
      options: { global: { fetch: globalThis.fetch, headers: { Authorization: `Bearer ${token}` } } },
    },
  });
}
