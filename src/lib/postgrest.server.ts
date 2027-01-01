/** Minimal PostgREST client using pure fetch (no WebSocket dependency — works on Node 20+ and Cloudflare Workers).
 * Service-role only; never expose to browser bundles. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type JsonData = any;

type ErrShape = { message: string; code?: string };
type Result<T = JsonData> = { data: T; error: ErrShape | null; count: number | null };
type Filter = { op: string; col: string; val: string };

export function createRestClient(baseUrl: string, apiKey: string) {
  const root = baseUrl.replace(/\/+$/, "") + "/rest/v1";

  async function req(path: string, init: RequestInit = {}): Promise<{ status: number; text: string; headers: Headers }> {
    const headers = new Headers(init.headers);
    headers.set("apikey", apiKey);
    headers.set("Authorization", `Bearer ${apiKey}`);
    const res = await fetch(`${root}${path}`, { ...init, headers, signal: init.signal ?? AbortSignal.timeout(20_000) });
    return { status: res.status, text: await res.text(), headers: res.headers };
  }

  function parseErr(text: string, status: number): ErrShape {
    try {
      const j = JSON.parse(text) as { message?: string; error?: string; code?: string };
      return { message: j.message || j.error || `HTTP ${status}`, ...(j.code ? { code: j.code } : {}) };
    } catch {
      return { message: text || `HTTP ${status}` };
    }
  }

  class Query implements PromiseLike<Result<JsonData>> {
    private cols = "*";
    private filters: Filter[] = [];
    private sort: string | null = null;
    private lim: number | null = null;
    private countExact = false;
    private headOnly = false;
    private singleMode: "none" | "one" | "maybe" = "none";
    private op: "select" | "insert" | "update" = "select";
    private payload: Record<string, unknown> | Record<string, unknown>[] | null = null;
    private patch: Record<string, unknown> | null = null;

    constructor(private table: string) {}
    select(cols = "*", opts?: { count?: "exact"; head?: boolean }) {
      this.cols = cols;
      if (opts?.count === "exact") this.countExact = true;
      if (opts?.head) this.headOnly = true;
      return this;
    }
    insert(values: Record<string, unknown> | Record<string, unknown>[]) { this.op = "insert"; this.payload = values; return this; }
    update(patch: Record<string, unknown>) { this.op = "update"; this.patch = patch; return this; }
    eq(col: string, val: unknown) { this.filters.push({ op: "eq", col, val: String(val) }); return this; }
    is(col: string, val: null) { this.filters.push({ op: "is", col, val: "null" }); void val; return this; }
    gt(col: string, val: unknown) { this.filters.push({ op: "gt", col, val: String(val) }); return this; }
    in(col: string, vals: unknown[]) { this.filters.push({ op: "in", col, val: `(${vals.map((v) => String(v)).join(",")})` }); return this; }
    order(col: string, o?: { ascending?: boolean }) { this.sort = `${col}.${o?.ascending === false ? "desc" : "asc"}`; return this; }
    limit(n: number) { this.lim = n; return this; }
    single() { this.singleMode = "one"; return this; }
    maybeSingle() { this.singleMode = "maybe"; return this; }

    private qs(): string {
      const p = new URLSearchParams();
      p.set("select", this.cols);
      for (const f of this.filters) p.set(f.col, `${f.op}.${f.val}`);
      if (this.sort) p.set("order", this.sort);
      if (this.lim !== null) p.set("limit", String(this.lim));
      return "?" + p.toString();
    }

    async run(): Promise<Result<JsonData>> {
      try {
        const hdrs: Record<string, string> = { "content-type": "application/json" };
        let res;
        if (this.op === "insert") {
          hdrs["Prefer"] = "return=representation";
          if (this.singleMode !== "none") hdrs["Accept"] = "application/vnd.pgrst.object+json";
          res = await req(`/${this.table}`, { method: "POST", headers: hdrs, body: JSON.stringify(this.payload) });
        } else if (this.op === "update") {
          hdrs["Prefer"] = "return=minimal";
          res = await req(`/${this.table}${this.qs()}`, { method: "PATCH", headers: hdrs, body: JSON.stringify(this.patch) });
        } else {
          hdrs["Prefer"] = this.countExact ? "count=exact" : "count=none";
          if (this.singleMode === "one") hdrs["Accept"] = "application/vnd.pgrst.object+json";
          res = await req(`/${this.table}${this.qs()}`, { method: "GET", headers: hdrs });
        }

        const countHeader = res.headers.get("content-range")?.split("/")[1];
        const count = countHeader && countHeader !== "*" ? Number(countHeader) : null;

        if (res.status === 406 && this.singleMode === "maybe") return { data: null, error: null, count };
        if (res.status >= 400) return { data: null, error: parseErr(res.text, res.status), count };
        if (!res.text) return { data: null, error: null, count };
        let data: unknown = JSON.parse(res.text);
        if (this.op === "select" && this.singleMode === "maybe" && Array.isArray(data)) data = data.length ? data[0] : null;
        if (this.op === "select" && Array.isArray(data) && this.singleMode === "one" && data.length === 0) {
          return { data: null, error: { message: "Results contain 0 rows", code: "PGRST116" }, count };
        }
        return { data, error: null, count };
      } catch (e) {
        return { data: null, error: { message: e instanceof Error ? e.message : "Request failed" }, count: null };
      }
    }

    then<A = Result<JsonData>, B = never>(ok?: ((v: Result<JsonData>) => A | PromiseLike<A>) | null, bad?: ((e: unknown) => B | PromiseLike<B>) | null): Promise<A | B> {
      return this.run().then(ok, bad);
    }
  }

  return {
    from(table: string) { return new Query(table); },
    async rpc(fn: string, args: Record<string, unknown>): Promise<Result<JsonData>> {
      try {
        const res = await req(`/rpc/${fn}`, {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify(args),
        });
        if (res.status >= 400) return { data: null, error: parseErr(res.text, res.status), count: null };
        return { data: res.text ? JSON.parse(res.text) : null, error: null, count: null };
      } catch (e) {
        return { data: null, error: { message: e instanceof Error ? e.message : "RPC failed" }, count: null };
      }
    },
  };
}
