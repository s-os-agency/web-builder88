import { Link } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { CircleCheck, ExternalLink, FlaskConical, Loader2, Pencil, Plug, Plus, Trash2, TriangleAlert } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { ConnectorIcon } from "@/components/b88/plugin-icon";
import { useConnect } from "@/components/b88/use-connect";
import { CONNECTORS, type ConnectorMeta, type IntegrationConfig } from "@/lib/connectors";
import {
  createSpreadsheet, getProjectIntegrations, listMySlackChannels, saveIntegration, testIntegration, type ProjectIntegration,
} from "@/lib/integrations.functions";

export function IntegrationsPanel({ projectId, projectName, canEdit }: { projectId: string; projectName: string; canEdit: boolean }) {
  const qc = useQueryClient();
  const fetchAll = useServerFn(getProjectIntegrations);
  const { data, isLoading, error } = useQuery({ queryKey: ["project-integrations", projectId], queryFn: () => fetchAll({ data: { projectId } }) });
  const refresh = () => { qc.invalidateQueries({ queryKey: ["project-integrations", projectId] }); qc.invalidateQueries({ queryKey: ["my-connections"] }); qc.invalidateQueries({ queryKey: ["integration-events", projectId] }); };
  const { connect, connecting } = useConnect(refresh);

  return (
    <section className="rounded-2xl border border-border bg-surface/60 p-6 shadow-card">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold">Integrations</h2>
          <p className="mt-1 text-sm text-muted-foreground">Connect your own Slack and Google accounts, choose where data goes, and your app uses them for real.</p>
        </div>
        <Link to="/connections" className="flex items-center gap-1.5 rounded-full border border-border px-3 py-1.5 text-xs hover:border-primary"><Plug className="size-3.5" />My connections</Link>
      </div>
      {isLoading ? (
        <div className="mt-6 grid gap-3 lg:grid-cols-2">{CONNECTORS.map((c) => <div key={c.id} className="h-36 animate-pulse rounded-xl bg-surface-2/50" />)}</div>
      ) : error ? (
        <p className="mt-6 text-sm text-destructive">{(error as Error).message}</p>
      ) : (
        <div className="mt-6 grid gap-3 lg:grid-cols-2">
          {CONNECTORS.map((c) => {
            const row = data?.find((d) => d.id === c.id);
            return row ? (
              <IntegrationCard key={c.id} meta={c} row={row} projectId={projectId} projectName={projectName} canEdit={canEdit} connecting={connecting === c.id} onConnect={(re) => connect(c.id, re)} onChange={refresh} />
            ) : null;
          })}
        </div>
      )}
      <p className="mt-5 text-xs text-muted-foreground">Each integration runs as the teammate who set it up. Builder88 stores connections encrypted and never shows them to the app or its visitors.</p>
    </section>
  );
}

