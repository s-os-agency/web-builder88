import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import {
  ArrowLeft, Code2, Copy, ExternalLink, Eye, History, Monitor, Palette, Puzzle, RefreshCw,
  Rocket, Settings2, Smartphone, Tablet, TriangleAlert, X,
} from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Switch } from "@/components/ui/switch";
import { LogoMark } from "@/components/b88/logo";
import { StylePanel, type AppStyle } from "@/components/b88/style-panel";
import { Composer, type ComposerMode } from "@/components/b88/composer";
import { ChatMessage, type Msg } from "@/components/b88/chat-message";
import { ExtensionsPanel, useSkillLibrary, type ExtTab } from "@/components/b88/extensions-panel";
import { extractHtml, nameFromPrompt, splitReply, slugify } from "@/lib/html";
import { sandboxHtml, listenSandboxStorage } from "@/lib/sandbox";
import { attachBridge } from "@/lib/bridge";
import { parseCommand, parseGoalPlan, type GoalState, type MenuItem } from "@/lib/commands";
import { PLUGINS, pluginByKey, type Plugin } from "@/lib/plugins";
import { BUILTIN_PREFIX, BUILTIN_SKILLS } from "@/lib/skills";
import type { ChatAttachment } from "@/lib/uploads";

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

const DEVICES = { desktop: "100%", tablet: "820px", phone: "390px" } as const;

type RunOpts = {
  prompt: string;
  mode: "build" | "discuss";
  /** What the chat shows for the user message (defaults to the prompt). */
  display?: string;
  /** Saved message type: plan replies get a "Build this plan" button. */
  kind?: "plan";
  attachments?: ChatAttachment[];
  skillRefs?: string[];
  errors?: string[];
  styleOverride?: AppStyle;
  /** Goal steps don't add a user bubble. */
  silentUser?: boolean;
  noSuggestions?: boolean;
  label?: string;
};

