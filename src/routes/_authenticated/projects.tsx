import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
import { Plus, Lock, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { AppTopBar } from "@/components/b88/app-shell";
import { Button } from "@/components/ui/button";
import { neonClient } from "@/integrations/supabase/client";
import { createMyProject, deleteMyProject, listMyProjects } from "@/lib/neon-projects";
import { nameFromPrompt } from "@/lib/html";
import { PromptBox } from "@/components/b88/prompt-box";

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
  const queryClient = useQueryClient();
  const startedPrompt = useRef<string | null>(null);
  const [userId, setUserId] = useState<string | null>(null);
  const [authReady, setAuthReady] = useState(false);

  useEffect(() => {
    let active = true;
    void neonClient.auth.getUser().then(({ data, error }) => {
      if (!active) return;
      setUserId(error ? null : data.user?.id ?? null);
      setAuthReady(true);
    }).catch(() => {
      if (!active) return;
      setUserId(null);
      setAuthReady(true);
    });
    const { data } = neonClient.auth.onAuthStateChange((_, session) => {
      if (!active) return;
      setUserId(session?.user.id ?? null);
      setAuthReady(true);
      startedPrompt.current = null;
    });
    return () => { active = false; data.subscription.unsubscribe(); };
  }, []);

  const projectsQuery = useQuery({
    queryKey: ["projects", userId],
    enabled: authReady && !!userId,
    queryFn: listMyProjects,
  });
  const projects = projectsQuery.data ?? [];
  const isLoading = !authReady || (!!userId && projectsQuery.isLoading);

  async function create(p?: string): Promise<string | null> {
    if (!userId) { toast.error("Sign in to create an app"); return null; }
    try {
      const project = await createMyProject({ name: p ? nameFromPrompt(p) : "Untitled app", description: p ?? null });
      await queryClient.invalidateQueries({ queryKey: ["projects", userId] });
      await navigate({ to: "/build/$id", params: { id: project.id }, search: p ? { prompt: p } : {} });
      return project.id;
    } catch {
      toast.error("Could not save the app to your account. Please try again.");
      return null;
    }
  }

  useEffect(() => {
    if (!prompt || !authReady || !userId || startedPrompt.current === prompt) return;
    startedPrompt.current = prompt;
    void create(prompt).then((id) => { if (!id && startedPrompt.current === prompt) startedPrompt.current = null; });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [prompt, authReady, userId]);

  return (
    <div className="min-h-screen">
      <AppTopBar />
      <main className="mx-auto max-w-7xl px-5 py-10">
        <div className="rounded-3xl border border-border bg-ocean p-6 md:p-10">
          <h1 className="text-3xl font-bold md:text-4xl">What will you build today?</h1>
          <div className="mt-5 max-w-2xl"><PromptBox autoFocus glow={false} /></div>
        </div>

        <div className="mt-10 flex items-center justify-between">
          <div><h2 className="text-xl font-semibold">Your apps</h2><p className="text-xs text-muted-foreground">Saved to your account and available when you sign in again.</p></div>
          <Button variant="glass" disabled={!authReady || !userId} onClick={() => void create()}><Plus /> Blank app</Button>
        </div>
        {isLoading ? (
          <div className="mt-6 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">{[0, 1, 2].map((i) => <div key={i} className="h-64 animate-pulse rounded-2xl bg-surface" />)}</div>
        ) : projectsQuery.isError ? (
          <div role="alert" className="mt-6 rounded-2xl border border-destructive/30 p-8 text-center">
            <p className="text-sm text-muted-foreground">We couldn’t load your saved apps.</p>
            <Button variant="outline" className="mt-4" onClick={() => void projectsQuery.refetch()}>Try again</Button>
          </div>
        ) : projects?.length ? (
          <div className="mt-6 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {projects.map((p) => (
              <div key={p.id} className="group overflow-hidden rounded-2xl border border-border bg-surface shadow-card transition hover:border-primary/40">
                <Link to="/build/$id" params={{ id: p.id }} className="relative block h-44 overflow-hidden bg-background">
                  {p.html ? (
                    <iframe title={p.name} srcDoc={p.html} sandbox="" tabIndex={-1} className="pointer-events-none absolute left-0 top-0 h-[200%] w-[200%] max-w-none origin-top-left scale-50 border-0" />
                  ) : (
                    <div className="flex h-full items-center justify-center bg-ocean text-sm text-muted-foreground">Not built yet</div>
                  )}
                </Link>
                <div className="flex items-start justify-between gap-3 p-4">
                  <div className="min-w-0">
                    <Link to="/build/$id" params={{ id: p.id }} className="block truncate font-semibold hover:text-primary">{p.name}</Link>
                    <p className="mt-1 flex items-center gap-1.5 text-xs text-muted-foreground">
                      <Lock className="size-3" /> Saved to your account · {new Date(p.updated_at).toLocaleDateString()}
                    </p>
                  </div>
                  <button aria-label={`Delete ${p.name}`} onClick={async () => {
                    if (!window.confirm(`Delete “${p.name}” and its saved chat and version history from your account?`)) return;
                    try {
                      await deleteMyProject(p.id);
                      await queryClient.invalidateQueries({ queryKey: ["projects", userId] });
                    } catch {
                      toast.error("Could not delete the app from your account.");
                    }
                  }} className="rounded-full p-2 text-muted-foreground hover:bg-surface-2 hover:text-destructive"><Trash2 className="size-4" /></button>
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
