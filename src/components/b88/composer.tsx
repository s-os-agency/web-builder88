import { useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import { ArrowUp, FileText, Hammer, Lightbulb, ListChecks, Loader2, Paperclip, Slash, Sparkles, Square, Target, X } from "lucide-react";
import { BUILDER_MODEL_OPTIONS, normalizeBuilderModel, useBuilderModelChoice } from "@/lib/builder-models";
import { commandMenu, type MenuItem, type StartMode } from "@/lib/commands";
import { classifyFile, fileUrl, uploadAsset, type ChatAttachment } from "@/lib/uploads";
import { formatBytes } from "@/lib/files";

export type ComposerMode = StartMode;

type Pending = { id: string; name: string; kind: ChatAttachment["kind"]; preview?: string; done?: ChatAttachment; error?: string };

const PLACEHOLDER: Record<ComposerMode, string> = {
  build: "Ask Builder88 to build or change something… (type / for commands)",
  plan: "Describe an idea — Builder88 writes a step-by-step plan first",
  discuss: "Brainstorm ideas, ask questions…",
  goal: "Describe a bigger goal — Builder88 plans it and builds it step by step",
};

/** Lead-in for the example ideas typed out on the start pages. */
const LEAD: Record<ComposerMode, string> = { build: "Build me ", plan: "Plan ", discuss: "Let's talk about ", goal: "My goal: " };

export function Composer(props: {
  /** The app files attach to; a function creates the app the first time it is needed. */
  projectId: string | (() => Promise<string>);
  autoFocus?: boolean;
  /** Example ideas typed into the empty box until the visitor taps it. */
  ideas?: string[];
  /** Limit the command menu to these groups (start pages have no app yet). */
  commandGroups?: string[];
  value: string;
  onChange: (v: string) => void;
  mode: ComposerMode;
  onModeChange: (m: ComposerMode) => void;
  busy: boolean;
  onStop: () => void;
  onSubmit: (text: string, attachments: ChatAttachment[]) => void;
  menuExtras: MenuItem[];
  textareaRef: React.RefObject<HTMLTextAreaElement | null>;
}) {
  const { value, onChange, mode, busy } = props;
  const [modelChoice, setModelChoice] = useBuilderModelChoice();
  const [pending, setPending] = useState<Pending[]>([]);
  const [active, setActive] = useState(0);
  const [menuClosed, setMenuClosed] = useState(false);
  const [dragging, setDragging] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const groups = props.commandGroups;
  const items = useMemo(() => (menuClosed ? [] : commandMenu(value, props.menuExtras).filter((i) => !groups || groups.includes(i.group))), [value, props.menuExtras, menuClosed, groups]);
  const ideas = props.ideas;
  const [focused, setFocused] = useState(false);
  const [motion, setMotion] = useState(false);
  const [idea, setIdea] = useState(0);
  const [typed, setTyped] = useState("");
  useEffect(() => { setMotion(!window.matchMedia("(prefers-reduced-motion: reduce)").matches); }, []);
  const animate = !!ideas?.length && motion && !focused && !value;
  useEffect(() => {
    if (!animate || !ideas) return;
    const target = ideas[idea] ?? "";
    if (typed.length < target.length) {
      const t = setTimeout(() => setTyped(target.slice(0, typed.length + 1)), 40);
      return () => clearTimeout(t);
    }
    const t = setTimeout(() => { setTyped(""); setIdea((idea + 1) % ideas.length); }, 2200);
    return () => clearTimeout(t);
  }, [animate, ideas, typed, idea]);
  useEffect(() => { setActive(0); }, [value]);
  useEffect(() => { if (!value.startsWith("/")) setMenuClosed(false); }, [value]);

  const uploading = pending.some((p) => !p.done && !p.error);

  async function addFiles(list: FileList | File[]) {
    const files = Array.from(list).slice(0, 6 - pending.length);
    if (!files.length) { toast.error("You can attach up to 6 files."); return; }
    let projectId: string;
    try { projectId = typeof props.projectId === "string" ? props.projectId : await props.projectId(); }
    catch (e) { toast.error(e instanceof Error ? e.message : "Could not attach files"); return; }
    for (const f of files) {
      const id = crypto.randomUUID();
      const kind = classifyFile(f);
      setPending((p) => [...p, { id, name: f.name, kind, ...(kind === "image" ? { preview: URL.createObjectURL(f) } : {}) }]);
      uploadAsset(projectId, f)
        .then((done) => setPending((p) => p.map((x) => (x.id === id ? { ...x, done } : x))))
        .catch((e: Error) => { setPending((p) => p.map((x) => (x.id === id ? { ...x, error: e.message } : x))); toast.error(e.message); });
    }
  }

  function remove(id: string) {
    setPending((p) => {
      const x = p.find((i) => i.id === id);
      if (x?.preview) URL.revokeObjectURL(x.preview);
      return p.filter((i) => i.id !== id);
    });
  }

  function submit(text = value) {
    if (busy || uploading) return;
    const atts = pending.map((p) => p.done).filter((x): x is ChatAttachment => !!x);
    if (!text.trim() && !atts.length) return;
    props.onSubmit(text.trim() || "Use the attached files in the app.", atts);
    pending.forEach((p) => p.preview && URL.revokeObjectURL(p.preview));
    setPending([]);
  }

  function pick(item: MenuItem) {
    if (item.insert.endsWith(" ")) {
      onChange(item.insert);
      props.textareaRef.current?.focus();
    } else {
      onChange("");
      submit(item.insert);
    }
  }

  return (
    <div
      className="relative"
      onDragOver={(e) => { if (e.dataTransfer.types.includes("Files")) { e.preventDefault(); setDragging(true); } }}
      onDragLeave={() => setDragging(false)}
      onDrop={(e) => { e.preventDefault(); setDragging(false); if (e.dataTransfer.files.length) addFiles(e.dataTransfer.files); }}
    >
      {items.length > 0 && (
        <div role="listbox" aria-label="Commands" className="absolute bottom-full left-0 right-0 z-20 mb-2 max-h-72 overflow-y-auto rounded-2xl border border-border bg-popover p-1.5 shadow-card">
          {items.map((it, i) => (
            <button
              key={it.label}
              role="option"
              aria-selected={i === active}
              onMouseEnter={() => setActive(i)}
              onMouseDown={(e) => { e.preventDefault(); pick(it); }}
              className={`flex w-full items-baseline gap-2 rounded-xl px-3 py-2 text-left text-sm ${i === active ? "bg-surface-2" : ""}`}
            >
              <span className="font-mono font-medium text-primary">{it.label}</span>
              {it.hint && <span className="font-mono text-xs text-muted-foreground">{it.hint}</span>}
              <span className="ml-auto truncate pl-3 text-xs text-muted-foreground">{it.description}</span>
            </button>
          ))}
        </div>
      )}

      <div className={`@container rounded-2xl border bg-surface p-2 transition focus-within:border-primary/60 ${dragging ? "border-primary bg-primary/5" : "border-border"}`}>
        {pending.length > 0 && (
          <div className="mb-2 flex flex-wrap gap-2 px-1">
            {pending.map((p) => (
              <div key={p.id} className={`relative flex items-center gap-2 rounded-xl border bg-background py-1 pl-1 pr-7 text-xs ${p.error ? "border-destructive" : "border-border"}`}>
                {p.preview || p.done?.kind === "image" ? (
                  <img src={p.preview ?? fileUrl(p.done!.path)} alt="" className="size-9 rounded-lg object-cover" />
                ) : (
                  <span className="flex size-9 items-center justify-center rounded-lg bg-surface-2"><FileText className="size-4 text-muted-foreground" /></span>
                )}
                <span className="max-w-[120px]">
                  <span className="block truncate font-medium">{p.name}</span>
                  <span className="text-muted-foreground">{p.error ? "Failed" : p.done ? formatBytes(p.done.size) : "Uploading…"}</span>
                </span>
                {!p.done && !p.error && <Loader2 className="size-3.5 animate-spin text-primary" />}
                <button onClick={() => remove(p.id)} aria-label={`Remove ${p.name}`} className="absolute right-1 top-1 rounded-full p-0.5 text-muted-foreground hover:bg-surface-2 hover:text-foreground"><X className="size-3.5" /></button>
              </div>
            ))}
          </div>
        )}
        <textarea
          ref={props.textareaRef}
          autoFocus={props.autoFocus ?? true}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          onPaste={(e) => { const files = Array.from(e.clipboardData.files); if (files.length) { e.preventDefault(); addFiles(files); } }}
          onKeyDown={(e) => {
            if (items.length) {
              if (e.key === "ArrowDown") { e.preventDefault(); setActive((a) => (a + 1) % items.length); return; }
              if (e.key === "ArrowUp") { e.preventDefault(); setActive((a) => (a - 1 + items.length) % items.length); return; }
              if (e.key === "Tab" || (e.key === "Enter" && !e.shiftKey)) { e.preventDefault(); const it = items[active]; if (it) pick(it); return; }
              if (e.key === "Escape") { e.preventDefault(); setMenuClosed(true); return; }
            }
            if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); submit(); }
          }}
          rows={2}
          aria-label="Message Builder88"
          placeholder={animate ? `${LEAD[mode]}${typed}` : PLACEHOLDER[mode]}
          className="w-full resize-none bg-transparent px-2 py-1 text-sm outline-none placeholder:text-muted-foreground"
        />
        <div className="flex flex-wrap items-center gap-1">
          <div role="group" aria-label="Chat mode" className="flex rounded-full bg-background p-0.5 text-xs">
            <ModeBtn on={mode === "build"} onClick={() => props.onModeChange("build")} icon={<Hammer className="size-3" />} label="Build" />
            <ModeBtn on={mode === "plan"} onClick={() => props.onModeChange("plan")} icon={<ListChecks className="size-3" />} label="Plan" />
            <ModeBtn on={mode === "discuss"} onClick={() => props.onModeChange("discuss")} icon={<Lightbulb className="size-3" />} label="Discuss" />
            <ModeBtn on={mode === "goal"} onClick={() => props.onModeChange("goal")} icon={<Target className="size-3" />} label="Goal" />
          </div>
          <button onClick={() => fileRef.current?.click()} aria-label="Attach files" title="Attach images or files" className="ml-1 rounded-full p-1.5 text-muted-foreground hover:bg-background hover:text-foreground"><Paperclip className="size-4" /></button>
          <button onClick={() => { onChange("/"); setMenuClosed(false); props.textareaRef.current?.focus(); }} aria-label="Commands" title="Commands" className="rounded-full p-1.5 text-muted-foreground hover:bg-background hover:text-foreground"><Slash className="size-4" /></button>
          <input ref={fileRef} type="file" multiple className="hidden" onChange={(e) => { if (e.target.files) addFiles(e.target.files); e.target.value = ""; }} />
          <label title={BUILDER_MODEL_OPTIONS.find((o) => o.value === modelChoice)?.description} className="ml-1 flex items-center gap-1 rounded-full border border-border bg-background px-2 py-1.5 text-xs text-muted-foreground">
            <Sparkles className="size-3 shrink-0 text-primary" />
            <span className="sr-only">AI model</span>
            <select
              aria-label="AI model"
              value={modelChoice}
              disabled={busy}
              onChange={(e) => setModelChoice(normalizeBuilderModel(e.target.value))}
              className="max-w-[84px] cursor-pointer truncate bg-transparent text-foreground outline-none disabled:cursor-not-allowed disabled:opacity-60"
            >
              {BUILDER_MODEL_OPTIONS.map((o) => (
                <option key={o.value} value={o.value} title={o.description} className="bg-background text-foreground">{o.shortLabel}</option>
              ))}
            </select>
          </label>
          <div className="ml-auto">
            {busy ? (
              <button onClick={props.onStop} aria-label="Stop" className="flex size-8 items-center justify-center rounded-full bg-surface-2"><Square className="size-3.5" /></button>
            ) : (
              <button onClick={() => submit()} disabled={uploading || (!value.trim() && !pending.some((p) => p.done))} aria-label="Send" className="flex size-8 items-center justify-center rounded-full bg-gradient-primary text-primary-foreground disabled:opacity-40">
                {uploading ? <Loader2 className="size-4 animate-spin" /> : <ArrowUp className="size-4" />}
              </button>
            )}
          </div>
        </div>
      </div>
      {dragging && <div className="pointer-events-none absolute inset-0 flex items-center justify-center rounded-2xl text-sm font-medium text-primary">Drop files to attach</div>}
    </div>
  );
}

function ModeBtn({ on, onClick, icon, label }: { on: boolean; onClick: () => void; icon: React.ReactNode; label: string }) {
  return (
    <button type="button" onClick={onClick} aria-pressed={on} aria-label={label} title={label} className={`flex items-center gap-1 rounded-full px-2.5 py-1.5 ${on ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground"}`}>
      {icon}<span className={on ? "" : "hidden @md:inline"}>{label}</span>
    </button>
  );
}
