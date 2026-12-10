import { defineTool, ToolError } from "@lovable.dev/mcp-js";
import { z } from "zod";
import { supabaseForUser } from "../supabase";

export default defineTool({
  name: "create_app",
  title: "Create app",
  description: "Create a new, empty Builder88 app with a name and an idea; open it in Builder88 to build it.",
  inputSchema: {
    name: z.string().trim().min(1).max(80).describe("App name."),
    idea: z.string().max(2000).optional().describe("What the app should do."),
  },
  annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: false },
  handler: async ({ name, idea }, ctx) => {
    const uid = ctx.getUserId();
    if (!uid) throw new ToolError("Not signed in");
    const { data, error } = await supabaseForUser(ctx).from("projects").insert({ owner_id: uid, name, description: idea ?? null }).select("id, name").single();
    if (error || !data) throw new ToolError("Couldn't create the app");
    return { content: [{ type: "text", text: `Created "${data.name}". Open /build/${data.id} in Builder88 to build it.` }], structuredContent: { app: { id: data.id, name: data.name, builder_path: `/build/${data.id}` } } };
  },
});