function IntegrationCard({ meta, row, projectId, projectName, canEdit, connecting, onConnect, onChange }: {
  meta: ConnectorMeta; row: ProjectIntegration; projectId: string; projectName: string; canEdit: boolean; connecting: boolean;
  onConnect: (reconnect: boolean) => Promise<boolean>; onChange: () => void;
}) {
  const [editing, setEditing] = useState(false);
  const [testing, setTesting] = useState(false);
  const test = useServerFn(testIntegration);
  const integ = row.integration;
  const needsReconnect = row.mine.connected && row.mine.reconnectRequired;

  async function runTest() {
    setTesting(true);
    try {
      const r = await test({ data: { projectId, connectorId: meta.id } });
      toast.success(r.message);
    } catch (e) {
      toast.error((e as Error).message);
    }
    setTesting(false);
    onChange();
  }

  async function remove() {
    const { error } = await supabase.from("integrations").delete().eq("project_id", projectId).eq("provider", meta.id);
    if (error) { toast.error("Couldn't remove the integration"); return; }
    toast.success(`${meta.name} removed from this app`);
    onChange();
  }

  return (
    <div className={`flex flex-col rounded-xl border p-4 ${integ ? "border-primary/40 bg-primary/5" : "border-border"}`}>
      <div className="flex items-start gap-3">
        <span className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-surface-2"><ConnectorIcon id={meta.id} className="size-5 text-primary" /></span>
        <div className="min-w-0 flex-1">
          <p className="font-medium">{meta.name}</p>
          <p className="text-xs text-muted-foreground">{meta.description}</p>
        </div>
        {integ && <span className="flex items-center gap-1 rounded-full bg-primary/15 px-2 py-0.5 text-[11px] font-medium text-primary"><CircleCheck className="size-3" />Live</span>}
      </div>

      {!row.available ? (
        <p className="mt-4 rounded-lg bg-surface-2/60 p-3 text-xs text-muted-foreground">Coming soon — a workspace admin needs to switch on {meta.name} for Builder88 first.</p>
      ) : integ && !editing ? (
        <div className="mt-4 flex flex-1 flex-col">
          <ConfigSummary id={meta.id} config={integ.config} />
          <p className="mt-2 text-xs text-muted-foreground">Set up by {integ.connectedByMe ? "you" : integ.connectedByName ?? "a teammate"}</p>
          {integ.connectedByMe && needsReconnect && (
            <button onClick={() => onConnect(true)} className="mt-2 flex items-center gap-1.5 text-left text-xs text-warning"><TriangleAlert className="size-3.5" />Your {meta.name} access needs to be renewed — Reconnect {meta.name}</button>
          )}
          {canEdit && (
            <div className="mt-auto flex flex-wrap gap-2 pt-4">
              <Button size="sm" variant="glass" disabled={testing} onClick={runTest}>{testing ? <Loader2 className="animate-spin" /> : <FlaskConical />}Send test</Button>
              <Button size="sm" variant="ghost" onClick={() => setEditing(true)} disabled={!row.mine.connected || !integ.canManage} title={!row.mine.connected ? `Connect your own ${meta.name} to change this` : !integ.canManage ? "Only the project owner or connecting teammate can change this" : undefined}><Pencil />Change</Button>
              <Button size="sm" variant="ghost" onClick={remove} disabled={!integ.canManage} title={!integ.canManage ? "Only the project owner or connecting teammate can remove this" : undefined}><Trash2 />Remove</Button>
            </div>
          )}
        </div>
      ) : !canEdit ? (
        <p className="mt-4 text-xs text-muted-foreground">Only owners and editors can set this up.</p>
      ) : !row.mine.connected || needsReconnect ? (
        <div className="mt-4">
          <ul className="mb-4 space-y-1 text-xs text-muted-foreground">{meta.abilities.map((a) => <li key={a}>• {a}</li>)}</ul>
          <Button variant="hero" size="sm" disabled={connecting} onClick={() => onConnect(needsReconnect)}>
            {connecting ? <Loader2 className="animate-spin" /> : <Plug />}{needsReconnect ? `Reconnect ${meta.name}` : `Connect ${meta.name}`}
          </Button>
        </div>
      ) : (
        <SetupForm meta={meta} initial={integ?.config ?? {}} projectId={projectId} projectName={projectName} accountLabel={row.mine.accountLabel} onCancel={integ ? () => setEditing(false) : undefined} onSaved={() => { setEditing(false); onChange(); }} />
      )}
    </div>
  );
}

