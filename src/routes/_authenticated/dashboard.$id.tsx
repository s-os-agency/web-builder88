import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useState } from "react";
import { toast } from "sonner";
import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { Activity, BarChart3, Database, FolderOpen, Users, Shield, Globe, Plug, Workflow, LayoutTemplate, Hammer, Trash2, Wand2 } from "lucide-react";
import { AppTopBar } from "@/components/b88/app-shell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Switch } from "@/components/ui/switch";
import { supabase } from "@/integrations/supabase/client";
import { getInsights } from "@/lib/insights.functions";
import { slugify } from "@/lib/html";
import { ActivityPanel, IntegrationsPanel } from "@/components/b88/integrations-panel";
import { AutomationsPanel } from "@/components/b88/automations-panel";
import { DataPanel, FilesPanel } from "@/components/b88/data-panel";

const TAB_KEYS = ["analytics", "team", "access", "domain", "integrations", "automations", "data", "files", "activity", "template"] as const;
type Tab = (typeof TAB_KEYS)[number];

export const Route = createFileRoute("/_authenticated/dashboard/$id")({
  validateSearch: (s: Record<string, unknown>): { tab?: Tab } => (TAB_KEYS.includes(s["tab"] as Tab) ? { tab: s["tab"] as Tab } : {}),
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

const TABS: { k: Tab; l: string; i: typeof BarChart3 }[] = [
  { k: "analytics", l: "Analytics", i: BarChart3 },
  { k: "team", l: "Team", i: Users },
  { k: "access", l: "Access", i: Shield },
  { k: "domain", l: "Domain", i: Globe },
  { k: "integrations", l: "Integrations", i: Plug },
  { k: "automations", l: "Automations", i: Workflow },
  { k: "data", l: "Data", i: Database },
  { k: "files", l: "Files", i: FolderOpen },
  { k: "activity", l: "Activity", i: Activity },
  { k: "template", l: "Template", i: LayoutTemplate },
];

function Dashboard() {
  const { id } = Route.useParams();
  const { tab = "analytics" } = Route.useSearch();
  const navigate = useNavigate({ from: Route.fullPath });
  const setTab = (t: Tab) => navigate({ search: { tab: t }, replace: true });
  const { data: project, refetch } = useQuery({
    queryKey: ["project", id],
    queryFn: async () => (await supabase.from("projects").select("*").eq("id", id).single()).data,
  });
  const { data: role } = useQuery({ queryKey: ["role", id], queryFn: async () => (await supabase.rpc("project_role", { _pid: id })).data });
  if (!project) return <div className="min-h-screen"><AppTopBar /></div>;
  const canEdit = role === "owner" || role === "editor";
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
            {tab === "access" && <Access project={project} onChange={refetch} isOwner={role === "owner"} />}
            {tab === "domain" && <Domain project={project} onChange={refetch} />}
            {tab === "integrations" && <IntegrationsPanel projectId={id} projectName={project.name} canEdit={canEdit} />}
            {tab === "automations" && <AutomationsPanel projectId={id} canEdit={canEdit} />}
            {tab === "data" && <DataPanel projectId={id} canEdit={canEdit} />}
            {tab === "files" && <FilesPanel projectId={id} canEdit={canEdit} />}
            {tab === "activity" && <ActivityPanel projectId={id} />}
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

function Access({ project, onChange, isOwner }: { project: P; onChange: () => void; isOwner: boolean }) {
  const live = project.published && project.visibility === "public";
  const navigate = useNavigate();
  const [confirm, setConfirm] = useState(false);
  const [deleting, setDeleting] = useState(false);
  async function remove() {
    setDeleting(true);
    // Remove stored files first: they are only reachable while the app exists.
    const bucket = supabase.storage.from("build88-files");
    for (const folder of ["assets", "uploads"]) {
      const { data } = await bucket.list(`${project.id}/${folder}`, { limit: 1000 });
      const paths = (data ?? []).filter((f) => f.id).map((f) => `${project.id}/${folder}/${f.name}`);
      if (paths.length) await bucket.remove(paths);
    }
    const { error } = await supabase.from("projects").delete().eq("id", project.id);
    setDeleting(false);
    if (error) { toast.error("Couldn't delete the app"); return; }
    toast.success(`“${project.name}” was deleted`);
    navigate({ to: "/projects" });
  }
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
      {isOwner && (
        <div className="mt-8 rounded-xl border border-destructive/40 p-4">
          <p className="font-medium">Delete this app</p>
          <p className="mt-1 text-sm text-muted-foreground">Removes the app, its versions, chat, data, files, integrations and automations for everyone. This can't be undone.</p>
          <Button variant="destructive" size="sm" className="mt-3" onClick={() => setConfirm(true)}><Trash2 />Delete app</Button>
        </div>
      )}
      <AlertDialog open={confirm} onOpenChange={setConfirm}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete “{project.name}”?</AlertDialogTitle>
            <AlertDialogDescription>The app, its public link and everything stored with it will be permanently removed.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={deleting}>Cancel</AlertDialogCancel>
            <AlertDialogAction disabled={deleting} onClick={(e) => { e.preventDefault(); void remove(); }}>{deleting ? "Deleting…" : "Delete app"}</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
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
