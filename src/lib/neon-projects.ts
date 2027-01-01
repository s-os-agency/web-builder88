import { neonClient } from "@/integrations/supabase/client";

type NewProject = {
  name: string;
  description: string | null;
  html?: string | null;
};

async function requireCurrentUser() {
  const { data, error } = await neonClient.auth.getUser();
  if (error || !data.user) throw new Error("Sign in to access your apps.");
  return data.user;
}

export async function listMyProjects() {
  const user = await requireCurrentUser();
  const { data, error } = await neonClient
    .from("projects")
    .select("id,name,description,html,published,visibility,slug,updated_at")
    .eq("owner_id", user.id)
    .order("updated_at", { ascending: false });
  if (error) throw error;
  return data ?? [];
}

export async function createMyProject(input: NewProject) {
  const user = await requireCurrentUser();
  const { data, error } = await neonClient
    .from("projects")
    .insert({ ...input, owner_id: user.id })
    .select("id")
    .single();
  if (error || !data) throw error ?? new Error("Neon did not return the created app.");
  return data;
}

export async function deleteMyProject(id: string) {
  const user = await requireCurrentUser();
  const { data, error } = await neonClient
    .from("projects")
    .delete()
    .eq("id", id)
    .eq("owner_id", user.id)
    .select("id")
    .single();
  if (error || !data) throw error ?? new Error("The app was not deleted.");
}
