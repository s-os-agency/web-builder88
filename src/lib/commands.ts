/**
 * Slash commands for the builder chat ("/goal", "/fix", "/skill:name" …).
 * Pure helpers so parsing and filtering stay testable.
 */
export type CommandName =
  | "goal" | "plan" | "build" | "discuss" | "fix" | "skill" | "plugin"
  | "undo" | "history" | "style" | "publish" | "code" | "preview"
  | "connect" | "extensions" | "clear" | "help";

export type StartMode = "build" | "plan" | "discuss" | "goal";

/** Carry the first-page selection through navigation to the existing command handler. */
export function firstPrompt(text: string, mode: StartMode): string {
  const prompt = text.trim();
  if (!prompt || prompt.startsWith("/") || mode === "build") return prompt;
  return `/${mode} ${prompt}`;
}

export type CommandDef = {
  name: CommandName;
  hint?: string;
  description: string;
  group: "AI" | "App" | "Workspace";
  /** Requires text after the command. */
  needsArg?: boolean;
  /** Uses a ":param" (skill or plugin name). */
  param?: boolean;
};

export const COMMANDS: CommandDef[] = [
  { name: "goal", hint: "<what you want>", description: "Plan a bigger goal and build it step by step, automatically", group: "AI", needsArg: true },
  { name: "plan", hint: "<idea>", description: "Get a step-by-step plan without changing the app", group: "AI", needsArg: true },
  { name: "build", hint: "<change>", description: "Make a change right away (Build mode)", group: "AI", needsArg: true },
  { name: "discuss", hint: "<question>", description: "Brainstorm without touching the app", group: "AI", needsArg: true },
  { name: "fix", hint: "[what's wrong]", description: "Find and fix errors in the preview", group: "AI" },
  { name: "skill", hint: ":name <request>", description: "Use one skill for this request", group: "AI", param: true },
  { name: "plugin", hint: ":name", description: "Turn on a plugin and add it to the app", group: "AI", param: true },
  { name: "undo", description: "Go back to the previous version", group: "App" },
  { name: "history", description: "Open version history", group: "App" },
  { name: "style", description: "Open the design panel", group: "App" },
  { name: "publish", description: "Publish or share your app", group: "App" },
  { name: "code", description: "Show the code", group: "App" },
  { name: "preview", description: "Show the live preview", group: "App" },
  { name: "connect", description: "Connect Slack, Google Sheets, Gmail or Calendar", group: "Workspace" },
  { name: "extensions", description: "Manage skills and plugins for this app", group: "Workspace" },
  { name: "clear", description: "Clear the chat (your app stays)", group: "Workspace" },
  { name: "help", description: "List every command", group: "Workspace" },
];

export type ParsedCommand =
  | { kind: "command"; name: CommandName; param: string | null; arg: string }
  | { kind: "unknown"; raw: string };

const RE = /^\/([a-z]+)(?::([a-z0-9_-]+))?(?:\s+([\s\S]*))?$/i;

/** Returns null for plain messages. */
export function parseCommand(input: string): ParsedCommand | null {
  const text = input.trim();
  if (!text.startsWith("/")) return null;
  const m = text.match(RE);
  if (!m) return { kind: "unknown", raw: text.split(/\s/)[0] ?? text };
  const name = (m[1] ?? "").toLowerCase();
  const def = COMMANDS.find((c) => c.name === name);
  if (!def) return { kind: "unknown", raw: `/${name}` };
  return { kind: "command", name: def.name, param: m[2] ? m[2].toLowerCase() : null, arg: (m[3] ?? "").trim() };
}

export type MenuItem = { insert: string; label: string; hint?: string; description: string; group: string };

/** Menu entries shown while typing a command; `extras` adds /skill:x and /plugin:x entries. */
export function commandMenu(query: string, extras: MenuItem[] = []): MenuItem[] {
  if (!query.startsWith("/") || /\s/.test(query)) return [];
  const q = query.slice(1).toLowerCase();
  const base: MenuItem[] = COMMANDS.filter((c) => !c.param).map((c) => ({
    insert: `/${c.name}${c.needsArg || c.hint ? " " : ""}`,
    label: `/${c.name}`,
    ...(c.hint ? { hint: c.hint } : {}),
    description: c.description,
    group: c.group,
  }));
  const all = [...base, ...extras];
  if (!q) return all.slice(0, 40);
  return all
    .filter((i) => i.label.slice(1).toLowerCase().includes(q))
    .sort((a, b) => Number(!a.label.slice(1).toLowerCase().startsWith(q)) - Number(!b.label.slice(1).toLowerCase().startsWith(q)))
    .slice(0, 40);
}

export type GoalStep = { title: string; prompt: string };
export type GoalPlan = { summary: string; steps: GoalStep[] };

/** Reads the JSON plan the AI returns for /goal. Returns null when it is unusable. */
export function parseGoalPlan(text: string): GoalPlan | null {
  const fenced = text.match(/```(?:json)?\s*([\s\S]*?)```/i);
  let raw = fenced?.[1] ?? text;
  const start = raw.indexOf("{");
  const end = raw.lastIndexOf("}");
  if (start === -1 || end <= start) return null;
  raw = raw.slice(start, end + 1);
  let data: unknown;
  try { data = JSON.parse(raw); } catch { return null; }
  if (!data || typeof data !== "object") return null;
  const d = data as { summary?: unknown; steps?: unknown };
  if (!Array.isArray(d.steps)) return null;
  const steps = d.steps
    .map((s) => (s && typeof s === "object" ? (s as { title?: unknown; prompt?: unknown }) : {}))
    .filter((s): s is { title: string; prompt: string } => typeof s.title === "string" && typeof s.prompt === "string" && s.title.trim() !== "" && s.prompt.trim() !== "")
    .map((s) => ({ title: s.title.trim().slice(0, 120), prompt: s.prompt.trim().slice(0, 2000) }))
    .slice(0, 8);
  if (steps.length === 0) return null;
  return { summary: typeof d.summary === "string" ? d.summary.trim().slice(0, 400) : "", steps };
}

export type GoalStatus = "pending" | "running" | "done" | "failed" | "stopped";
export type GoalState = { objective: string; summary: string; steps: (GoalStep & { status: GoalStatus })[]; finished: boolean };

export function goalProgress(g: GoalState): number {
  if (!g.steps.length) return 0;
  return Math.round((g.steps.filter((s) => s.status === "done").length / g.steps.length) * 100);
}
