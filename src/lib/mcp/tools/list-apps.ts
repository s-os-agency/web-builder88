import { defineTool, ToolError } from "@lovable.dev/mcp-js";
import { supabaseForUser } from "../supabase";

export default defineTool({
  name: "list_apps",
  title: "List apps",
  description: "List the Builder88 apps you own or were invited to, newest first.",
  inputSchema: {},
  annotations: { readOnlyHint: true, openWorldHint: false },
  handler: async (_a, ctx) => {
    const { data, error } = await supabaseForUser(ctx).from("projects")
      .select("id, name, description, published, visibility, slug, updated_at").order("updated_at", { ascending: false }).limit(100);
    if (error) throw new ToolError("Couldn't load your apps");
    const apps = (data ?? []).map((p) => ({ id: p.id, name: p.name, description: p.description ?? "", live: p.published && p.visibility === "public", slug: p.slug ?? "", updated_at: p.updated_at }));
    return {
      content: [{ type: "text", text: apps.length ? apps.map((a) => `${a.id}: ${a.name}${a.live ? " (live)" : ""}`).join("\n") : "No apps yet." }],
      structuredContent: { apps },
    };
  },
});