function ConfigSummary({ id, config }: { id: string; config: IntegrationConfig }) {
  const line = (k: string, v: React.ReactNode) => <p className="text-sm"><span className="text-muted-foreground">{k}: </span>{v}</p>;
  if (id === "slack") return line("Channel", `#${config.channelName ?? "channel"}`);
  if (id === "google_sheets") return (
    <div className="space-y-1">
      {line("Sheet", <a href={`https://docs.google.com/spreadsheets/d/${config.spreadsheetId}/edit`} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-primary">{config.spreadsheetTitle ?? "Spreadsheet"}<ExternalLink className="size-3" /></a>)}
      {line("Tab", config.sheetName ?? "Sheet1")}
      {line("App can read rows", config.allowRead ? "Yes" : "No")}
    </div>
  );
  if (id === "google_mail") return line("Notifications go to", config.notifyEmail);
  return (
    <div className="space-y-1">
      {line("Calendar", config.calendarId === "primary" || !config.calendarId ? "Main calendar" : config.calendarId)}
      {line("App can read events", config.allowRead ? "Yes" : "No")}
    </div>
  );
}

function SetupForm({ meta, initial, projectId, projectName, accountLabel, onCancel, onSaved }: {
  meta: ConnectorMeta; initial: IntegrationConfig; projectId: string; projectName: string; accountLabel: string | null; onCancel?: (() => void) | undefined; onSaved: () => void;
}) {
  const save = useServerFn(saveIntegration);
  const [cfg, setCfg] = useState<IntegrationConfig>({ calendarId: "primary", ...initial });
  const [saving, setSaving] = useState(false);
  const set = <K extends keyof IntegrationConfig>(k: K, v: IntegrationConfig[K]) => setCfg((p) => ({ ...p, [k]: v }));

  useEffect(() => {
    if (meta.id === "google_mail" && !cfg.notifyEmail) {
      supabase.auth.getUser().then(({ data }) => { if (data.user?.email) set("notifyEmail", data.user.email); });
    }
  }, [meta.id]); // eslint-disable-line react-hooks/exhaustive-deps

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      await save({ data: { projectId, connectorId: meta.id, config: cfg } });
      toast.success(`${meta.name} is ready for ${projectName}`, { description: "Ask Builder88 to use it, e.g. “notify me when someone signs up”." });
      onSaved();
    } catch (err) {
      toast.error((err as Error).message);
    }
    setSaving(false);
  }

  return (
    <form onSubmit={submit} className="mt-4 space-y-3">
      {accountLabel && <p className="text-xs text-muted-foreground">Connected as {accountLabel}</p>}
      {meta.id === "slack" && <SlackChannelPicker value={cfg.channelId} onChange={(id, name) => setCfg((p) => ({ ...p, channelId: id, channelName: name }))} />}
      {meta.id === "google_sheets" && <SheetPicker cfg={cfg} set={set} projectName={projectName} />}
      {meta.id === "google_mail" && (
        <div className="space-y-1.5">
          <Label htmlFor="notify-email">Send notifications to</Label>
          <Input id="notify-email" type="email" required value={cfg.notifyEmail ?? ""} onChange={(e) => set("notifyEmail", e.target.value)} placeholder="you@company.com" className="h-9" />
          <p className="text-xs text-muted-foreground">Emails are sent from your connected Gmail.</p>
        </div>
      )}
      {meta.id === "google_calendar" && (
        <>
          <div className="space-y-1.5">
            <Label htmlFor="cal-id">Calendar</Label>
            <Input id="cal-id" value={cfg.calendarId ?? "primary"} onChange={(e) => set("calendarId", e.target.value)} placeholder="primary" className="h-9" />
            <p className="text-xs text-muted-foreground">Use “primary” for your main calendar, or paste a calendar ID from Google Calendar settings.</p>
          </div>
          <ReadToggle on={!!cfg.allowRead} onChange={(v) => set("allowRead", v)} label="Let the app show upcoming events" />
        </>
      )}
      <div className="flex gap-2 pt-1">
        <Button type="submit" variant="hero" size="sm" disabled={saving}>{saving ? <Loader2 className="animate-spin" /> : <CircleCheck />}Save</Button>
        {onCancel && <Button type="button" variant="ghost" size="sm" onClick={onCancel}>Cancel</Button>}
      </div>
    </form>
  );
}

function ReadToggle({ on, onChange, label }: { on: boolean; onChange: (v: boolean) => void; label: string }) {
  return (
    <label className="flex items-center justify-between gap-3 rounded-lg border border-border px-3 py-2 text-sm">
      <span>{label}<span className="block text-xs text-muted-foreground">Visitors of a public app could see this data.</span></span>
      <Switch checked={on} onCheckedChange={onChange} />
    </label>
  );
}

