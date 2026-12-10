import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useState } from "react";
import { toast } from "sonner";
import { CircleCheck, Clock, Loader2, Play, Trash2, TriangleAlert, Zap } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { ConnectorIcon } from "@/components/b88/plugin-icon";
import { ACTION_TYPES, SCHEDULES, actionMeta, isValidEventName, type ActionType } from "@/lib/automation-shared";
import { connectorMeta } from "@/lib/connectors";
import { getProjectIntegrations, runAutomationNow } from "@/lib/integrations.functions";

export function AutomationsPanel({ projectId, canEdit }: { projectId: string; canEdit: boolean }) {
  const fetchIntegrations = useServerFn(getProjectIntegrations);
  const run = useServerFn(runAutomationNow);
  const { data: integrations } = useQuery({ queryKey: ["project-integrations", projectId], queryFn: () => fetchIntegrations({ data: { projectId } }) });
  const { data = [], refetch, isLoading } = useQuery({ queryKey: ["automations", projectId], queryFn: async () => (await supabase.from("automations").select("*").eq("project_id", projectId).order("created_at")).data ?? [] });
  const [name, setName] = useState("");
  const [trigger, setTrigger] = useState<"event" | "schedule">("event");
  const [eventName, setEventName] = useState("signup");
  const [schedule, setSchedule] = useState("daily");
  const [actionType, setActionType] = useState<ActionType>("slack_message");
  const [fields, setFields] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const [running, setRunning] = useState<string | null>(null);

  const action = actionMeta(actionType)!;
  const ready = (t: string) => !!integrations?.find((i) => i.id === actionMeta(t)?.connector)?.integration;

  async function create(e: React.FormEvent) {
    e.preventDefault();
    if (trigger === "event" && !isValidEventName(eventName.trim())) { toast.error("Event names can use letters, numbers, dots, - and _."); return; }
    setSaving(true);
    const { error } = await supabase.from("automations").insert({
      project_id: projectId,
      name: name.trim(),
      trigger_type: trigger,
      trigger_config: trigger === "event" ? eventName.trim() : schedule,
      action: action.label,
      action_type: actionType,
      action_config: fields,
    });
    setSaving(false);
    if (error) { toast.error("Couldn't save the automation"); return; }
    setName(""); setFields({});
    refetch();
    toast.success("Automation created", { description: trigger === "event" ? `It runs whenever your app sends “${eventName.trim()}”.` : "It runs on schedule in the background." });
  }

  async function runNow(id: string) {
    setRunning(id);
    try {
      const r = await run({ data: { automationId: id } });
      if (r.ok) toast.success("Test run worked"); else toast.error(r.error ?? "Test run failed");
    } catch (e) {
      toast.error((e as Error).message);
    }
    setRunning(null);
    refetch();
  }

  return (
    <div className="space-y-6">
      {canEdit && (
        <section className="rounded-2xl border border-border bg-surface/60 p-6 shadow-card">
          <h2 className="text-lg font-semibold">New automation</h2>
          <p className="mt-1 text-sm text-muted-foreground">When something happens in your app — or on a schedule — Builder88 does the work in the background.</p>
          <form onSubmit={create} className="mt-5 grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5 sm:col-span-2">
              <Label htmlFor="auto-name">Name</Label>
              <Input id="auto-name" required value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Tell the team about new sign-ups" className="h-10" />
            </div>
            <div className="space-y-1.5">
              <Label>When</Label>
              <div className="flex rounded-lg border border-border p-0.5 text-sm">
                <button type="button" onClick={() => setTrigger("event")} className={`flex flex-1 items-center justify-center gap-1.5 rounded-md py-1.5 ${trigger === "event" ? "bg-surface-2" : "text-muted-foreground"}`}><Zap className="size-3.5" />Something happens</button>
                <button type="button" onClick={() => setTrigger("schedule")} className={`flex flex-1 items-center justify-center gap-1.5 rounded-md py-1.5 ${trigger === "schedule" ? "bg-surface-2" : "text-muted-foreground"}`}><Clock className="size-3.5" />On a schedule</button>
              </div>
              {trigger === "event" ? (
                <>
                  <Input value={eventName} onChange={(e) => setEventName(e.target.value)} placeholder="signup" className="h-10 font-mono" aria-label="Event name" />
                  <p className="text-xs text-muted-foreground">Your app sends events like <span className="font-mono">signup</span> or <span className="font-mono">order</span>. Saving a cloud record sends <span className="font-mono">tasks.added</span>. Use <span className="font-mono">*</span> for every event.</p>
                </>
              ) : (
                <select value={schedule} onChange={(e) => setSchedule(e.target.value)} className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm" aria-label="Schedule">
                  {SCHEDULES.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}
                </select>
              )}
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="auto-action">Then</Label>
              <select id="auto-action" value={actionType} onChange={(e) => { setActionType(e.target.value as ActionType); setFields({}); }} className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm">
                {ACTION_TYPES.map((a) => <option key={a.type} value={a.type}>{a.label}{ready(a.type) ? "" : " (needs setup)"}</option>)}
              </select>
              {!ready(actionType) && <p className="flex items-center gap-1.5 text-xs text-warning"><TriangleAlert className="size-3.5" />Set up {connectorMeta(action.connector)?.name} in Integrations first.</p>}
            </div>
            {action.fields.map((f) => (
              <div key={f.key} className={`space-y-1.5 ${f.multiline ? "sm:col-span-2" : ""}`}>
                <Label htmlFor={`f-${f.key}`}>{f.label}</Label>
                {f.multiline ? (
                  <Textarea id={`f-${f.key}`} rows={3} value={fields[f.key] ?? ""} onChange={(e) => setFields((p) => ({ ...p, [f.key]: e.target.value }))} placeholder={f.placeholder} />
                ) : (
                  <Input id={`f-${f.key}`} value={fields[f.key] ?? ""} onChange={(e) => setFields((p) => ({ ...p, [f.key]: e.target.value }))} placeholder={f.placeholder} className="h-10" />
                )}
              </div>
            ))}
            <p className="text-xs text-muted-foreground sm:col-span-2">Use <span className="font-mono">{"{{field}}"}</span> to insert data from the event, e.g. <span className="font-mono">{"{{name}}"}</span> or <span className="font-mono">{"{{email}}"}</span>.</p>
            <Button variant="hero" type="submit" disabled={saving} className="sm:col-span-2">{saving ? <Loader2 className="animate-spin" /> : <Zap />}Create automation</Button>
          </form>
        </section>
      )}

      <section className="rounded-2xl border border-border bg-surface/60 p-6 shadow-card">
        <h2 className="text-lg font-semibold">Your automations</h2>
        {isLoading ? <div className="mt-5 h-20 animate-pulse rounded-xl bg-surface-2/50" /> : data.length === 0 ? <p className="mt-4 text-sm text-muted-foreground">None yet. Create one above.</p> : (
          <ul className="mt-5 space-y-3">
            {data.map((a) => {
              const meta = actionMeta(a.action_type);
              const when = a.trigger_type === "schedule" ? SCHEDULES.find((s) => s.value === a.trigger_config)?.label ?? a.trigger_config : `When “${a.trigger_config}” happens`;
              return (
                <li key={a.id} className="flex flex-col gap-3 rounded-xl border border-border p-4 sm:flex-row sm:items-center">
                  <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-surface-2">{meta ? <ConnectorIcon id={meta.connector} className="size-4 text-primary" /> : <TriangleAlert className="size-4 text-warning" />}</span>
                  <div className="min-w-0 flex-1">
                    <p className="font-medium">{a.name}</p>
                    <p className="text-sm text-muted-foreground">{when} → {meta?.label ?? "No action chosen — recreate this automation"}</p>
                    <p className="mt-1 flex items-center gap-1.5 text-xs text-muted-foreground">
                      {a.last_status === "ok" && <CircleCheck className="size-3.5 text-primary" />}
                      {a.last_status === "error" && <TriangleAlert className="size-3.5 text-destructive" />}
                      Ran {a.run_count} time{a.run_count === 1 ? "" : "s"}{a.last_run_at && ` · last ${new Date(a.last_run_at).toLocaleString()}`}
                    </p>
                    {a.last_status === "error" && a.last_error && <p className="mt-1 text-xs text-destructive">{a.last_error}</p>}
                  </div>
                  {canEdit && (
                    <div className="flex items-center gap-2">
                      <Button size="sm" variant="glass" disabled={running === a.id || !meta} onClick={() => runNow(a.id)}>{running === a.id ? <Loader2 className="animate-spin" /> : <Play />}Test</Button>
                      <Switch checked={a.enabled} aria-label="Enabled" onCheckedChange={async (v) => { await supabase.from("automations").update({ enabled: v }).eq("id", a.id); refetch(); }} />
                      <button aria-label="Delete automation" onClick={async () => { await supabase.from("automations").delete().eq("id", a.id); refetch(); }}><Trash2 className="size-4 text-muted-foreground hover:text-destructive" /></button>
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </div>
  );
}
