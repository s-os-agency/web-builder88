import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { toast } from "sonner";
import { BookOpen, Copy, Globe, Loader2, Lock, Pencil, Plus, Trash2 } from "lucide-react";
import { AppTopBar } from "@/components/b88/app-shell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { supabase } from "@/integrations/supabase/client";
import { BUILTIN_SKILLS, skillNameFromTitle } from "@/lib/skills";

export const Route = createFileRoute("/_authenticated/skills")({
  head: () => ({
    meta: [
      { title: "Skills — Builder88" },
      { name: "description", content: "Teach Builder88's AI your standards once: write reusable skills, share them with the community and use them in any app." },
      { property: "og:title", content: "Skills — Builder88" },
      { property: "og:description", content: "Reusable instructions that make Builder88's AI build your way." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: SkillsPage,
});

type SkillRow = { id: string; name: string; title: string; description: string; instructions: string; visibility: string; owner_id: string; author_name: string; uses: number };
type Draft = { id?: string; title: string; name: string; description: string; instructions: string; visibility: "private" | "public" };
const EMPTY: Draft = { title: "", name: "", description: "", instructions: "", visibility: "private" };

function SkillsPage() {
  const qc = useQueryClient();
  const { data, isLoading } = useQuery({
    queryKey: ["skills-page"],
    queryFn: async () => {
      const { data: u } = await supabase.auth.getUser();
      const { data: rows } = await supabase.from("skills").select("*").order("uses", { ascending: false }).limit(300);
      const all = (rows ?? []) as SkillRow[];
      return { uid: u.user?.id ?? "", mine: all.filter((s) => s.owner_id === u.user?.id), community: all.filter((s) => s.owner_id !== u.user?.id && s.visibility === "public") };
    },
  });
  const [draft, setDraft] = useState<Draft | null>(null);
  const [saving, setSaving] = useState(false);
  const refresh = () => { qc.invalidateQueries({ queryKey: ["skills-page"] }); qc.invalidateQueries({ queryKey: ["skill-library"] }); };

  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (!draft) return;
    const name = skillNameFromTitle(draft.name || draft.title);
    if (draft.instructions.trim().length < 20) { toast.error("Write at least a sentence of instructions."); return; }
    setSaving(true);
    const { data: u } = await supabase.auth.getUser();
    const { data: prof } = await supabase.from("profiles").select("display_name").eq("id", u.user!.id).maybeSingle();
    const row = { title: draft.title.trim().slice(0, 80), name, description: draft.description.trim().slice(0, 200), instructions: draft.instructions.trim().slice(0, 4000), visibility: draft.visibility, updated_at: new Date().toISOString() };
    const { error } = draft.id
      ? await supabase.from("skills").update(row).eq("id", draft.id)
      : await supabase.from("skills").insert({ ...row, owner_id: u.user!.id, author_name: prof?.display_name ?? "A maker" });
    setSaving(false);
    if (error) { toast.error(error.code === "23505" ? `You already have a skill called /skill:${name}` : "Couldn't save the skill"); return; }
    toast.success(draft.id ? "Skill updated" : "Skill created", { description: `Use it in any app with /skill:${name}` });
    setDraft(null);
    refresh();
  }

  async function copyToMine(s: { title: string; description: string; instructions: string; name: string }) {
    setDraft({ title: s.title, name: s.name, description: s.description, instructions: s.instructions, visibility: "private" });
  }

  return (
    <div className="min-h-screen">
      <AppTopBar />
      <main className="mx-auto max-w-6xl px-5 py-10">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h1 className="text-3xl font-bold">Skills</h1>
            <p className="mt-2 max-w-2xl text-muted-foreground">Skills teach Builder88's AI how you like things done — your brand voice, accessibility rules, an industry's must-haves. Turn them on per app, or use one once with <span className="font-mono text-primary">/skill:name</span> in the chat.</p>
          </div>
          <Button variant="hero" onClick={() => setDraft({ ...EMPTY })}><Plus />New skill</Button>
        </div>

        <Section title="My skills">
          {isLoading ? <Skeleton /> : data?.mine.length ? (
            <Grid>{data.mine.map((s) => (
              <SkillCard key={s.id} title={s.title} description={s.description} cmd={s.name} meta={<span className="flex items-center gap-1">{s.visibility === "public" ? <><Globe className="size-3" />Shared · {s.uses} uses</> : <><Lock className="size-3" />Private</>}</span>}
                actions={<>
                  <Button size="sm" variant="ghost" onClick={() => setDraft({ id: s.id, title: s.title, name: s.name, description: s.description, instructions: s.instructions, visibility: s.visibility === "public" ? "public" : "private" })}><Pencil />Edit</Button>
                  <Button size="sm" variant="ghost" onClick={async () => { const { error } = await supabase.from("skills").delete().eq("id", s.id); if (error) toast.error("Couldn't delete"); else { toast.success("Skill deleted"); refresh(); } }}><Trash2 />Delete</Button>
                </>} />
            ))}</Grid>
          ) : (
            <div className="rounded-2xl border border-dashed border-border p-8 text-center">
              <BookOpen className="mx-auto size-7 text-muted-foreground" />
              <p className="mt-3 font-medium">Write your first skill</p>
              <p className="mx-auto mt-1 max-w-md text-sm text-muted-foreground">For example: “Always use our brand colors, write in a playful tone and add a WhatsApp contact button.”</p>
              <Button variant="glass" className="mt-4" onClick={() => setDraft({ ...EMPTY })}><Plus />New skill</Button>
            </div>
          )}
        </Section>

        <Section title="Built into Builder88">
          <Grid>{BUILTIN_SKILLS.map((s) => (
            <SkillCard key={s.key} title={s.title} description={s.description} cmd={s.key} meta={s.collection ?? "By Builder88"} actions={<Button size="sm" variant="ghost" onClick={() => copyToMine({ ...s, name: `${s.key}-custom` })}><Copy />Customize</Button>} />
          ))}</Grid>
        </Section>

        <Section title="From the community">
          {isLoading ? <Skeleton /> : data?.community.length ? (
            <Grid>{data.community.map((s) => (
              <SkillCard key={s.id} title={s.title} description={s.description} cmd={s.name} meta={`By ${s.author_name} · ${s.uses} uses`} actions={<Button size="sm" variant="ghost" onClick={() => copyToMine(s)}><Copy />Save a copy</Button>} />
            ))}</Grid>
          ) : <p className="text-sm text-muted-foreground">No shared skills yet. Share one of yours to be the first.</p>}
        </Section>
      </main>

      <Dialog open={!!draft} onOpenChange={(o) => !o && setDraft(null)}>
        <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-lg">
          <DialogHeader><DialogTitle>{draft?.id ? "Edit skill" : "New skill"}</DialogTitle></DialogHeader>
          {draft && (
            <form onSubmit={save} className="space-y-4">
              <div className="space-y-1.5">
                <Label htmlFor="sk-title">Title</Label>
                <Input id="sk-title" required maxLength={80} value={draft.title} onChange={(e) => setDraft({ ...draft, title: e.target.value, ...(draft.id ? {} : { name: skillNameFromTitle(e.target.value) }) })} placeholder="Playful brand voice" />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="sk-name">Command</Label>
                <div className="flex items-center rounded-md border border-input bg-background pl-3 font-mono text-sm">
                  <span className="text-muted-foreground">/skill:</span>
                  <input id="sk-name" value={draft.name} onChange={(e) => setDraft({ ...draft, name: e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, "") })} className="h-9 flex-1 bg-transparent px-1 outline-none" placeholder="brand-voice" />
                </div>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="sk-desc">Short description</Label>
                <Input id="sk-desc" maxLength={200} value={draft.description} onChange={(e) => setDraft({ ...draft, description: e.target.value })} placeholder="Fun, warm copy with emoji-free headlines" />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="sk-ins">Instructions for the AI</Label>
                <Textarea id="sk-ins" required rows={8} maxLength={4000} value={draft.instructions} onChange={(e) => setDraft({ ...draft, instructions: e.target.value })} placeholder="Write exactly what Builder88 should always do when this skill is on…" />
                <p className="text-right text-xs text-muted-foreground">{draft.instructions.length}/4000</p>
              </div>
              <label className="flex items-center justify-between gap-3 rounded-xl border border-border p-3 text-sm">
                <span>Share with the community<span className="block text-xs text-muted-foreground">Anyone on Builder88 can find and use it.</span></span>
                <Switch checked={draft.visibility === "public"} onCheckedChange={(v) => setDraft({ ...draft, visibility: v ? "public" : "private" })} />
              </label>
              <Button variant="hero" type="submit" className="w-full" disabled={saving}>{saving && <Loader2 className="animate-spin" />}{draft.id ? "Save changes" : "Create skill"}</Button>
            </form>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return <section className="mt-10"><h2 className="mb-3 text-sm font-semibold uppercase tracking-wider text-muted-foreground">{title}</h2>{children}</section>;
}
function Grid({ children }: { children: React.ReactNode }) {
  return <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{children}</div>;
}
function Skeleton() {
  return <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{[0, 1, 2].map((i) => <div key={i} className="h-40 animate-pulse rounded-2xl bg-surface" />)}</div>;
}
function SkillCard({ title, description, cmd, meta, actions }: { title: string; description: string; cmd: string; meta: React.ReactNode; actions: React.ReactNode }) {
  return (
    <div className="flex flex-col rounded-2xl border border-border bg-surface/60 p-5 shadow-card">
      <div className="flex items-start gap-3">
        <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-surface-2"><BookOpen className="size-4 text-primary" /></span>
        <div className="min-w-0">
          <p className="font-semibold">{title}</p>
          <p className="mt-0.5 text-sm text-muted-foreground">{description || "No description"}</p>
        </div>
      </div>
      <div className="mt-4 flex items-center justify-between gap-2 text-xs text-muted-foreground">
        <button onClick={() => { navigator.clipboard.writeText(`/skill:${cmd} `); toast.success("Command copied — paste it in the builder chat"); }} className="truncate font-mono text-primary hover:underline">/skill:{cmd}</button>
        <span className="shrink-0">{meta}</span>
      </div>
      <div className="mt-3 flex gap-1 border-t border-border pt-3">{actions}</div>
    </div>
  );
}
