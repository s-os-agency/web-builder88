import { Ban, CircleCheck, CircleDashed, CircleX, FileText, Hammer, ListChecks, Loader2, Square, Target } from "lucide-react";
import { LogoMark } from "@/components/b88/logo";
import { Progress } from "@/components/ui/progress";
import { COMMANDS, goalProgress, type GoalState } from "@/lib/commands";
import { fileUrl, type ChatAttachment } from "@/lib/uploads";

export type Msg = { id: string; role: string; content: string; mode: string; suggestions: string[]; attachments: ChatAttachment[] };

export function parseGoal(content: string): GoalState | null {
  try {
    const g = JSON.parse(content) as GoalState;
    return Array.isArray(g.steps) ? g : null;
  } catch {
    return null;
  }
}

export function ChatMessage(props: {
  m: Msg;
  last: boolean;
  busy: boolean;
  goalRunning: boolean;
  onSuggestion: (s: string) => void;
  onBuildPlan: (plan: string) => void;
  onStopGoal: () => void;
  onCommand: (cmd: string) => void;
}) {
  const { m } = props;
  if (m.role === "user") {
    return (
      <div className="ml-auto flex max-w-[85%] flex-col items-end gap-1.5">
        {m.attachments.length > 0 && <Attachments items={m.attachments} />}
        <div className="rounded-2xl rounded-br-md bg-primary px-4 py-2.5 text-sm text-primary-foreground">
          {m.mode === "goal" && <span className="mb-0.5 flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wider opacity-80"><Target className="size-3" />Goal</span>}
          <span className="whitespace-pre-wrap">{m.content}</span>
        </div>
      </div>
    );
  }
  if (m.mode === "goal") {
    const g = parseGoal(m.content);
    if (!g) return null;
    return <GoalCard goal={g} running={props.goalRunning} onStop={props.onStopGoal} />;
  }
  if (m.mode === "help") return <CommandHelp onCommand={props.onCommand} />;
  return (
    <div className="flex gap-3">
      <LogoMark className="mt-0.5 size-6 shrink-0" />
      <div className="min-w-0 flex-1">
        {(m.mode === "discuss" || m.mode === "plan") && (
          <span className="mb-1 inline-block rounded bg-surface-2 px-1.5 text-[10px] uppercase tracking-wider text-muted-foreground">{m.mode === "plan" ? "Plan" : "Discuss"}</span>
        )}
        <RichText text={m.content} />
        {m.mode === "plan" && !props.busy && (
          <button onClick={() => props.onBuildPlan(m.content)} className="mt-3 flex items-center gap-2 rounded-lg bg-primary/10 px-3 py-2 text-xs font-medium text-primary transition hover:bg-primary/20">
            <ListChecks className="size-3.5" /> Build this plan step by step
          </button>
        )}
        {props.last && m.suggestions.length > 0 && !props.busy && (
          <div className="mt-3 flex flex-col gap-1.5">
            {m.suggestions.map((s) => (
              <button key={s} onClick={() => props.onSuggestion(s)} className="flex items-center gap-2 rounded-lg border border-border px-3 py-2 text-left text-xs text-muted-foreground transition hover:border-primary hover:text-foreground">
                <Hammer className="size-3 shrink-0 text-primary" />{s}
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

function Attachments({ items }: { items: ChatAttachment[] }) {
  return (
    <div className="flex flex-wrap justify-end gap-1.5">
      {items.map((a) =>
        a.kind === "image" ? (
          <a key={a.path} href={fileUrl(a.path)} target="_blank" rel="noreferrer"><img src={fileUrl(a.path)} alt={a.name} className="size-20 rounded-xl border border-border object-cover" /></a>
        ) : (
          <a key={a.path} href={fileUrl(a.path)} target="_blank" rel="noreferrer" className="flex items-center gap-1.5 rounded-xl border border-border bg-surface px-2.5 py-1.5 text-xs"><FileText className="size-3.5 text-muted-foreground" />{a.name}</a>
        ),
      )}
    </div>
  );
}

const STATUS_ICON = {
  pending: <CircleDashed className="size-4 text-muted-foreground" />,
  running: <Loader2 className="size-4 animate-spin text-primary" />,
  done: <CircleCheck className="size-4 text-primary" />,
  failed: <CircleX className="size-4 text-destructive" />,
  stopped: <Ban className="size-4 text-muted-foreground" />,
};

export function GoalCard({ goal, running, onStop }: { goal: GoalState; running: boolean; onStop: () => void }) {
  const pct = goalProgress(goal);
  const failed = goal.steps.some((s) => s.status === "failed");
  const stopped = goal.steps.some((s) => s.status === "stopped");
  return (
    <div className="rounded-2xl border border-primary/30 bg-surface p-4 shadow-glow">
      <div className="flex items-start gap-3">
        <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-primary/15"><Target className="size-4 text-primary" /></span>
        <div className="min-w-0 flex-1">
          <p className="text-xs font-semibold uppercase tracking-wider text-primary">Goal</p>
          <p className="mt-0.5 text-sm font-medium">{goal.objective}</p>
          {goal.summary && <p className="mt-1 text-xs text-muted-foreground">{goal.summary}</p>}
        </div>
        {running && !goal.finished && (
          <button onClick={onStop} className="flex items-center gap-1 rounded-full border border-border px-2.5 py-1 text-xs text-muted-foreground hover:text-foreground"><Square className="size-3" />Stop</button>
        )}
      </div>
      <div className="mt-4 flex items-center gap-3">
        <Progress value={pct} className="h-1.5" />
        <span className="text-xs tabular-nums text-muted-foreground">{pct}%</span>
      </div>
      <ol className="mt-4 space-y-2.5">
        {goal.steps.map((s, i) => (
          <li key={i} className="flex gap-2.5 text-sm">
            <span className="mt-0.5">{STATUS_ICON[s.status]}</span>
            <span className={s.status === "pending" || s.status === "stopped" ? "text-muted-foreground" : ""}>{s.title}</span>
          </li>
        ))}
      </ol>
      {goal.finished && (
        <p className={`mt-4 text-xs ${failed ? "text-destructive" : "text-muted-foreground"}`}>
          {failed ? "A step didn't finish. Ask Builder88 to continue or try again." : stopped ? "Stopped. Everything built so far is saved." : "Goal complete — every step is built and saved as a version."}
        </p>
      )}
    </div>
  );
}

function CommandHelp({ onCommand }: { onCommand: (cmd: string) => void }) {
  const groups = ["AI", "App", "Workspace"] as const;
  return (
    <div className="rounded-2xl border border-border bg-surface p-4">
      <p className="font-display text-sm font-semibold">Commands</p>
      <p className="mt-1 text-xs text-muted-foreground">Type / in the chat box to use them. Click one to start.</p>
      {groups.map((g) => (
        <div key={g} className="mt-4">
          <p className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">{g}</p>
          <ul className="mt-1.5 space-y-1">
            {COMMANDS.filter((c) => c.group === g).map((c) => (
              <li key={c.name}>
                <button onClick={() => onCommand(`/${c.name}${c.hint ? (c.param ? ":" : " ") : ""}`)} className="flex w-full items-baseline gap-2 rounded-lg px-2 py-1 text-left text-xs hover:bg-surface-2">
                  <span className="font-mono font-medium text-primary">/{c.name}</span>
                  {c.hint && <span className="font-mono text-muted-foreground">{c.hint}</span>}
                  <span className="ml-auto text-right text-muted-foreground">{c.description}</span>
                </button>
              </li>
            ))}
          </ul>
        </div>
      ))}
    </div>
  );
}

/** Renders **bold** and `code` from AI replies without injecting HTML. */
function RichText({ text }: { text: string }) {
  const parts = text.split(/(\*\*[^*\n]+\*\*|`[^`\n]+`)/g);
  return (
    <div className="whitespace-pre-wrap text-sm leading-relaxed">
      {parts.map((p, i) =>
        p.startsWith("**") && p.endsWith("**") && p.length > 4 ? <strong key={i} className="font-semibold">{p.slice(2, -2)}</strong>
        : p.startsWith("`") && p.endsWith("`") && p.length > 2 ? <code key={i} className="rounded bg-surface-2 px-1 font-mono text-[0.85em]">{p.slice(1, -1)}</code>
        : p,
      )}
    </div>
  );
}