function SlackChannelPicker({ value, onChange }: { value?: string | undefined; onChange: (id: string, name: string) => void }) {
  const list = useServerFn(listMySlackChannels);
  const { data, isLoading, error, refetch } = useQuery({ queryKey: ["slack-channels"], queryFn: () => list(), staleTime: 60_000, retry: false });
  if (isLoading) return <p className="flex items-center gap-2 text-xs text-muted-foreground"><Loader2 className="size-3.5 animate-spin" />Loading your Slack channels…</p>;
  if (error) return <p className="text-xs text-destructive">{(error as Error).message} <button type="button" onClick={() => refetch()} className="underline">Try again</button></p>;
  return (
    <div className="space-y-1.5">
      <Label htmlFor="slack-channel">Post to channel</Label>
      <select id="slack-channel" required value={value ?? ""} onChange={(e) => onChange(e.target.value, data?.find((c) => c.id === e.target.value)?.name ?? "")} className="h-9 w-full rounded-md border border-input bg-background px-3 text-sm">
        <option value="" disabled>Choose a channel</option>
        {data?.map((c) => <option key={c.id} value={c.id}>#{c.name}</option>)}
      </select>
      {data?.length === 0 && <p className="text-xs text-muted-foreground">No public channels found in this workspace.</p>}
    </div>
  );
}

function SheetPicker({ cfg, set, projectName }: { cfg: IntegrationConfig; set: <K extends keyof IntegrationConfig>(k: K, v: IntegrationConfig[K]) => void; projectName: string }) {
  const create = useServerFn(createSpreadsheet);
  const [creating, setCreating] = useState(false);
  async function makeNew() {
    setCreating(true);
    try {
      const s = await create({ data: { title: `${projectName} — Builder88 data` } });
      set("spreadsheetId", s.spreadsheetId);
      set("sheetName", s.firstSheet);
      toast.success(`Created “${s.title}” in your Google Drive`);
    } catch (e) {
      toast.error((e as Error).message);
    }
    setCreating(false);
  }
  return (
    <>
      <div className="space-y-1.5">
        <Label htmlFor="sheet-url">Spreadsheet link</Label>
        <div className="flex gap-2">
          <Input id="sheet-url" required value={cfg.spreadsheetId ?? ""} onChange={(e) => set("spreadsheetId", e.target.value)} placeholder="https://docs.google.com/spreadsheets/d/…" className="h-9 flex-1" />
          <Button type="button" size="sm" variant="glass" disabled={creating} onClick={makeNew}>{creating ? <Loader2 className="animate-spin" /> : <Plus />}New</Button>
        </div>
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="sheet-tab">Tab name <span className="text-muted-foreground">(optional)</span></Label>
        <Input id="sheet-tab" value={cfg.sheetName ?? ""} onChange={(e) => set("sheetName", e.target.value)} placeholder="First tab" className="h-9" />
      </div>
      <ReadToggle on={!!cfg.allowRead} onChange={(v) => set("allowRead", v)} label="Let the app read rows back" />
    </>
  );
}

export function ActivityPanel({ projectId }: { projectId: string }) {
  const { data = [], isLoading } = useQuery({
    queryKey: ["integration-events", projectId],
    queryFn: async () => (await supabase.from("integration_events").select("*").eq("project_id", projectId).order("created_at", { ascending: false }).limit(100)).data ?? [],
    refetchInterval: 30_000,
  });
  const SOURCE: Record<string, string> = { live: "Live app", preview: "Preview", automation: "Automation", test: "Dashboard" };
  return (
    <section className="rounded-2xl border border-border bg-surface/60 p-6 shadow-card">
      <h2 className="text-lg font-semibold">Activity</h2>
      <p className="mt-1 text-sm text-muted-foreground">Every message, row, email and event your app sent through its integrations.</p>
      {isLoading ? <div className="mt-5 h-24 animate-pulse rounded-xl bg-surface-2/50" /> : data.length === 0 ? (
        <p className="mt-5 text-sm text-muted-foreground">Nothing yet. Activity appears here as soon as your app or an automation uses an integration.</p>
      ) : (
        <ul className="mt-5 divide-y divide-border">
          {data.map((e) => (
            <li key={e.id} className="flex items-start gap-3 py-3 text-sm">
              <span className="mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-lg bg-surface-2"><ConnectorIcon id={e.provider} className="size-4 text-primary" /></span>
              <div className="min-w-0 flex-1">
                <p className={e.status === "error" ? "text-destructive" : ""}>{e.detail ?? e.action}</p>
                <p className="text-xs text-muted-foreground">{SOURCE[e.source] ?? e.source} · {new Date(e.created_at).toLocaleString()}</p>
              </div>
              {e.status === "error" ? <TriangleAlert className="size-4 shrink-0 text-destructive" /> : <CircleCheck className="size-4 shrink-0 text-primary" />}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
