import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import {
  ArrowLeft, ArrowUp, Code2, Copy, ExternalLink, Eye, Hammer, History, Lightbulb, Monitor, Palette,
  Rocket, Settings2, Smartphone, Square, Tablet,
} from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Switch } from "@/components/ui/switch";
import { LogoMark } from "@/components/b88/logo";
import { StylePanel, type AppStyle } from "@/components/b88/style-panel";
import { extractHtml, splitReply, slugify } from "@/lib/html";
import { sandboxHtml, listenSandboxStorage } from "@/lib/sandbox";

export const Route = createFileRoute("/_authenticated/build/$id")({
  validateSearch: (s: Record<string, unknown>): { prompt?: string } => (typeof s["prompt"] === "string" ? { prompt: s["prompt"] } : {}),
  head: () => ({
    meta: [
      { title: "Builder — Build88" },
      { name: "description", content: "Chat with Build88 to build and refine your app." },
      { property: "og:title", content: "Builder — Build88" },
      { property: "og:description", content: "Chat with Build88 to build and refine your app." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: Builder,
});

type Msg = { id: string; role: string; content: string; mode: string; suggestions: string[] };
type Mode = "build" | "discuss";
const DEVICES = { desktop: "100%", tablet: "820px", phone: "390px" } as const;

function Builder() {
  const { id } = Route.useParams();
  const { prompt: initialPrompt } = Route.useSearch();
  const qc = useQueryClient();
  const { data: project, refetch } = useQuery({
    queryKey: ["project", id],
    queryFn: async () => {
      const { data, error } = await supabase.from("projects").select("*").eq("id", id).single();
      if (error) throw error;
      return data;
    },
  });
  const { data: savedMsgs } = useQuery({
    queryKey: ["messages", id],
    queryFn: async () => (await supabase.from("chat_messages").select("id,role,content,mode,suggestions").eq("project_id", id).order("created_at")).data ?? [],
  });

  const [messages, setMessages] = useState<Msg[]>([]);
  const [input, setInput] = useState("");
  const [mode, setMode] = useState<Mode>("build");
  const [streaming, setStreaming] = useState<string | null>(null);
  const [html, setHtml] = useState<string | null>(null);
  const [view, setView] = useState<"preview" | "code">("preview");
  const [device, setDevice] = useState<keyof typeof DEVICES>("desktop");
  const [mobileTab, setMobileTab] = useState<"chat" | "preview">("chat");
  const [styleOpen, setStyleOpen] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [publishOpen, setPublishOpen] = useState(false);
  const [name, setName] = useState("");
  const abortRef = useRef<AbortController | null>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const taRef = useRef<HTMLTextAreaElement>(null);
  const autoSent = useRef(false);

  useEffect(() => listenSandboxStorage(), []);
  useEffect(() => { if (savedMsgs) setMessages(savedMsgs.map((m) => ({ ...m, suggestions: (m.suggestions as string[]) ?? [] }))); }, [savedMsgs]);
  useEffect(() => { if (project) { setHtml(project.html); setName(project.name); } }, [project?.id]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: "smooth" }); }, [messages, streaming]);
  useEffect(() => {
    if (initialPrompt && project && savedMsgs && savedMsgs.length === 0 && !autoSent.current) {
      autoSent.current = true;
      send(initialPrompt, "build");
    }
  }, [initialPrompt, project, savedMsgs]); // eslint-disable-line react-hooks/exhaustive-deps

  const style = (project?.style ?? {}) as AppStyle;

  async function send(text: string, m: Mode = mode, styleOverride?: AppStyle) {
    if (!text.trim() || streaming !== null || !project) return;
    setInput("");
    const userMsg: Msg = { id: crypto.randomUUID(), role: "user", content: text, mode: m, suggestions: [] };
    const history = messages.map((x) => ({ role: x.role as "user" | "assistant", content: x.content }));
    setMessages((p) => [...p, userMsg]);
    setStreaming("");
    setMobileTab("chat");
    const { error: e1 } = await supabase.from("chat_messages").insert({ project_id: id, role: "user", content: text, mode: m });
    if (e1) toast.error("Couldn't save your message");

    const { data: sess } = await supabase.auth.getSession();
    const ac = new AbortController();
    abortRef.current = ac;
    let full = "";
    try {
      const res = await fetch("/api/generate", {
        method: "POST",
        signal: ac.signal,
        headers: { "content-type": "application/json", authorization: `Bearer ${sess.session?.access_token ?? ""}` },
        body: JSON.stringify({ projectId: id, mode: m, prompt: text, history, currentHtml: html, style: styleOverride ?? style }),
      });
      if (!res.ok || !res.body) throw new Error(await res.text());
      const reader = res.body.getReader();
      const dec = new TextDecoder();
      for (;;) {
        const { value, done } = await reader.read();
        if (done) break;
        full += dec.decode(value, { stream: true });
        setStreaming(full);
      }
    } catch (err) {
      if ((err as Error).name !== "AbortError") toast.error((err as Error).message || "Something went wrong");
    }
    abortRef.current = null;
    const errMatch = full.match(/\[\[ERROR:(.*?)\]\]/);
    if (errMatch) { toast.error(errMatch[1]); full = full.replace(errMatch[0], ""); }

    const newHtml = m === "build" ? extractHtml(full) : null;
    const { message, suggestions } = splitReply(full);
    const content = message || (newHtml ? "Your app is ready. Take a look!" : full ? full : "No response.");
    if (newHtml && /<\/html>/i.test(newHtml)) {
      setHtml(newHtml);
      setMobileTab("preview");
      await supabase.from("projects").update({ html: newHtml, updated_at: new Date().toISOString() }).eq("id", id);
      await supabase.from("project_versions").insert({ project_id: id, html: newHtml, prompt: text });
      qc.invalidateQueries({ queryKey: ["versions", id] });
    } else if (newHtml) {
      toast.error("The build was cut short. Try again or ask for a smaller change.");
    }
    if (full) {
      const { error: e2 } = await supabase.from("chat_messages").insert({ project_id: id, role: "assistant", content, mode: m, suggestions });
      if (e2) toast.error("Couldn't save the reply");
      setMessages((p) => [...p, { id: crypto.randomUUID(), role: "assistant", content, mode: m, suggestions }]);
    }
    setStreaming(null);
    setTimeout(() => taRef.current?.focus(), 50);
  }

  async function saveStyle(s: AppStyle) {
    await supabase.from("projects").update({ style: s }).eq("id", id);
    refetch();
    toast.success("Style saved");
  }

  async function saveName() {
    if (project && name.trim() && name !== project.name) {
      await supabase.from("projects").update({ name: name.trim() }).eq("id", id);
      refetch();
    }
  }

  const live = project?.published && project.visibility === "public";
  const streamInfo = streaming !== null ? describeStream(streaming) : null;

  return (
    <div className="flex h-dvh flex-col bg-background">
      <header className="flex h-14 shrink-0 items-center gap-2 border-b border-border px-3">
        <Link to="/projects" aria-label="Back" className="rounded-full p-2 text-muted-foreground hover:bg-surface hover:text-foreground"><ArrowLeft className="size-4" /></Link>
        <LogoMark className="size-6" />
        <input value={name} onChange={(e) => setName(e.target.value)} onBlur={saveName} aria-label="App name" className="w-32 truncate rounded-md bg-transparent px-2 py-1 font-display font-semibold outline-none hover:bg-surface focus:bg-surface sm:w-56" />
        <div className="ml-auto flex items-center gap-1">
          <div className="mr-2 hidden items-center rounded-full border border-border p-0.5 lg:flex">
            {(Object.keys(DEVICES) as (keyof typeof DEVICES)[]).map((d) => {
              const I = d === "desktop" ? Monitor : d === "tablet" ? Tablet : Smartphone;
              return <button key={d} onClick={() => setDevice(d)} aria-label={d} className={`rounded-full p-1.5 ${device === d ? "bg-surface-2 text-foreground" : "text-muted-foreground"}`}><I className="size-4" /></button>;
            })}
          </div>
          <div className="mr-2 hidden items-center rounded-full border border-border p-0.5 md:flex">
            <button onClick={() => setView("preview")} className={`flex items-center gap-1 rounded-full px-3 py-1 text-xs ${view === "preview" ? "bg-surface-2" : "text-muted-foreground"}`}><Eye className="size-3.5" />Preview</button>
            <button onClick={() => setView("code")} className={`flex items-center gap-1 rounded-full px-3 py-1 text-xs ${view === "code" ? "bg-surface-2" : "text-muted-foreground"}`}><Code2 className="size-3.5" />Code</button>
          </div>
          <IconBtn label="Style" onClick={() => setStyleOpen(true)}><Palette /></IconBtn>
          <IconBtn label="History" onClick={() => setHistoryOpen(true)}><History /></IconBtn>
          <Link to="/dashboard/$id" params={{ id }} aria-label="Dashboard" className="rounded-full p-2 text-muted-foreground hover:bg-surface hover:text-foreground"><Settings2 className="size-4" /></Link>
          <Button variant="hero" size="sm" className="ml-1" onClick={() => setPublishOpen(true)} disabled={!html}>
            <Rocket /> {live ? "Live" : "Publish"}
          </Button>
        </div>
      </header>

      <div className="flex border-b border-border md:hidden">
        {(["chat", "preview"] as const).map((t) => (
          <button key={t} onClick={() => setMobileTab(t)} className={`flex-1 py-2.5 text-sm capitalize ${mobileTab === t ? "border-b-2 border-primary text-foreground" : "text-muted-foreground"}`}>{t}</button>
        ))}
      </div>

      <div className="flex min-h-0 flex-1">
        <aside className={`${mobileTab === "chat" ? "flex" : "hidden"} w-full flex-col border-r border-border md:flex md:w-[400px] md:shrink-0`}>
          <div ref={scrollRef} className="flex-1 space-y-5 overflow-y-auto p-4">
            {messages.length === 0 && streaming === null && (
              <div className="mt-10 text-center">
                <LogoMark className="mx-auto size-10" />
                <h2 className="mt-4 text-xl font-semibold">Describe your app</h2>
                <p className="mt-2 text-sm text-muted-foreground">Who is it for, what should it do, how should it feel?</p>
                <div className="mt-6 space-y-2">
                  {["A booking app for a dog groomer with a calendar and reminders", "A personal finance tracker with monthly charts", "A team wiki with search and categories"].map((s) => (
                    <button key={s} onClick={() => send(s, "build")} className="block w-full rounded-xl border border-border px-4 py-3 text-left text-sm text-muted-foreground transition hover:border-primary hover:text-foreground">{s}</button>
                  ))}
                </div>
              </div>
            )}
            {messages.map((m, i) => (
              <div key={m.id}>
                {m.role === "user" ? (
                  <div className="ml-auto max-w-[85%] rounded-2xl rounded-br-md bg-primary px-4 py-2.5 text-sm text-primary-foreground">{m.content}</div>
                ) : (
                  <div className="flex gap-3">
                    <LogoMark className="mt-0.5 size-6 shrink-0" />
                    <div className="min-w-0 flex-1">
                      {m.mode === "discuss" && <span className="mb-1 inline-block rounded bg-surface-2 px-1.5 text-[10px] uppercase tracking-wider text-muted-foreground">Discuss</span>}
                      <div className="whitespace-pre-wrap text-sm leading-relaxed">{m.content}</div>
                      {i === messages.length - 1 && m.suggestions.length > 0 && streaming === null && (
                        <div className="mt-3 flex flex-col gap-1.5">
                          {m.suggestions.map((s) => (
                            <button key={s} onClick={() => send(s, "build")} className="flex items-center gap-2 rounded-lg border border-border px-3 py-2 text-left text-xs text-muted-foreground transition hover:border-primary hover:text-foreground">
                              <Hammer className="size-3 shrink-0 text-primary" />{s}
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                )}
              </div>
            ))}
            {streamInfo && (
              <div className="flex gap-3">
                <LogoMark className="mt-0.5 size-6 shrink-0 animate-pulse" />
                <div className="min-w-0 flex-1 text-sm">
                  {streamInfo.text ? <div className="whitespace-pre-wrap leading-relaxed">{streamInfo.text}</div> : <span className="text-muted-foreground">Thinking…</span>}
                  {streamInfo.coding && (
                    <div className="mt-3 rounded-xl border border-border bg-surface p-3">
                      <div className="flex items-center gap-2 text-xs text-primary"><span className="size-2 animate-ping rounded-full bg-primary" /> Writing your app · {streamInfo.lines} lines</div>
                      <pre className="mt-2 max-h-24 overflow-hidden font-mono text-[10px] leading-4 text-muted-foreground">{streamInfo.tail}</pre>
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>
          <div className="border-t border-border p-3">
            <div className="rounded-2xl border border-border bg-surface p-2 focus-within:border-primary/60">
              <textarea
                ref={taRef}
                autoFocus
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); send(input); } }}
                rows={2}
                placeholder={mode === "build" ? "Ask Build88 to build or change something…" : "Brainstorm ideas, ask questions…"}
                className="w-full resize-none bg-transparent px-2 py-1 text-sm outline-none placeholder:text-muted-foreground"
              />
              <div className="flex items-center justify-between">
                <div className="flex rounded-full bg-background p-0.5 text-xs">
                  <button onClick={() => setMode("build")} className={`flex items-center gap-1 rounded-full px-3 py-1 ${mode === "build" ? "bg-primary text-primary-foreground" : "text-muted-foreground"}`}><Hammer className="size-3" />Build</button>
                  <button onClick={() => setMode("discuss")} className={`flex items-center gap-1 rounded-full px-3 py-1 ${mode === "discuss" ? "bg-primary text-primary-foreground" : "text-muted-foreground"}`}><Lightbulb className="size-3" />Discuss</button>
                </div>
                {streaming !== null ? (
                  <button onClick={() => abortRef.current?.abort()} aria-label="Stop" className="flex size-8 items-center justify-center rounded-full bg-surface-2"><Square className="size-3.5" /></button>
                ) : (
                  <button onClick={() => send(input)} disabled={!input.trim()} aria-label="Send" className="flex size-8 items-center justify-center rounded-full bg-gradient-primary text-primary-foreground disabled:opacity-40"><ArrowUp className="size-4" /></button>
                )}
              </div>
            </div>
          </div>
        </aside>

        <section className={`${mobileTab === "preview" ? "flex" : "hidden"} min-w-0 flex-1 flex-col bg-surface/40 md:flex`}>
          {view === "code" && html ? (
            <pre className="flex-1 overflow-auto p-5 font-mono text-xs leading-5 text-muted-foreground">{html}</pre>
          ) : html ? (
            <div className="flex flex-1 justify-center overflow-auto p-0 lg:p-4">
              <div className="h-full overflow-hidden bg-foreground transition-all lg:rounded-xl lg:border lg:border-border lg:shadow-card" style={{ width: DEVICES[device], maxWidth: "100%" }}>
                <iframe key={html.length} title="App preview" srcDoc={sandboxHtml(html, id)} sandbox="allow-scripts allow-forms allow-modals allow-popups" className="h-full w-full border-0" />
              </div>
            </div>
          ) : (
            <div className="flex flex-1 flex-col items-center justify-center bg-ocean p-8 text-center">
              {streaming !== null ? (
                <>
                  <div className="size-16 animate-spin rounded-full border-2 border-primary border-t-transparent" />
                  <p className="mt-6 font-display text-xl font-semibold">Building your app…</p>
                  <p className="mt-2 text-sm text-muted-foreground">Designing screens, data and logic. Usually under a minute.</p>
                </>
              ) : (
                <>
                  <LogoMark className="size-14 animate-float" />
                  <p className="mt-6 font-display text-xl font-semibold">Your app will appear here</p>
                  <p className="mt-2 text-sm text-muted-foreground">Describe it in the chat to get started.</p>
                </>
              )}
            </div>
          )}
        </section>
      </div>

      <Sheet open={styleOpen} onOpenChange={setStyleOpen}>
        <SheetContent className="overflow-y-auto">
          <SheetHeader><SheetTitle>Design your app</SheetTitle></SheetHeader>
          <div className="px-4 pb-6">
            {project && (
              <StylePanel
                key={JSON.stringify(style)}
                value={style}
                onSave={saveStyle}
                onApply={async (s) => { await saveStyle(s); setStyleOpen(false); send("Restyle the app using my updated style settings (colors, font, layout and reference image). Keep all functionality.", "build", s); }}
              />
            )}
          </div>
        </SheetContent>
      </Sheet>

      <Sheet open={historyOpen} onOpenChange={setHistoryOpen}>
        <SheetContent className="overflow-y-auto">
          <SheetHeader><SheetTitle>Version history</SheetTitle></SheetHeader>
          <Versions projectId={id} onRestore={async (h) => {
            setHtml(h);
            await supabase.from("projects").update({ html: h }).eq("id", id);
            await supabase.from("project_versions").insert({ project_id: id, html: h, prompt: "Restored an earlier version" });
            qc.invalidateQueries({ queryKey: ["versions", id] });
            setHistoryOpen(false);
            toast.success("Version restored");
          }} />
        </SheetContent>
      </Sheet>

      {project && <PublishDialog open={publishOpen} onOpenChange={setPublishOpen} project={project} onChange={refetch} />}
    </div>
  );
}

function describeStream(s: string) {
  const idx = s.search(/```html|<!doctype html/i);
  if (idx === -1) return { text: splitReply(s).message, coding: false, lines: 0, tail: "" };
  const code = s.slice(idx);
  const lines = code.split("\n");
  const after = s.slice(idx).match(/```html[\s\S]*?```([\s\S]*)$/);
  return { text: (s.slice(0, idx) + (after ? "" : "")).trim(), coding: !after, lines: lines.length, tail: lines.slice(-6).join("\n") };
}

function IconBtn({ label, onClick, children }: { label: string; onClick: () => void; children: React.ReactNode }) {
  return <button onClick={onClick} aria-label={label} title={label} className="rounded-full p-2 text-muted-foreground hover:bg-surface hover:text-foreground [&_svg]:size-4">{children}</button>;
}

function Versions({ projectId, onRestore }: { projectId: string; onRestore: (html: string) => void }) {
  const { data = [] } = useQuery({
    queryKey: ["versions", projectId],
    queryFn: async () => (await supabase.from("project_versions").select("id,html,prompt,created_at").eq("project_id", projectId).order("created_at", { ascending: false }).limit(50)).data ?? [],
  });
  if (!data.length) return <p className="px-4 text-sm text-muted-foreground">No versions yet. Each build is saved here.</p>;
  return (
    <ol className="space-y-2 px-4 pb-6">
      {data.map((v, i) => (
        <li key={v.id} className="rounded-xl border border-border p-3">
          <div className="flex items-center justify-between text-xs text-muted-foreground">
            <span>{i === 0 ? "Current" : `v${data.length - i}`} · {new Date(v.created_at).toLocaleString()}</span>
            {i > 0 && <button onClick={() => onRestore(v.html)} className="font-medium text-primary">Restore</button>}
          </div>
          <p className="mt-1 line-clamp-2 text-sm">{v.prompt}</p>
        </li>
      ))}
    </ol>
  );
}

type ProjectRow = { id: string; name: string; slug: string | null; published: boolean; visibility: string };

function PublishDialog({ open, onOpenChange, project, onChange }: { open: boolean; onOpenChange: (o: boolean) => void; project: ProjectRow; onChange: () => void }) {
  const [busy, setBusy] = useState(false);
  const url = project.slug ? `${typeof window !== "undefined" ? window.location.origin : ""}/a/${project.slug}` : "";
  const live = project.published && project.visibility === "public";
  async function publish() {
    setBusy(true);
    const slug = project.slug ?? slugify(project.name);
    const { error } = await supabase.from("projects").update({ slug, published: true, visibility: "public", published_at: new Date().toISOString() }).eq("id", project.id);
    setBusy(false);
    if (error) { toast.error("Couldn't publish"); return; }
    toast.success("Your app is live!");
    onChange();
  }
  async function toggle(v: boolean) {
    await supabase.from("projects").update({ published: v, visibility: v ? "public" : "private" }).eq("id", project.id);
    onChange();
  }
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader><DialogTitle>{live ? "Your app is live" : "Publish your app"}</DialogTitle></DialogHeader>
        {live ? (
          <div className="space-y-4">
            <div className="flex items-center gap-2 rounded-xl border border-border bg-surface p-2 pl-3">
              <span className="flex-1 truncate font-mono text-sm">{url}</span>
              <Button size="sm" variant="ghost" onClick={() => { navigator.clipboard.writeText(url); toast.success("Link copied"); }}><Copy /></Button>
              <Button size="sm" variant="ghost" asChild><a href={url} target="_blank" rel="noreferrer"><ExternalLink /></a></Button>
            </div>
            <label className="flex items-center justify-between rounded-xl border border-border p-3 text-sm">
              Public — anyone with the link can use it
              <Switch checked={live} onCheckedChange={toggle} />
            </label>
            <p className="text-xs text-muted-foreground">New builds go live automatically. Manage domain, team and analytics in the dashboard.</p>
          </div>
        ) : (
          <div className="space-y-4">
            <p className="text-sm text-muted-foreground">One click and your app gets a shareable link. You can make it private again anytime.</p>
            <Button variant="hero" className="w-full" disabled={busy} onClick={publish}><Rocket /> {busy ? "Publishing…" : "Publish now"}</Button>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
