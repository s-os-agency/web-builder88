import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

export const getInsights = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { projectId: string }) => d)
  .handler(async ({ data, context }) => {
    const { data: project } = await context.supabase.from("projects").select("name, description, published, visibility").eq("id", data.projectId).single();
    if (!project) throw new Error("Not found");
    const since = new Date(Date.now() - 30 * 864e5).toISOString();
    const { data: views } = await context.supabase.from("page_views").select("created_at, visitor_id, referrer").eq("project_id", data.projectId).gte("created_at", since).limit(1000);
    const rows = views ?? [];
    const byDay: Record<string, number> = {};
    const refs: Record<string, number> = {};
    rows.forEach((r) => {
      const d = r.created_at.slice(0, 10);
      byDay[d] = (byDay[d] ?? 0) + 1;
      const ref = r.referrer ? (() => { try { return new URL(r.referrer).hostname; } catch { return "direct"; } })() : "direct";
      refs[ref] = (refs[ref] ?? 0) + 1;
    });
    const summary = { app: project.name, live: project.published && project.visibility === "public", views30d: rows.length, uniqueVisitors: new Set(rows.map((r) => r.visitor_id)).size, viewsByDay: byDay, referrers: refs };
    const { generateResponse } = await import("@lovable.dev/ai-gateway");
    const res = await generateResponse({
      model: "openai/gpt-6-astra",
      instructions: "You are a product analytics advisor. Given usage stats for a small web app, write 3 concise, specific insights and recommendations as markdown bullets (max 25 words each). If there is little or no traffic, focus on launch and sharing tactics.",
      input: JSON.stringify(summary),
    });
    const r = res as { output_text?: string; output?: Array<{ content?: Array<{ type: string; text?: string }> }> };
    const text = r.output_text ?? r.output?.flatMap((o) => o.content ?? []).filter((c) => c.type === "output_text").map((c) => c.text).join("") ?? "";
    return { text };
  });
