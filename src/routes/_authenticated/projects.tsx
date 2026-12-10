import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
import { Plus, Lock, Sparkle, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { AppTopBar } from "@/components/b88/app-shell";
import { Button } from "@/components/ui/button";
import { localDb as supabase, deleteLocalProject } from "@/lib/local-db";
import { nameFromPrompt } from "@/lib/html";
import { StartModeSelector } from "@/components/b88/start-mode";
import { firstPrompt, type StartMode } from "@/lib/commands";

export const Route = createFileRoute("/_authenticated/projects")({
  validateSearch: (s: Record<string, unknown>): { prompt?: string } => (typeof s["prompt"] === "string" ? { prompt: s["prompt"] } : {}),
  head: () => ({
    meta: [
      { title: "My apps — Builder88" },
      { name: "description", content: "All the apps you've built with Builder88." },
      { property: "og:title", content: "My apps — Builder88" },
      { property: "og:description", content: "All the apps you've built with Builder88." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: Projects,
});


function Projects() {
  const { prompt } = Route.useSearch();
  const navigate = useNavigate();
  const [idea, setIdea] = useState("");
  const [mode, setMode] = useState<StartMode>("build");
  const started = useRef(false);
  const { data: projects, isLoading, refetch } = useQuery({
    queryKey: ["projects"],
    queryFn: async () => (await supabase.from("projects").select("id,name,description,html,published,visibility,slug,owner_id,updated_at").order("updated_at", { ascending: false })).data ?? [],
  });

  async function create(p?: string) {
    const { data, error } = await supabase.from("projects").insert({ name: p ? nameFromPrompt(p) : "Untitled app", description: p ?? null }).select("id").single();
    if (error || !data) { toast.error("Could not create the app"); return; }
    navigate({ to: "/build/$id", params: { id: data.id }, search: p ? { prompt: p } : {} });
    return undefined;
  }

  useEffect(() => {
    if (prompt && !started.current) { started.current = true; create(prompt); }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [prompt]);

  return (
    <div className="min-h-screen">
      <AppTopBar />
      <main className="mx-auto max-w-7xl px-5 py-10">
        <div className="rounded-3xl border border-border bg-ocean p-6 md:p-10">
          <h1 className="text-3xl font-bold md:text-4xl">What will you build today?</h1>
          <div className="mt-5"><StartModeSelector mode={mode} onChange={setMode} /></div>
          <form onSubmit={(e) => { e.preventDefault(); const p = firstPrompt(idea, mode); if (p) create(p); }} className="mt-3 flex flex-col gap-3 sm:flex-row">
            <input value={idea} onChange={(e) => setIdea(e.target.value)} aria-label="Describe your app" placeholder="e.g. A booking app for my barber shop" className="h-12 min-w-0 flex-1 rounded-full border border-border bg-background/70 px-5 outline-none focus:border-primary" />
            <Button variant="hero" size="xl" type="submit" disabled={!idea.trim()}><Sparkle /> {mode === "plan" ? "Create plan" : mode === "goal" ? "Start goal" : "Build it"}</Button>
          </form>
        </div>

        <div className="mt-10 flex items-center justify-between">
          <div><h2 className="text-xl font-semibold">Your apps</h2><p className="text-xs text-muted-foreground">Saved only in this browser — download an app to keep a copy.</p></div>
          <Button variant="glass" onClick={() => create()}><Plus /> Blank app</Button>
        </div>
        {isLoading ? (
          <div className="mt-6 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">{[0, 1, 2].map((i) => <div key={i} className="h-64 animate-pulse rounded-2xl bg-surface" />)}</div>
        ) : projects?.length ? (
          <div className="mt-6 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {projects.map((p) => (
              <div key={p.id} className="group overflow-hidden rounded-2xl border border-border bg-surface shadow-card transition hover:border-primary/40">
                <Link to="/build/$id" params={{ id: p.id }} className="block h-44 overflow-hidden bg-background">
                  {p.html ? (
                    <iframe title={p.name} srcDoc={p.html} sandbox="" tabIndex={-1} className="pointer-events-none h-[200%] w-[200%] origin-top-left scale-50 border-0" />
                  ) : (
                    <div className="flex h-full items-center justify-center bg-ocean text-sm text-muted-foreground">Not built yet</div>
                  )}
                </Link>
                <div className="flex items-start justify-between gap-3 p-4">
                  <div className="min-w-0">
                    <Link to="/build/$id" params={{ id: p.id }} className="block truncate font-semibold hover:text-primary">{p.name}</Link>
                    <p className="mt-1 flex items-center gap-1.5 text-xs text-muted-foreground">
                      <Lock className="size-3" /> Saved in this browser · {new Date(p.updated_at).toLocaleDateString()}
                    </p>
                  </div>
                  <button aria-label={`Delete ${p.name}`} onClick={async () => { if (!window.confirm(`Delete “${p.name}” from this browser?`)) return; await deleteLocalProject(p.id); void refetch(); }} className="rounded-full p-2 text-muted-foreground hover:bg-surface-2 hover:text-destructive"><Trash2 className="size-4" /></button>
                </div>
              </div>
            ))}
          </div>
        ) : (
          <div className="mt-6 rounded-2xl border border-dashed border-border p-12 text-center text-muted-foreground">No apps yet. Describe one above to get started.</div>
        )}
      </main>
    </div>
  );
}
