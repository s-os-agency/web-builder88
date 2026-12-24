/**
 * Browser-only storage for each visitor's apps, chats and versions.
 * Mirrors the small slice of the Supabase query API the builder uses,
 * so pages read and write the visitor's own browser instead of the server.
 */
import type { Json } from "@/integrations/supabase/types";

export type LocalProject = {
  id: string; owner_id: string; name: string; description: string | null; html: string | null;
  published: boolean; visibility: string; slug: string | null; style: Json; plugins: string[]; skills: string[];
  created_at: string; updated_at: string; published_at: string | null;
};
export type LocalMessage = { id: string; project_id: string; role: string; content: string; mode: string; suggestions: Json; attachments: Json; created_at: string };
export type LocalVersion = { id: string; project_id: string; html: string; prompt: string | null; created_at: string };

type Tables = { projects: LocalProject; chat_messages: LocalMessage; project_versions: LocalVersion };
type Result<T> = { data: T; error: { message: string } | null };

const BASE_KEY = "build88.local.";
let KEY = BASE_KEY;
let accountId: string | null = null;
export function setLocalUserScope(id: string | null) {
  accountId = id;
  KEY = id ? `${BASE_KEY}account.${id}.` : BASE_KEY;
}
const listeners = new Set<() => void>();

function read<K extends keyof Tables>(t: K): Tables[K][] {
  if (typeof window === "undefined") return [];
  try { return JSON.parse(window.localStorage.getItem(KEY + t) ?? "[]") as Tables[K][]; } catch { return []; }
}
function write<K extends keyof Tables>(t: K, rows: Tables[K][]) {
  window.localStorage.setItem(KEY + t, JSON.stringify(rows));
  listeners.forEach((l) => l());
}

export function visitorId(): string {
  if (typeof window === "undefined") return "";
  if (accountId) return accountId;
  let v = window.localStorage.getItem(KEY + "visitor");
  if (!v) { v = crypto.randomUUID(); window.localStorage.setItem(KEY + "visitor", v); }
  return v;
}

function defaults<K extends keyof Tables>(t: K, row: Partial<Tables[K]>): Tables[K] {
  const now = new Date().toISOString();
  const base = { id: crypto.randomUUID(), created_at: now };
  if (t === "projects") return { ...base, owner_id: visitorId(), name: "Untitled app", description: null, html: null, published: false, visibility: "private", slug: null, style: {}, plugins: [], skills: [], updated_at: now, published_at: null, ...row } as unknown as Tables[K];
  if (t === "chat_messages") return { ...base, mode: "build", suggestions: [], attachments: [], ...row } as unknown as Tables[K];
  return { ...base, prompt: null, ...row } as unknown as Tables[K];
}

class Query<K extends keyof Tables> implements PromiseLike<Result<unknown>> {
  private filters: [string, unknown][] = [];
  private sort: { col: string; asc: boolean } | null = null;
  private max: number | null = null;
  private one = false;
  private op: "select" | "insert" | "update" | "delete" = "select";
  private payload: Partial<Tables[K]>[] = [];
  private patch: Partial<Tables[K]> = {};
  constructor(private t: K) {}
  select(_cols?: string) { return this; }
  insert(rows: Partial<Tables[K]> | Partial<Tables[K]>[]) { this.op = "insert"; this.payload = Array.isArray(rows) ? rows : [rows]; return this; }
  update(p: Partial<Tables[K]>) { this.op = "update"; this.patch = p; return this; }
  delete() { this.op = "delete"; return this; }
  eq(col: string, v: unknown) { this.filters.push([col, v]); return this; }
  order(col: string, o?: { ascending?: boolean }) { this.sort = { col, asc: o?.ascending ?? true }; return this; }
  limit(n: number) { this.max = n; return this; }
  single() { this.one = true; return this; }
  private match(r: Tables[K]) { return this.filters.every(([c, v]) => (r as Record<string, unknown>)[c] === v); }
  run(): Result<unknown> {
    try {
      const all = read(this.t);
      let out: Tables[K][] = [];
      if (this.op === "insert") { out = this.payload.map((p) => defaults(this.t, p)); write(this.t, [...all, ...out]); }
      else if (this.op === "update") { const next = all.map((r) => (this.match(r) ? (out.push({ ...r, ...this.patch }), { ...r, ...this.patch }) : r)); write(this.t, next); }
      else if (this.op === "delete") { out = all.filter((r) => this.match(r)); write(this.t, all.filter((r) => !this.match(r))); }
      else out = all.filter((r) => this.match(r));
      if (this.sort) { const { col, asc } = this.sort; out = [...out].sort((a, b) => { const x = String((a as Record<string, unknown>)[col] ?? ""), y = String((b as Record<string, unknown>)[col] ?? ""); return (x < y ? -1 : x > y ? 1 : 0) * (asc ? 1 : -1); }); }
      if (this.max !== null) out = out.slice(0, this.max);
      if (this.one) return out[0] ? { data: out[0], error: null } : { data: null, error: { message: "Not found" } };
      return { data: out, error: null };
    } catch (e) {
      return { data: null, error: { message: e instanceof Error ? e.message : "Storage is full" } };
    }
  }
  then<A = Result<unknown>, B = never>(ok?: ((v: Result<unknown>) => A | PromiseLike<A>) | null, bad?: ((e: unknown) => B | PromiseLike<B>) | null) {
    return Promise.resolve(this.run()).then(ok, bad);
  }
}

/** Typed facade: single() yields one row, otherwise a list. */
type Typed<R> = {
  select(c?: string): Typed<R>; eq(c: string, v: unknown): Typed<R>; order(c: string, o?: { ascending?: boolean }): Typed<R>; limit(n: number): Typed<R>;
  single(): PromiseLike<Result<R | null>>;
} & PromiseLike<Result<R[] | null>>;
type Builder<R> = {
  select(c?: string): Typed<R>;
  insert(r: Partial<R> | Partial<R>[]): Typed<R>;
  update(p: Partial<R>): Typed<R>;
  delete(): Typed<R>;
};

export const localDb = {
  from<K extends keyof Tables>(t: K): Builder<Tables[K]> { return new Query(t) as unknown as Builder<Tables[K]>; },
  subscribe(fn: () => void) { listeners.add(fn); return () => { listeners.delete(fn); }; },
};

/** Removes an app with its chat and versions from this browser. */
export async function deleteLocalProject(id: string) {
  await localDb.from("chat_messages").delete().eq("project_id", id);
  await localDb.from("project_versions").delete().eq("project_id", id);
  await localDb.from("projects").delete().eq("id", id);
}
