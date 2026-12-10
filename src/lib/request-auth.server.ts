/** Verifies a Builder88 bearer token on server routes (they skip server-fn middleware). */
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";

export type UserContext = { userId: string; email: string | null; sb: SupabaseClient<Database> };

export async function userFromRequest(request: Request): Promise<UserContext | null> {
  const auth = request.headers.get("authorization");
  if (!auth?.startsWith("Bearer ")) return null;
  const key = process.env["SUPABASE_PUBLISHABLE_KEY"]!;
  const sb = createClient<Database>(process.env["SUPABASE_URL"]!, key, {
    auth: { persistSession: false, autoRefreshToken: false, storage: undefined },
    global: { headers: { Authorization: auth, apikey: key } },
  });
  const { data } = await sb.auth.getUser(auth.slice(7));
  if (!data.user) return null;
  return { userId: data.user.id, email: data.user.email ?? null, sb };
}

export function json(data: unknown, status = 200, extra: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(data), { status, headers: { "content-type": "application/json", "cache-control": "no-store", ...extra } });
}
