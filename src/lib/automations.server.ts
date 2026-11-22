/** Executes automations for real. Server-only. */
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { isDue, renderTemplate, type ActionType } from "@/lib/automation-shared";
import { performIntegration, type Source } from "@/lib/integrations.server";
import type { Tables } from "@/integrations/supabase/types";

type Automation = Tables<"automations">;

export async function executeAutomation(a: Automation, data: Record<string, unknown>, source: Source): Promise<{ ok: boolean; error?: string }> {
  const cfg = (a.action_config ?? {}) as Record<string, string>;
  const r = (k: string, fallback = "") => renderTemplate(cfg[k] ?? fallback, data);
  let ok = true;
  let error: string | undefined;
  try {
    switch (a.action_type as ActionType | "none") {
      case "slack_message":
        await performIntegration(a.project_id, "slack.send", { text: r("text") || `${a.name} ran` }, source);
        break;
      case "sheets_row": {
        const cols = (cfg["columns"] ?? "").split(",").map((c) => c.trim()).filter(Boolean);
        const row = cols.length ? Object.fromEntries(cols.map((c) => [c, data[c] ?? ""])) : { ...data };
        if (!Object.keys(row).length) row["event"] = a.trigger_config ?? a.name;
        if (!("time" in row)) row["time"] = new Date().toISOString();
        await performIntegration(a.project_id, "sheets.append", { row }, source);
        break;
      }
      case "gmail_notify":
        await performIntegration(a.project_id, "gmail.notify", { subject: r("subject") || a.name, text: r("text") || JSON.stringify(data, null, 2) }, source);
        break;
      case "calendar_event":
        await performIntegration(a.project_id, "calendar.createEvent", { title: r("title") || a.name, start: r("start", "{{start}}"), end: r("end", "{{end}}") }, source);
        break;
      default:
        throw new Error("This automation has no action yet. Edit it and pick one.");
    }
  } catch (err) {
    ok = false;
    error = err instanceof Error ? err.message : "Automation failed";
  }
  await supabaseAdmin.from("automations").update({
    run_count: a.run_count + 1,
    last_run_at: new Date().toISOString(),
    last_status: ok ? "ok" : "error",
    last_error: error ?? null,
  }).eq("id", a.id);
  return error ? { ok, error } : { ok };
}

/** Runs every enabled automation listening for `event` (or "*"). Returns how many ran. */
export async function runAutomationsForEvent(projectId: string, event: string, data: Record<string, unknown>, source: Source): Promise<number> {
  const { data: list } = await supabaseAdmin
    .from("automations")
    .select("*")
    .eq("project_id", projectId)
    .eq("enabled", true)
    .eq("trigger_type", "event")
    .in("trigger_config", [event, "*"])
    .limit(10);
  let n = 0;
  for (const a of list ?? []) {
    await executeAutomation(a, { ...data, event }, source);
    n++;
  }
  return n;
}

/** Runs scheduled automations ("hourly" | "daily" | "weekly") that are due. Returns how many ran. */
export async function runDueSchedules(): Promise<number> {
  const { data: list } = await supabaseAdmin.from("automations").select("*").eq("enabled", true).eq("trigger_type", "schedule").limit(200);
  const now = new Date();
  let n = 0;
  for (const a of list ?? []) {
    if (!isDue(a.trigger_config, a.last_run_at, now)) continue;
    const { data: p } = await supabaseAdmin.from("projects").select("name").eq("id", a.project_id).maybeSingle();
    await executeAutomation(a, { app: p?.name ?? "Your app", date: now.toISOString().slice(0, 10), time: now.toISOString(), schedule: a.trigger_config ?? "" }, "automation");
    n++;
  }
  return n;
}