function Builder() {
  const { id } = Route.useParams();
  const { prompt: initialPrompt } = Route.useSearch();
  const navigate = useNavigate();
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
    queryFn: async () => (await supabase.from("chat_messages").select("id,role,content,mode,suggestions,attachments").eq("project_id", id).order("created_at")).data ?? [],
  });
  const { data: lib } = useSkillLibrary();

  const [messages, setMessages] = useState<Msg[]>([]);
  const [input, setInput] = useState("");
  const [mode, setMode] = useState<ComposerMode>("build");
  const [streaming, setStreaming] = useState<string | null>(null);
  const [streamLabel, setStreamLabel] = useState<string | null>(null);
  const [html, setHtml] = useState<string | null>(null);
  const [view, setView] = useState<"preview" | "code">("preview");
  const [device, setDevice] = useState<keyof typeof DEVICES>("desktop");
  const [mobileTab, setMobileTab] = useState<"chat" | "preview">("chat");
  const [styleOpen, setStyleOpen] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [publishOpen, setPublishOpen] = useState(false);
  const [extOpen, setExtOpen] = useState(false);
  const [extTab, setExtTab] = useState<ExtTab>("plugins");
  const [clearOpen, setClearOpen] = useState(false);
  const [goalRunningId, setGoalRunningId] = useState<string | null>(null);
  const [runtimeErrors, setRuntimeErrors] = useState<string[]>([]);
  const [reloadKey, setReloadKey] = useState(0);
  const [name, setName] = useState("");
  const abortRef = useRef<AbortController | null>(null);
  const goalStop = useRef(false);
  const scrollRef = useRef<HTMLDivElement>(null);
  const taRef = useRef<HTMLTextAreaElement>(null);
  const frameRef = useRef<HTMLIFrameElement>(null);
  const htmlRef = useRef<string | null>(null);
  const messagesRef = useRef<Msg[]>([]);
  const noticeRef = useRef<Map<string, number>>(new Map());
  const autoSent = useRef(false);

  useEffect(() => { htmlRef.current = html; setRuntimeErrors([]); }, [html, reloadKey]);
  useEffect(() => { messagesRef.current = messages; }, [messages]);
  useEffect(() => listenSandboxStorage(), []);
  useEffect(() => attachBridge({
    getFrame: () => frameRef.current,
    target: { projectId: id },
    onRuntimeError: (m) => setRuntimeErrors((p) => (p.includes(m) ? p : [...p, m].slice(-20))),
    onCall: (action, ok, err) => {
      if (ok || !err) return;
      const last = noticeRef.current.get(err) ?? 0;
      if (Date.now() - last < 15000) return;
      noticeRef.current.set(err, Date.now());
      toast.warning(`Your app's ${action.split(".")[0]} request failed`, { description: err });
    },
  }), [id]);
  useEffect(() => {
    if (savedMsgs) setMessages(savedMsgs.map((m) => ({ ...m, suggestions: (m.suggestions as string[]) ?? [], attachments: (m.attachments as unknown as ChatAttachment[]) ?? [] })));
  }, [savedMsgs]);
  useEffect(() => { if (project) { setHtml(project.html); setName(project.name); } }, [project?.id]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: "smooth" }); }, [messages, streaming]);
  useEffect(() => {
    if (initialPrompt && project && savedMsgs && savedMsgs.length === 0 && !autoSent.current) {
      autoSent.current = true;
      void runAI({ prompt: initialPrompt, mode: "build" });
    }
  }, [initialPrompt, project, savedMsgs]); // eslint-disable-line react-hooks/exhaustive-deps

  const style = (project?.style ?? {}) as AppStyle;
  const busy = streaming !== null || goalRunningId !== null;

  const skillIndex = useMemo(() => {
    const out: { cmd: string; ref: string; title: string }[] = BUILTIN_SKILLS.map((s) => ({ cmd: s.key, ref: `${BUILTIN_PREFIX}${s.key}`, title: s.title }));
    for (const s of [...(lib?.mine ?? []), ...(lib?.community ?? [])]) if (!out.some((x) => x.cmd === s.name)) out.push({ cmd: s.name, ref: s.id, title: s.title });
    return out;
  }, [lib]);

  const menuExtras = useMemo<MenuItem[]>(() => [
    ...skillIndex.map((s) => ({ insert: `/skill:${s.cmd} `, label: `/skill:${s.cmd}`, hint: "<request>", description: `Use “${s.title}”`, group: "Skills" })),
    ...PLUGINS.map((p) => ({ insert: `/plugin:${p.key}`, label: `/plugin:${p.key}`, description: `Add ${p.name}`, group: "Plugins" })),
  ], [skillIndex]);

  function addLocal(m: Omit<Msg, "id" | "suggestions" | "attachments"> & Partial<Msg>) {
    setMessages((p) => [...p, { id: crypto.randomUUID(), suggestions: [], attachments: [], ...m }]);
  }

  async function generate(body: Record<string, unknown>, onText: (t: string) => void): Promise<string> {
    const { data: sess } = await supabase.auth.getSession();
    const ac = new AbortController();
    abortRef.current = ac;
    let full = "";
    try {
      const res = await fetch("/api/generate", {
        method: "POST",
        signal: ac.signal,
        headers: { "content-type": "application/json", authorization: `Bearer ${sess.session?.access_token ?? ""}` },
        body: JSON.stringify({ projectId: id, history: [], currentHtml: htmlRef.current, style, ...body }),
      });
      if (!res.ok || !res.body) throw new Error((await res.text()) || "Something went wrong");
      const reader = res.body.getReader();
      const dec = new TextDecoder();
      for (;;) {
        const { value, done } = await reader.read();
        if (done) break;
        full += dec.decode(value, { stream: true });
        onText(full);
      }
    } catch (err) {
      if ((err as Error).name !== "AbortError") toast.error((err as Error).message || "Something went wrong");
    }
    abortRef.current = null;
    const errMatch = full.match(/\[\[ERROR:(.*?)\]\]/);
    if (errMatch) { toast.error(errMatch[1]); full = full.replace(errMatch[0], ""); }
    return full;
  }

  async function runAI(o: RunOpts): Promise<{ built: boolean; replied: boolean }> {
    if (!project) return { built: false, replied: false };
    const history = messagesRef.current
      .filter((x) => x.mode !== "goal" && x.mode !== "help")
      .map((x) => ({ role: x.role as "user" | "assistant", content: x.content }));
    const atts = o.attachments ?? [];
    void autoName(o.display ?? o.prompt);
    if (!o.silentUser) {
      const shown = o.display ?? o.prompt;
      addLocal({ role: "user", content: shown, mode: o.mode, attachments: atts });
      const { error } = await supabase.from("chat_messages").insert({ project_id: id, role: "user", content: shown, mode: o.mode, attachments: atts.map(({ text: _t, ...a }) => a) as never });
      if (error) toast.error("Couldn't save your message");
    }
    setStreaming("");
    setStreamLabel(o.label ?? null);
    setMobileTab("chat");
    const full = await generate({
      mode: o.mode, prompt: o.prompt, history,
      style: o.styleOverride ?? style,
      attachments: atts,
      skillRefs: o.skillRefs ?? [],
      errors: o.errors ?? [],
    }, setStreaming);

    const newHtml = o.mode === "build" ? extractHtml(full) : null;
    const { message, suggestions } = splitReply(full);
    const content = message || (newHtml ? "Your app is ready. Take a look!" : full || "No response.");
    let built = false;
    if (newHtml && /<\/html>/i.test(newHtml)) {
      const { error: saveError } = await supabase.from("projects").update({ html: newHtml, updated_at: new Date().toISOString() }).eq("id", id);
      if (saveError) {
        toast.error("Couldn't save the build. Your saved app has not changed.");
      } else {
        const { error: versionError } = await supabase.from("project_versions").insert({ project_id: id, html: newHtml, prompt: (o.display ?? o.prompt).slice(0, 500) });
        if (versionError) toast.error("The app was saved, but its history version couldn't be saved.");
        built = !versionError;
        setHtml(newHtml);
        htmlRef.current = newHtml;
        setMobileTab("preview");
        void refetch();
        qc.invalidateQueries({ queryKey: ["versions", id] });
      }
    } else if (newHtml) {
      toast.error("The build was cut short. Try again or ask for a smaller change.");
    }
    const sugg = o.noSuggestions ? [] : suggestions;
    if (full) {
      const savedMode = o.kind ?? o.mode;
      const { error } = await supabase.from("chat_messages").insert({ project_id: id, role: "assistant", content, mode: savedMode, suggestions: sugg });
      if (error) toast.error("Couldn't save the reply");
      addLocal({ role: "assistant", content, mode: savedMode, suggestions: sugg });
    }
    setStreaming(null);
    setStreamLabel(null);
    setTimeout(() => taRef.current?.focus(), 50);
    return { built, replied: !!full };
  }

  /** Gives a blank "Untitled app" a real name from its first request. */
  async function autoName(text: string) {
    if (!project || project.name !== "Untitled app" || messagesRef.current.length > 0) return;
    const n = nameFromPrompt(text);
    if (n === "Untitled app") return;
    setName(n);
    await supabase.from("projects").update({ name: n }).eq("id", id);
    void refetch();
  }

  async function saveGoal(rowId: string, g: GoalState) {
    const content = JSON.stringify(g);
    setMessages((p) => p.map((m) => (m.id === rowId ? { ...m, content } : m)));
    await supabase.from("chat_messages").update({ content }).eq("id", rowId);
  }

  async function runGoal(objective: string, attachments: ChatAttachment[] = []) {
    if (!project || busy) return;
    goalStop.current = false;
    void autoName(objective);
    addLocal({ role: "user", content: objective, mode: "goal", attachments });
    await supabase.from("chat_messages").insert({ project_id: id, role: "user", content: objective, mode: "goal", attachments: attachments.map(({ text: _t, ...a }) => a) as never });
    setStreaming("");
    setStreamLabel("Planning your goal…");
    const planText = await generate({ mode: "goal", prompt: objective, attachments }, () => undefined);
    setStreaming(null);
    setStreamLabel(null);
    const plan = parseGoalPlan(planText);
    if (!plan) {
      if (planText) {
        const msg = "I couldn't turn that into a step-by-step plan. Try describing the end result in a sentence or two.";
        addLocal({ role: "assistant", content: msg, mode: "build" });
        await supabase.from("chat_messages").insert({ project_id: id, role: "assistant", content: msg, mode: "build" });
      }
      return;
    }
    const goal: GoalState = { objective, summary: plan.summary, steps: plan.steps.map((s) => ({ ...s, status: "pending" })), finished: false };
    const { data: row, error } = await supabase.from("chat_messages").insert({ project_id: id, role: "assistant", content: JSON.stringify(goal), mode: "goal" }).select("id").single();
    if (error || !row) { toast.error("Couldn't start the goal"); return; }
    setMessages((p) => [...p, { id: row.id, role: "assistant", content: JSON.stringify(goal), mode: "goal", suggestions: [], attachments: [] }]);
    setGoalRunningId(row.id);
    const n = goal.steps.length;
    for (let i = 0; i < n; i++) {
      const step = goal.steps[i];
      if (!step) break;
      if (goalStop.current) { goal.steps.slice(i).forEach((s) => (s.status = "stopped")); break; }
      step.status = "running";
      await saveGoal(row.id, goal);
      const done = goal.steps.slice(0, i).map((s, j) => `${j + 1}. ${s.title}`).join("\n");
      const r = await runAI({
        mode: "build",
        silentUser: true,
        noSuggestions: i < n - 1,
        label: `Step ${i + 1} of ${n} · ${step.title}`,
        ...(i === 0 && attachments.length ? { attachments } : {}),
        prompt: `OVERALL GOAL: ${objective}\n${done ? `ALREADY BUILT:\n${done}\n` : ""}NOW BUILD STEP ${i + 1} OF ${n} — ${step.title}:\n${step.prompt}\nKeep everything from earlier steps working.`,
      });
      if (goalStop.current && !r.built) { goal.steps.slice(i).forEach((s) => (s.status = "stopped")); break; }
      step.status = r.built ? "done" : "failed";
      if (!r.built) break;
    }
    goal.finished = true;
    await saveGoal(row.id, goal);
    setGoalRunningId(null);
    if (goal.steps.every((s) => s.status === "done")) toast.success("Goal complete!");
  }

  async function restore(h: string, note: string) {
    const { error } = await supabase.from("projects").update({ html: h }).eq("id", id);
    if (error) throw new Error("Couldn't restore the app");
    const { error: versionError } = await supabase.from("project_versions").insert({ project_id: id, html: h, prompt: note });
    if (versionError) toast.error("App restored, but the history entry couldn't be saved");
    setHtml(h);
    htmlRef.current = h;
    void refetch();
    qc.invalidateQueries({ queryKey: ["versions", id] });
  }

  async function undo() {
    const { data } = await supabase.from("project_versions").select("html").eq("project_id", id).order("created_at", { ascending: false }).limit(2);
    if (!data || data.length < 2) { toast.info("There's no earlier version to go back to."); return; }
    const previous = data[1];
    if (!previous) return;
    try {
      await restore(previous.html, "Undid the last change");
      toast.success("Went back to the previous version");
    } catch { toast.error("Couldn't restore the previous version"); }
  }

  async function enablePlugin(p: Plugin) {
    const current = project?.plugins ?? [];
    if (!current.includes(p.key)) {
      await supabase.from("projects").update({ plugins: [...current, p.key] }).eq("id", id);
      await refetch();
    }
  }

  async function addPlugin(p: Plugin, details = "") {
    await enablePlugin(p);
    setExtOpen(false);
    if (p.connector) {
      toast.info(`Remember to finish ${p.name} setup`, { description: "Connect the account and pick where data goes in the dashboard.", action: { label: "Set up", onClick: () => navigate({ to: "/dashboard/$id", params: { id }, search: { tab: "integrations" } }) } });
    }
    await runAI({ mode: "build", display: `/plugin:${p.key}${details ? ` ${details}` : ""}`, prompt: `Add the ${p.name} plugin to the app and use it where it clearly helps users (${p.description}).${details ? ` Details: ${details}` : ""}` });
  }

  async function handleSubmit(text: string, attachments: ChatAttachment[]) {
    if (busy || !project) return;
    const parsed = parseCommand(text);
    if (!parsed) {
      setInput("");
      if (mode === "goal") return runGoal(text, attachments);
      void runAI({ prompt: text, mode, attachments });
      return;
    }
    if (parsed.kind === "unknown") { toast.error(`Unknown command ${parsed.raw}`, { description: "Type /help to see every command." }); return; }
    const { name: cmd, param, arg } = parsed;
    const needArg = (example: string) => { setInput(`/${cmd}${param ? `:${param}` : ""} `); toast.info(`Add what you want after /${cmd}`, { description: example }); };
    setInput("");
    switch (cmd) {
      case "goal": return arg ? runGoal(arg, attachments) : needArg("e.g. /goal a booking site with payments and email reminders");
      case "plan": return arg ? void runAI({ mode: "discuss", kind: "plan", display: text, attachments, prompt: `Create a clear, numbered, step-by-step build plan for: ${arg}\nKeep each step one or two lines. Mention which plugins (cloud database, uploads, Slack, Google Sheets, Gmail, Calendar…) would help.` }) : needArg("e.g. /plan a CRM for my bakery");
      case "build": return arg ? void runAI({ mode: "build", prompt: arg, display: text, attachments }) : needArg("e.g. /build add a dark mode toggle");
      case "discuss": return arg ? void runAI({ mode: "discuss", prompt: arg, display: text, attachments }) : needArg("e.g. /discuss how should pricing work?");
      case "fix": {
        const errs = runtimeErrors;
        setRuntimeErrors([]);
        return void runAI({
          mode: "build", display: text, attachments, errors: errs,
          prompt: arg ? `Fix this problem: ${arg}` : errs.length ? "Fix every runtime error listed and make sure all interactions still work." : "Review the app carefully for bugs, broken buttons, console errors and mobile layout issues, then fix them.",
        });
      }
      case "skill": {
        if (!param) { setExtTab("skills"); setExtOpen(true); return; }
        const s = skillIndex.find((x) => x.cmd === param);
        if (!s) { toast.error(`No skill called “${param}”`, { description: "Open Skills & plugins to see what's available." }); return; }
        if (!arg) return needArg(`e.g. /skill:${param} redesign the sign-up form`);
        return void runAI({ mode: mode === "discuss" ? "discuss" : "build", prompt: arg, display: text, attachments, skillRefs: [s.ref] });
      }
      case "plugin": {
        if (!param) { setExtTab("plugins"); setExtOpen(true); return; }
        const p = pluginByKey(param);
        if (!p) { toast.error(`No plugin called “${param}”`); return; }
        return void addPlugin(p, arg);
      }
      case "undo": return void undo();
      case "history": return setHistoryOpen(true);
      case "style": return setStyleOpen(true);
      case "publish": return html ? setPublishOpen(true) : void toast.info("Build something first, then publish it.");
      case "code": setView("code"); setMobileTab("preview"); return;
      case "preview": setView("preview"); setMobileTab("preview"); return;
      case "connect": return void navigate({ to: "/dashboard/$id", params: { id }, search: { tab: "integrations" } });
      case "extensions": setExtTab("plugins"); setExtOpen(true); return;
      case "clear": return setClearOpen(true);
      case "help": addLocal({ role: "assistant", content: "", mode: "help" }); return;
    }
  }

  async function clearChat() {
    const { error } = await supabase.from("chat_messages").delete().eq("project_id", id);
    if (error) { toast.error("Couldn't clear the chat"); return; }
    setMessages([]);
    qc.invalidateQueries({ queryKey: ["messages", id] });
    toast.success("Chat cleared — your app and versions are untouched");
  }

  async function saveStyle(s: AppStyle) {
    const { error } = await supabase.from("projects").update({ style: s }).eq("id", id);
    if (error) { toast.error("Couldn't save your style"); return false; }
    refetch();
    toast.success("Style saved");
    return true;
  }

  async function saveName() {
    if (project && name.trim() && name !== project.name) {
      await supabase.from("projects").update({ name: name.trim() }).eq("id", id);
      refetch();
    }
  }

  const live = project?.published && project.visibility === "public";
  const streamInfo = streaming !== null ? describeStream(streaming) : null;
  const extCount = (project?.plugins.length ?? 0) + (project?.skills.length ?? 0);

  return (
    <div className="flex h-dvh flex-col bg-background">
      <header className="flex h-14 shrink-0 items-center gap-2 border-b border-border px-3">
        <Link to="/projects" aria-label="Back" className="rounded-full p-2 text-muted-foreground hover:bg-surface hover:text-foreground"><ArrowLeft className="size-4" /></Link>
        <LogoMark className="size-6" />
        <input value={name} onChange={(e) => setName(e.target.value)} onBlur={saveName} aria-label="App name" className="w-28 truncate rounded-md bg-transparent px-2 py-1 font-display font-semibold outline-none hover:bg-surface focus:bg-surface sm:w-56" />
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
            <button onClick={() => { setView("preview"); setReloadKey((k) => k + 1); }} disabled={!html} aria-label="Reload preview" title="Reload preview" className="rounded-full p-1.5 text-muted-foreground hover:text-foreground disabled:opacity-40"><RefreshCw className="size-3.5" /></button>
          </div>
          <button onClick={() => { setExtTab("plugins"); setExtOpen(true); }} aria-label="Skills and plugins" title="Skills & plugins" className="relative rounded-full p-2 text-muted-foreground hover:bg-surface hover:text-foreground">
            <Puzzle className="size-4" />
            {extCount > 0 && <span className="absolute right-0.5 top-0.5 flex size-4 items-center justify-center rounded-full bg-primary text-[9px] font-bold text-primary-foreground">{extCount}</span>}
          </button>
          <IconBtn label="Style" onClick={() => setStyleOpen(true)}><Palette /></IconBtn>
          <IconBtn label="History" onClick={() => setHistoryOpen(true)}><History /></IconBtn>
          <Link to="/dashboard/$id" params={{ id }} search={{}} aria-label="Dashboard" className="rounded-full p-2 text-muted-foreground hover:bg-surface hover:text-foreground"><Settings2 className="size-4" /></Link>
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
        <aside className={`${mobileTab === "chat" ? "flex" : "hidden"} w-full flex-col border-r border-border md:flex md:w-[420px] md:shrink-0`}>
          <div ref={scrollRef} className="flex-1 space-y-5 overflow-y-auto p-4">
            {messages.length === 0 && streaming === null && (
              <div className="mt-10 text-center">
                <LogoMark className="mx-auto size-10" />
                <h2 className="mt-4 text-xl font-semibold">Describe your app</h2>
                <p className="mt-2 text-sm text-muted-foreground">Who is it for, what should it do, how should it feel? Type <span className="font-mono text-primary">/</span> for commands.</p>
                <div className="mt-6 space-y-2">
                  {[
                    ["A booking app for a dog groomer with a calendar and reminders", "build"],
                    ["/goal A client portal where customers upload files and I get a Slack alert", "cmd"],
                    ["/plan A team wiki with search and categories", "cmd"],
                  ].map(([s, k]) => (
                    <button key={s} onClick={() => (k === "cmd" ? handleSubmit(s!, []) : runAI({ prompt: s!, mode: "build" }))} className="block w-full rounded-xl border border-border px-4 py-3 text-left text-sm text-muted-foreground transition hover:border-primary hover:text-foreground">{s}</button>
                  ))}
                </div>
              </div>
            )}
            {messages.map((m, i) => (
              <ChatMessage
                key={m.id}
                m={m}
                last={i === messages.length - 1}
                busy={busy}
                goalRunning={goalRunningId === m.id}
                onSuggestion={(s) => void runAI({ prompt: s, mode: "build" })}
                onBuildPlan={(plan) => void runGoal(`Build this plan:\n${plan}`)}
                onStopGoal={() => { goalStop.current = true; abortRef.current?.abort(); }}
                onCommand={(c) => { setInput(c); taRef.current?.focus(); }}
              />
            ))}
            {streamInfo && (
              <div className="flex gap-3">
                <LogoMark className="mt-0.5 size-6 shrink-0 animate-pulse" />
                <div className="min-w-0 flex-1 text-sm">
                  {streamLabel && <p className="mb-1 text-xs font-medium text-primary">{streamLabel}</p>}
                  {streamLabel === "Planning your goal…" ? <span className="text-muted-foreground">Breaking it into steps…</span> : streamInfo.text ? <div className="whitespace-pre-wrap leading-relaxed">{streamInfo.text}</div> : <span className="text-muted-foreground">Thinking…</span>}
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
            {runtimeErrors.length > 0 && !busy && (
              <div className="mb-2 flex items-center gap-2 rounded-xl border border-warning/40 bg-warning/10 px-3 py-2 text-xs">
                <TriangleAlert className="size-3.5 shrink-0 text-warning" />
                <span className="min-w-0 flex-1 truncate" title={runtimeErrors.join("\n")}>{runtimeErrors.length} error{runtimeErrors.length > 1 ? "s" : ""} in the preview: {runtimeErrors[0]}</span>
                <button onClick={() => handleSubmit("/fix", [])} className="shrink-0 font-medium text-primary">Fix with AI</button>
                <button onClick={() => setRuntimeErrors([])} aria-label="Dismiss errors" className="shrink-0 text-muted-foreground hover:text-foreground"><X className="size-3.5" /></button>
              </div>
            )}
            <Composer
              projectId={id}
              value={input}
              onChange={setInput}
              mode={mode}
              onModeChange={setMode}
              busy={busy}
              onStop={() => { goalStop.current = true; abortRef.current?.abort(); }}
              onSubmit={(t, a) => void handleSubmit(t, a)}
              menuExtras={menuExtras}
              textareaRef={taRef}
            />
          </div>
        </aside>

        <section className={`${mobileTab === "preview" ? "flex" : "hidden"} min-w-0 flex-1 flex-col bg-surface/40 md:flex`}>
          {view === "code" && html ? (
            <pre className="flex-1 overflow-auto p-5 font-mono text-xs leading-5 text-muted-foreground">{html}</pre>
          ) : html ? (
            <div className="flex flex-1 justify-center overflow-auto p-0 lg:p-4">
              <div className="h-full overflow-hidden bg-foreground transition-all lg:rounded-xl lg:border lg:border-border lg:shadow-card" style={{ width: DEVICES[device], maxWidth: "100%" }}>
                <iframe ref={frameRef} key={`${html.length}-${reloadKey}`} title="App preview" srcDoc={sandboxHtml(html, id)} sandbox="allow-scripts allow-forms allow-modals allow-popups allow-downloads" className="h-full w-full border-0" />
              </div>
            </div>
          ) : (
            <div className="flex flex-1 flex-col items-center justify-center bg-ocean p-8 text-center">
              {busy ? (
                <>
                  <div className="size-16 animate-spin rounded-full border-2 border-primary border-t-transparent" />
                  <p className="mt-6 font-display text-xl font-semibold">{streamLabel ?? "Building your app…"}</p>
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

      <Sheet open={extOpen} onOpenChange={setExtOpen}>
        <SheetContent className="overflow-y-auto sm:max-w-md">
          <SheetHeader><SheetTitle>Skills & plugins</SheetTitle></SheetHeader>
          {project && <ExtensionsPanel project={project} tab={extTab} onTab={setExtTab} onChange={() => { void refetch(); qc.invalidateQueries({ queryKey: ["project-integrations", id] }); }} onAddPlugin={(p) => void addPlugin(p)} />}
        </SheetContent>
      </Sheet>

      <Sheet open={styleOpen} onOpenChange={setStyleOpen}>
        <SheetContent className="overflow-y-auto">
          <SheetHeader><SheetTitle>Design your app</SheetTitle></SheetHeader>
          <div className="px-4 pb-6">
            {project && (
              <StylePanel
                key={JSON.stringify(style)}
                projectId={id}
                value={style}
                onSave={saveStyle}
                onApply={async (s) => { if (!(await saveStyle(s))) return; setStyleOpen(false); void runAI({ prompt: "Restyle the app using my updated style settings (colors, font, layout and reference image). Keep all functionality.", mode: "build", styleOverride: s }); }}
              />
            )}
          </div>
        </SheetContent>
      </Sheet>

      <Sheet open={historyOpen} onOpenChange={setHistoryOpen}>
        <SheetContent className="overflow-y-auto">
          <SheetHeader><SheetTitle>Version history</SheetTitle></SheetHeader>
          <Versions projectId={id} onRestore={async (h) => { try { await restore(h, "Restored an earlier version"); setHistoryOpen(false); toast.success("Version restored"); } catch { toast.error("Couldn't restore the version"); } }} />
        </SheetContent>
      </Sheet>

      <AlertDialog open={clearOpen} onOpenChange={setClearOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Clear the chat?</AlertDialogTitle>
            <AlertDialogDescription>Every message in this conversation is removed. Your app, its versions and its data stay exactly as they are.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={() => void clearChat()}>Clear chat</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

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
  return { text: s.slice(0, idx).trim(), coding: !after, lines: lines.length, tail: lines.slice(-6).join("\n") };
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
    const { error } = await supabase.from("projects").update({ published: v, visibility: v ? "public" : "private" }).eq("id", project.id);
    if (error) { toast.error("Couldn't change app access"); return; }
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
              <Button size="sm" variant="ghost" aria-label="Copy app link" onClick={async () => { try { await navigator.clipboard.writeText(url); toast.success("Link copied"); } catch { toast.error("Couldn't copy the link"); } }}><Copy /></Button>
              <Button size="sm" variant="ghost" asChild><a href={url} target="_blank" rel="noreferrer"><ExternalLink /></a></Button>
            </div>
            <label className="flex items-center justify-between rounded-xl border border-border p-3 text-sm">
              Public — anyone with the link can use it
              <Switch checked={live} onCheckedChange={toggle} />
            </label>
             <p className="text-xs text-muted-foreground">New saved builds go live automatically. Manage team access and analytics in the dashboard.</p>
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
