import { defineTool, ToolError } from "@lovable.dev/mcp-js";
import { z } from "zod";
import { supabaseForUser } from "../supabase";

export default defineTool({
  name: "get_app",
  title: "Get app details",
  description: "Show one app's details: status, public link path, version count and recent chat requests.",
  inputSchema: { app_id: z.string().uuid().describe("App id from list_apps.") },
  annotations: { readOnlyHint: true, openWorldHint: false },
  handler: async ({ app_id }, ctx) => {
    const sb = supabaseForUser(ctx);
    const { data: p, error } = await sb.from("projects").select("id, name, description, published, visibility, slug, created_at, updated_at").eq("id", app_id).maybeSingle();
    if (error) throw new ToolError("Couldn't load the app");
    if (!p) throw new ToolError("App not found or you don't have access");
    const { count } = await sb.from("project_versions").select("id", { count: "exact", head: true }).eq("project_id", app_id);
    const { data: msgs } = await sb.from("chat_messages").select("content, created_at").eq("project_id", app_id).eq("role", "user").order("created_at", { ascending: false }).limit(5);
    const app = {
      id: p.id, name: p.name, description: p.description ?? "", live: p.published && p.visibility === "public",
      public_path: p.slug ? `/a/${p.slug}` : "", versions: count ?? 0, created_at: p.created_at, updated_at: p.updated_at,
      recent_requests: (msgs ?? []).map((m) => ({ text: String(m.content).slice(0, 300), at: m.created_at })),
    };
    return { content: [{ type: "text", text: `${app.name} — ${app.live ? "live" : "private"}, ${app.versions} versions` }], structuredContent: { app } };
  },
});
