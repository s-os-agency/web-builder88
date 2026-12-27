import { Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useState } from "react";
import { toast } from "sonner";
import { BookOpen, CircleCheck, Plus, TriangleAlert } from "lucide-react";
import { neonClient } from "@/integrations/supabase/client";
import { Switch } from "@/components/ui/switch";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { PluginIcon } from "@/components/b88/plugin-icon";
import { PLUGINS, PLUGIN_CATEGORIES, type Plugin } from "@/lib/plugins";
import { BUILTIN_PREFIX, BUILTIN_SKILLS } from "@/lib/skills";
import { getProjectIntegrations } from "@/lib/integrations.functions";

export type ExtTab = "plugins" | "skills";

type ProjectLite = { id: string; plugins: string[]; skills: string[] };

export function useSkillLibrary(userId: string | null) {
  return useQuery({
    queryKey: ["skill-library", userId],
    enabled: !!userId,
    queryFn: async () => {
      if (!userId) throw new Error("Sign in to view your skills.");
      const { data: auth, error: authError } = await neonClient.auth.getUser();
      if (authError || auth.user?.id !== userId) throw new Error("Your account changed. Refresh to continue.");
      const { data, error } = await neonClient.from("skills").select("id, name, title, description, owner_id, author_name, visibility, uses").order("uses", { ascending: false }).limit(200);
      if (error) throw error;
      return { mine: (data ?? []).filter((s) => s.owner_id === userId), community: (data ?? []).filter((s) => s.owner_id !== userId && s.visibility === "public") };
    },
  });
}

