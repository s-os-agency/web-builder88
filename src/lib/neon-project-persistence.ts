import { neonClient } from "@/integrations/supabase/client";
import type { Database } from "@/integrations/supabase/types";

type ChatInsert = Database["public"]["Tables"]["chat_messages"]["Insert"];

export async function loadProjectChat(projectId: string) {
  const { data, error } = await neonClient
    .from("chat_messages")
    .select("id,role,content,mode,suggestions,attachments")
    .eq("project_id", projectId)
    .order("created_at");
  if (error) throw error;
  return data ?? [];
}

export async function insertProjectChatMessage(message: ChatInsert) {
  const { data, error } = await neonClient.from("chat_messages").insert(message).select("id").single();
  if (error || !data) throw error ?? new Error("Neon did not return the saved chat message.");
}

export async function updateProjectChatMessage(rowId: string, content: string) {
  const { data, error } = await neonClient
    .from("chat_messages")
    .update({ content })
    .eq("id", rowId)
    .select("id")
    .single();
  if (error || !data) throw error ?? new Error("Neon did not confirm the chat update.");
}

export async function saveProjectHtml(projectId: string, html: string) {
  const { data, error } = await neonClient
    .from("projects")
    .update({ html, updated_at: new Date().toISOString() })
    .eq("id", projectId)
    .select("id")
    .single();
  if (error || !data) throw error ?? new Error("Neon did not confirm the app save.");
}

export async function saveProjectVersion(projectId: string, html: string, prompt: string) {
  const { data, error } = await neonClient
    .from("project_versions")
    .insert({ project_id: projectId, html, prompt })
    .select("id")
    .single();
  if (error || !data) throw error ?? new Error("Neon did not return the saved history version.");
}

export async function loadProjectVersions(projectId: string) {
  const { data, error } = await neonClient
    .from("project_versions")
    .select("id,html,prompt,created_at")
    .eq("project_id", projectId)
    .order("created_at", { ascending: false })
    .limit(50);
  if (error) throw error;
  return data ?? [];
}
