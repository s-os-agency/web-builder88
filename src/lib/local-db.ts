import { supabase } from "@/integrations/supabase/client";

/**
 * Legacy import name retained while existing UI modules are migrated.
 * All project, chat, and version rows now persist in Neon Data API.
 */
export const localDb = supabase;

/** Kept for callers from the previous browser-local implementation. */
export function setLocalUserScope(_id: string | null) {
  // Neon RLS scopes every query from the signed-in Auth token.
}

/** Anonymous visitor identifier used only for public-app view analytics. */
export function visitorId(): string {
  if (typeof window === "undefined") return "";
  const key = "build88.public-visitor";
  let id = window.localStorage.getItem(key);
  if (!id) {
    id = crypto.randomUUID();
    window.localStorage.setItem(key, id);
  }
  return id;
}

/** Deletes an app; related chat, version, and analytics rows cascade in Neon. */
export async function deleteLocalProject(id: string) {
  const { error } = await supabase.from("projects").delete().eq("id", id);
  if (error) throw error;
}