export function ExtensionsPanel({ project, userId, tab, onTab, onChange, onAddPlugin }: {
  project: ProjectLite;
  userId: string | null;
  tab: ExtTab;
  onTab: (t: ExtTab) => void;
  onChange: () => void;
  onAddPlugin: (p: Plugin) => void;
}) {
  const [busy, setBusy] = useState<string | null>(null);
  const getIntegrations = useServerFn(getProjectIntegrations);
  const { data: integrations } = useQuery({ queryKey: ["project-integrations", project.id], queryFn: () => getIntegrations({ data: { projectId: project.id } }) });
  const { data: lib } = useSkillLibrary(userId);

  async function togglePlugin(p: Plugin, on: boolean) {
    setBusy(p.key);
    const plugins = on ? [...new Set([...project.plugins, p.key])] : project.plugins.filter((k) => k !== p.key);
    const { error } = await neonClient.from("projects").update({ plugins }).eq("id", project.id);
    setBusy(null);
    if (error) { toast.error("Couldn't update plugins"); return; }
    onChange();
    if (on) toast.success(`${p.name} is on`, { description: "Builder88 will use it in the next build.", action: { label: "Add to app now", onClick: () => onAddPlugin(p) } });
  }

  async function toggleSkill(ref: string, on: boolean, title: string) {
    setBusy(ref);
    const skills = on ? [...new Set([...project.skills, ref])] : project.skills.filter((k) => k !== ref);
    const { error } = await neonClient.from("projects").update({ skills }).eq("id", project.id);
    setBusy(null);
    if (error) { toast.error("Couldn't update skills"); return; }
    onChange();
    if (on) toast.success(`“${title}” skill is on for this app`);
  }

  return (
    <Tabs value={tab} onValueChange={(v) => onTab(v as ExtTab)} className="px-4 pb-8">
      <TabsList className="w-full">
        <TabsTrigger value="plugins" className="flex-1">Plugins</TabsTrigger>
        <TabsTrigger value="skills" className="flex-1">Skills</TabsTrigger>
      </TabsList>

      <TabsContent value="plugins" className="mt-4 space-y-6">
        <p className="text-sm text-muted-foreground">Plugins give your app new powers. Turn one on, then ask Builder88 to use it — or type <span className="font-mono text-primary">/plugin:name</span>.</p>
        {PLUGIN_CATEGORIES.map((cat) => (
          <section key={cat}>
            <h3 className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">{cat}</h3>
            <ul className="mt-2 space-y-2">
              {PLUGINS.filter((p) => p.category === cat).map((p) => {
                const on = project.plugins.includes(p.key);
                const integ = p.connector ? integrations?.find((i) => i.id === p.connector) : undefined;
                const ready = !p.connector || !!integ?.integration;
                return (
                  <li key={p.key} className={`rounded-xl border p-3 ${on ? "border-primary/40 bg-primary/5" : "border-border"}`}>
                    <div className="flex items-start gap-3">
                      <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-surface-2"><PluginIcon icon={p.icon} className="size-4 text-primary" /></span>
                      <div className="min-w-0 flex-1">
                        <p className="text-sm font-medium">{p.name}</p>
                        <p className="mt-0.5 text-xs text-muted-foreground">{p.description}</p>
                      </div>
                      <Switch checked={on} disabled={busy === p.key} onCheckedChange={(v) => togglePlugin(p, v)} aria-label={`Turn ${p.name} ${on ? "off" : "on"}`} />
                    </div>
                    {p.connector && on && (
                      ready ? (
                        <p className="mt-2 flex items-center gap-1.5 text-xs text-primary"><CircleCheck className="size-3.5" />Connected and ready</p>
                      ) : (
                        <Link to="/dashboard/$id" params={{ id: project.id }} search={{ tab: "integrations" }} className="mt-2 flex items-center gap-1.5 text-xs text-warning">
                          <TriangleAlert className="size-3.5" />Finish setup in the dashboard → Integrations
                        </Link>
                      )
                    )}
                    {p.key === "cloud_db" && on && <p className="mt-2 text-xs text-muted-foreground">Anyone using the app can read and change these records — don't store secrets.</p>}
                  </li>
                );
              })}
            </ul>
          </section>
        ))}
      </TabsContent>

      <TabsContent value="skills" className="mt-4 space-y-6">
        <div className="flex items-start justify-between gap-3">
          <p className="text-sm text-muted-foreground">Skills are instructions Builder88 always follows for this app. Use one just once with <span className="font-mono text-primary">/skill:name</span>.</p>
          <Link to="/skills" className="flex shrink-0 items-center gap-1 rounded-full border border-border px-3 py-1.5 text-xs hover:border-primary"><Plus className="size-3.5" />New</Link>
        </div>
        <SkillGroup title="Built-in" items={BUILTIN_SKILLS.map((s) => ({ ref: `${BUILTIN_PREFIX}${s.key}`, title: s.title, description: s.description, cmd: s.key, ...(s.collection ? { by: s.collection } : {}) }))} active={project.skills} busy={busy} onToggle={toggleSkill} />
        <SkillGroup title="My skills" empty="You haven't written a skill yet." items={(lib?.mine ?? []).map((s) => ({ ref: s.id, title: s.title, description: s.description, cmd: s.name }))} active={project.skills} busy={busy} onToggle={toggleSkill} />
        <SkillGroup title="Community" empty="No community skills yet — share yours from the Skills page." items={(lib?.community ?? []).map((s) => ({ ref: s.id, title: s.title, description: s.description, cmd: s.name, by: s.author_name }))} active={project.skills} busy={busy} onToggle={toggleSkill} />
      </TabsContent>
    </Tabs>
  );
}

function SkillGroup({ title, items, active, busy, onToggle, empty }: {
  title: string;
  items: { ref: string; title: string; description: string; cmd: string; by?: string }[];
  active: string[];
  busy: string | null;
  onToggle: (ref: string, on: boolean, title: string) => void;
  empty?: string;
}) {
  return (
    <section>
      <h3 className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">{title}</h3>
      {items.length === 0 ? (
        <p className="mt-2 text-xs text-muted-foreground">{empty}</p>
      ) : (
        <ul className="mt-2 space-y-2">
          {items.map((s) => {
            const on = active.includes(s.ref);
            return (
              <li key={s.ref} className={`flex items-start gap-3 rounded-xl border p-3 ${on ? "border-primary/40 bg-primary/5" : "border-border"}`}>
                <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-surface-2"><BookOpen className="size-4 text-primary" /></span>
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-medium">{s.title}</p>
                  <p className="mt-0.5 text-xs text-muted-foreground">{s.description}</p>
                  <p className="mt-1 font-mono text-[11px] text-muted-foreground">/skill:{s.cmd}{s.by ? ` · by ${s.by}` : ""}</p>
                </div>
                <Switch checked={on} disabled={busy === s.ref} onCheckedChange={(v) => onToggle(s.ref, v, s.title)} aria-label={`Use ${s.title}`} />
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
