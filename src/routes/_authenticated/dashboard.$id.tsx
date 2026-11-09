import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useState } from "react";
import { toast } from "sonner";
import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { BarChart3, Users, Shield, Globe, Plug, Workflow, LayoutTemplate, Hammer, Trash2, Play, Wand2 } from "lucide-react";
import { AppTopBar } from "@/components/b88/app-shell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { supabase } from "@/integrations/supabase/client";
import { getInsights } from "@/lib/insights.functions";
import { slugify } from "@/lib/html";

export const Route = createFileRoute("/_authenticated/dashboard/$id")({
  head: () => ({
    meta: [
      { title: "App dashboard — Build88" },
      { name: "description", content: "Analytics, team, access, domain, integrations and automations for your app." },
      { property: "og:title", content: "App dashboard — Build88" },
      { property: "og:description", content: "Manage your Build88 app." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: Dashboard,
});

const TABS = [
  { k: "analytics", l: "Analytics", i: BarChart3 },
  { k: "team", l: "Team", i: Users },
  { k: "access", l: "Access", i: Shield },
  { k: "domain", l: "Domain", i: Globe },
  { k: "integrations", l: "Integrations", i: Plug },
  { k: "automations", l: "Automations", i: Workflow },
  { k: "template", l: "Template", i: LayoutTemplate },
] as const;
type Tab = (typeof TABS)[number]["k"];

function Dashboard() {
  const { id } = Route.useParams();
  const [tab, setTab] = useState<Tab>("analytics");
  const { data: project, refetch } = useQuery({
    queryKey: ["project", id],
    queryFn: async () => (await supabase.from("projects").select("*").eq("id", id).single()).data,
  });
  const { data: role } = useQuery({ queryKey: ["role", id], queryFn: async () => (await supabase.rpc("project_role", { _pid: id })).data });
  if (!project) return <div className="min-h-screen"><AppTopBar /></div>;
  const live = project.published && project.visibility === "public";
  return (
    <div className="min-h-screen">
      <AppTopBar />
      <main className="mx-auto max-w-7xl px-5 py-8">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <p className="text-xs text-muted-foreground"><Link to="/projects" className="hover:text-foreground">My apps</Link> / Dashboard</p>
            <h1 className="mt-1 text-3xl font-bold">{project.name}</h1>
            <p className="mt-1 text-sm text-muted-foreground">{live ? <span className="text-success">● Live</span> : "Draft"}{live && project.slug && <> · <a href={`/a/${project.slug}`} target="_blank" rel="noreferrer" className="text-primary">/a/{project.slug}</a></>}</p>
          </div>
          <Button variant="hero" asChild><Link to="/build/$id" params={{ id }}><Hammer /> Open builder</Link></Button>
        </div>
        <div className="mt-8 flex flex-col gap-6 md:flex-row">
          <nav className="flex gap-1 overflow-x-auto md:w-52 md:shrink-0 md:flex-col">
            {TABS.map((t) => (
              <button key={t.k} onClick={() => setTab(t.k)} className={`flex shrink-0 items-center gap-2.5 rounded-xl px-3 py-2.5 text-sm transition ${tab === t.k ? "bg-surface text-foreground" : "text-muted-foreground hover:text-foreground"}`}>
                <t.i className="size-4" />{t.l}
              </button>
            ))}
          </nav>
          <div className="min-w-0 flex-1">
            {tab === "analytics" && <Analytics id={id} />}
            {tab === "team" && <Team id={id} isOwner={role === "owner"} />}
            {tab === "access" && <Access project={project} onChange={refetch} />}
            {tab === "domain" && <Domain project={project} onChange={refetch} />}
            {tab === "integrations" && <Integrations id={id} />}
            {tab === "automations" && <Automations id={id} />}
            {tab === "template" && <PublishTemplate project={project} />}
          </div>
        </div>
      </main>
    </div>
  );
}

function Card({ title, desc, children }: { title: string; desc?: string; children: React.ReactNode }) {
  return (
    <section className="rounded-2xl border border-border bg-surface/60 p-6 shadow-card">
      <h2 className="text-lg font-semibold">{title}</h2>
      {desc && <p className="mt-1 text-sm text-muted-foreground">{desc}</p>}
      <div className="mt-5">{children}</div>
    </section>
  );
}

function Analytics({ id }: { id: string }) {
  const insights = useServerFn(getInsights);
  const [ai, setAi] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const { data: views = [] } = useQuery({
    queryKey: ["views", id],
    queryFn: async () => (await supabase.from("page_views").select("created_at,visitor_id,referrer").eq("project_id", id).gte("created_at", new Date(Date.now() - 30 * 864e5).toISOString()).limit(1000)).data ?? [],
  });
  const days = Array.from({ length: 30 }, (_, i) => {
    const d = new Date(Date.now() - (29 - i) * 864e5).toISOString().slice(0, 10);
    return { day: d.slice(5), views: views.filter((v) => v.created_at.startsWith(d)).length };
  });
  const unique = new Set(views.map((v) => v.visitor_id)).size;
  const today = days[29]?.views ?? 0;
  return (
    <div className="space-y-6">
      <div className="grid gap-4 sm:grid-cols-3">
        {[["Views (30d)", views.length], ["Unique visitors", unique], ["Today", today]].map(([l, v]) => (
          <div key={l} className="rounded-2xl border border-border bg-surface/60 p-5">
            <p className="text-sm text-muted-foreground">{l}</p>
            <p className="mt-2 font-display text-4xl font-bold">{v}</p>
          </div>
        ))}
      </div>
      <Card title="Traffic" desc="Daily views over the last 30 days">
        <div className="h-64">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={days}>
              <defs><linearGradient id="vg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="var(--primary)" stopOpacity={0.5} /><stop offset="1" stopColor="var(--primary)" stopOpacity={0} /></linearGradient></defs>
              <CartesianGrid stroke="var(--border)" vertical={false} />
              <XAxis dataKey="day" tick={{ fill: "var(--muted-foreground)", fontSize: 11 }} tickLine={false} axisLine={false} interval={4} />
              <YAxis allowDecimals={false} tick={{ fill: "var(--muted-foreground)", fontSize: 11 }} tickLine={false} axisLine={false} width={28} />
              <Tooltip contentStyle={{ background: "var(--popover)", border: "1px solid var(--border)", borderRadius: 12 }} />
              <Area type="monotone" dataKey="views" stroke="var(--primary)" strokeWidth={2} fill="url(#vg)" />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      </Card>
      <Card title="AI insights" desc="Suggestions based on how people use your app">
        {ai ? <div className="whitespace-pre-wrap text-sm leading-relaxed">{ai}</div> : <p className="text-sm text-muted-foreground">Get tailored ideas to grow and improve your app.</p>}
        <Button variant="glass" className="mt-4" disabled={loading} onClick={async () => {
          setLoading(true);
          try { setAi((await insights({ data: { projectId: id } })).text); } catch { toast.error("Couldn't get insights right now"); }
          setLoading(false);
        }}><Wand2 /> {loading ? "Analyzing…" : ai ? "Refresh insights" : "Get insights"}</Button>
      </Card>
    </div>
  );
}

function Team({ id, isOwner }: { id: string; isOwner: boolean }) {
  const [email, setEmail] = useState("");
  const [role, setRole] = useState("editor");
  const { data = [], refetch } = useQuery({ queryKey: ["members", id], queryFn: async () => (await supabase.from("project_members").select("*").eq("project_id", id).order("created_at")).data ?? [] });
  async function invite(e: React.FormEvent) {
    e.preventDefault();
    const { error } = await supabase.from("project_members").insert({ project_id: id, email: email.trim().toLowerCase(), role });
    if (error) { toast.error(error.code === "23505" ? "Already invited" : "Couldn't invite"); return; }
    setEmail(""); refetch(); toast.success("Teammate added. They'll see this app when they sign in with that email.");
  }
  return (
    <Card title="Team" desc="Editors can build and change the app. Viewers can look but not edit.">
      {isOwner && (
        <form onSubmit={invite} className="flex flex-col gap-2 sm:flex-row">
          <Input type="email" required placeholder="teammate@company.com" value={email} onChange={(e) => setEmail(e.target.value)} className="h-10 flex-1" />
          <select value={role} onChange={(e) => setRole(e.target.value)} className="h-10 rounded-md border border-input bg-background px-3 text-sm">
            <option value="editor">Editor</option><option value="viewer">Viewer</option>
          </select>
          <Button variant="hero" type="submit">Invite</Button>
        </form>
      )}
      <ul className="mt-5 divide-y divide-border">
        {data.length === 0 && <li className="py-3 text-sm text-muted-foreground">Just you so far.</li>}
        {data.map((m) => (
          <li key={m.id} className="flex items-center justify-between py-3 text-sm">
            <span>{m.email}</span>
            <span className="flex items-center gap-3 text-muted-foreground capitalize">{m.role}
              {isOwner && <button aria-label="Remove" onClick={async () => { await supabase.from("project_members").delete().eq("id", m.id); refetch(); }}><Trash2 className="size-4 hover:text-destructive" /></button>}
            </span>
          </li>
        ))}
      </ul>
    </Card>
  );
}

type P = { id: string; name: string; slug: string | null; published: boolean; visibility: string; custom_domain: string | null; html: string | null; description: string | null };

function Access({ project, onChange }: { project: P; onChange: () => void }) {
  const live = project.published && project.visibility === "public";
  async function set(v: boolean) {
    const slug = project.slug ?? slugify(project.name);
    const { error } = await supabase.from("projects").update({ visibility: v ? "public" : "private", published: v, slug }).eq("id", project.id);
    if (error) toast.error("Couldn't update"); else onChange();
  }
  return (
    <Card title="Access" desc="Choose who can open your app.">
      <label className="flex items-center justify-between rounded-xl border border-border p-4">
        <div><p className="font-medium">{live ? "Public" : "Private"}</p><p className="text-sm text-muted-foreground">{live ? "Anyone with the link can use it." : "Only you and your team can see it, inside the builder."}</p></div>
        <Switch checked={live} onCheckedChange={set} disabled={!project.html} />
      </label>
      {!project.html && <p className="mt-3 text-sm text-muted-foreground">Build your app first to make it public.</p>}
    </Card>
  );
}

function Domain({ project, onChange }: { project: P; onChange: () => void }) {
  const [d, setD] = useState(project.custom_domain ?? "");
  return (
    <Card title="Custom domain" desc="Point your own domain at your app.">
      <form className="flex flex-col gap-2 sm:flex-row" onSubmit={async (e) => {
        e.preventDefault();
        const v = d.trim().toLowerCase().replace(/^https?:\/\//, "").replace(/\/.*$/, "");
        await supabase.from("projects").update({ custom_domain: v || null }).eq("id", project.id);
        onChange(); toast.success("Domain saved");
      }}>
        <Input placeholder="app.yourdomain.com" value={d} onChange={(e) => setD(e.target.value)} className="h-10 flex-1" />
        <Button variant="hero" type="submit">Save</Button>
      </form>
      {project.custom_domain && (
        <div className="mt-5 rounded-xl border border-border bg-background p-4 text-sm">
          <p className="font-medium">Add this record at your domain provider</p>
          <div className="mt-3 grid grid-cols-3 gap-2 font-mono text-xs text-muted-foreground">
            <span>Type</span><span>Name</span><span>Value</span>
            <span className="text-foreground">CNAME</span><span className="text-foreground">{project.custom_domain.split(".")[0]}</span><span className="truncate text-foreground">apps.build88.app</span>
          </div>
          <p className="mt-3 text-xs text-muted-foreground">Status: <span className="text-chart-4">Waiting for DNS</span> — changes can take a few hours.</p>
        </div>
      )}
    </Card>
  );
}

const PROVIDERS = [
  { k: "google", n: "Google Workspace", d: "Sheets, Calendar, Gmail and Drive" },
  { k: "slack", n: "Slack", d: "Send messages and alerts to channels" },
  { k: "notion", n: "Notion", d: "Sync pages and databases" },
  { k: "stripe", n: "Stripe", d: "Accept payments and subscriptions" },
  { k: "hubspot", n: "HubSpot", d: "Sync contacts and deals" },
  { k: "airtable", n: "Airtable", d: "Read and write bases" },
];

function Integrations({ id }: { id: string }) {
  const { data = [], refetch } = useQuery({ queryKey: ["integrations", id], queryFn: async () => (await supabase.from("integrations").select("*").eq("project_id", id)).data ?? [] });
  const connected = new Set(data.map((d) => d.provider));
  return (
    <Card title="Integrations" desc="Connect the tools you already use — no keys or code.">
      <div className="grid gap-3 sm:grid-cols-2">
        {PROVIDERS.map((p) => {
          const on = connected.has(p.k);
          return (
            <div key={p.k} className="flex items-center justify-between gap-3 rounded-xl border border-border p-4">
              <div className="flex items-center gap-3">
                <span className="flex size-10 items-center justify-center rounded-lg bg-surface-2 font-display font-bold text-primary">{p.n[0]}</span>
                <div><p className="font-medium">{p.n}</p><p className="text-xs text-muted-foreground">{p.d}</p></div>
              </div>
              <Button size="sm" variant={on ? "glass" : "hero"} onClick={async () => {
                if (on) await supabase.from("integrations").delete().eq("project_id", id).eq("provider", p.k);
                else { await supabase.from("integrations").insert({ project_id: id, provider: p.k }); toast.success(`${p.n} connected`); }
                refetch();
              }}>{on ? "Connected" : "Connect"}</Button>
            </div>
          );
        })}
      </div>
    </Card>
  );
}

function Automations({ id }: { id: string }) {
  const [name, setName] = useState("");
  const [trigger, setTrigger] = useState("schedule");
  const [config, setConfig] = useState("Every day at 9:00");
  const [action, setAction] = useState("");
  const { data = [], refetch } = useQuery({ queryKey: ["automations", id], queryFn: async () => (await supabase.from("automations").select("*").eq("project_id", id).order("created_at")).data ?? [] });
  return (
    <div className="space-y-6">
      <Card title="New automation" desc="Run tasks on a schedule or when your data changes.">
        <form className="grid gap-3 sm:grid-cols-2" onSubmit={async (e) => {
          e.preventDefault();
          const { error } = await supabase.from("automations").insert({ project_id: id, name, trigger_type: trigger, trigger_config: config, action });
          if (error) { toast.error("Couldn't save"); return; }
          setName(""); setAction(""); refetch(); toast.success("Automation created");
        }}>
          <Input required placeholder="Name, e.g. Daily summary" value={name} onChange={(e) => setName(e.target.value)} className="h-10 sm:col-span-2" />
          <select value={trigger} onChange={(e) => { setTrigger(e.target.value); setConfig(e.target.value === "schedule" ? "Every day at 9:00" : "When a new record is added"); }} className="h-10 rounded-md border border-input bg-background px-3 text-sm">
            <option value="schedule">On a schedule</option><option value="data">When data changes</option>
          </select>
          <Input value={config} onChange={(e) => setConfig(e.target.value)} className="h-10" />
          <Input required placeholder="Then… e.g. Send a Slack message with new signups" value={action} onChange={(e) => setAction(e.target.value)} className="h-10 sm:col-span-2" />
          <Button variant="hero" type="submit" className="sm:col-span-2">Create automation</Button>
        </form>
      </Card>
      <Card title="Your automations">
        {data.length === 0 ? <p className="text-sm text-muted-foreground">None yet.</p> : (
          <ul className="space-y-3">
            {data.map((a) => (
              <li key={a.id} className="flex flex-col gap-3 rounded-xl border border-border p-4 sm:flex-row sm:items-center">
                <div className="min-w-0 flex-1">
                  <p className="font-medium">{a.name}</p>
                  <p className="text-sm text-muted-foreground">{a.trigger_config} → {a.action}</p>
                  <p className="mt-1 text-xs text-muted-foreground">Ran {a.run_count} times{a.last_run_at && ` · last ${new Date(a.last_run_at).toLocaleString()}`}</p>
                </div>
                <div className="flex items-center gap-2">
                  <Button size="sm" variant="glass" onClick={async () => { await supabase.from("automations").update({ run_count: a.run_count + 1, last_run_at: new Date().toISOString() }).eq("id", a.id); refetch(); toast.success("Test run complete"); }}><Play /> Test</Button>
                  <Switch checked={a.enabled} onCheckedChange={async (v) => { await supabase.from("automations").update({ enabled: v }).eq("id", a.id); refetch(); }} />
                  <button aria-label="Delete" onClick={async () => { await supabase.from("automations").delete().eq("id", a.id); refetch(); }}><Trash2 className="size-4 text-muted-foreground hover:text-destructive" /></button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </div>
  );
}

function PublishTemplate({ project }: { project: P }) {
  const [desc, setDesc] = useState(project.description ?? "");
  const [cat, setCat] = useState("Productivity");
  const [price, setPrice] = useState("Free");
  return (
    <Card title="Share as a template" desc="Let the community start from your app. Set a price label if you'd like to sell it.">
      {!project.html ? <p className="text-sm text-muted-foreground">Build your app first.</p> : (
        <form className="grid gap-3 sm:grid-cols-2" onSubmit={async (e) => {
          e.preventDefault();
          const { data: u } = await supabase.auth.getUser();
          const { data: prof } = await supabase.from("profiles").select("display_name").eq("id", u.user!.id).maybeSingle();
          const { error } = await supabase.from("templates").insert({ author_id: u.user!.id, author_name: prof?.display_name ?? "A maker", name: project.name, description: desc, category: cat, html: project.html!, price_label: price || "Free" });
          if (error) toast.error("Couldn't publish template"); else toast.success("Template published to the gallery");
        }}>
          <Input required placeholder="Short description" value={desc} onChange={(e) => setDesc(e.target.value)} className="h-10 sm:col-span-2" />
          <select value={cat} onChange={(e) => setCat(e.target.value)} className="h-10 rounded-md border border-input bg-background px-3 text-sm">
            {["Productivity", "Finance", "Lifestyle", "Business", "Education", "Fun"].map((c) => <option key={c}>{c}</option>)}
          </select>
          <Input placeholder="Price label, e.g. Free or $9" value={price} onChange={(e) => setPrice(e.target.value)} className="h-10" />
          <Button variant="hero" type="submit" className="sm:col-span-2">Publish template</Button>
        </form>
      )}
    </Card>
  );
}
