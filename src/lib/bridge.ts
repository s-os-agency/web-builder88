/**
 * Parent-page side of the generated-app runtime. Receives window.Builder88 calls
 * from the sandboxed iframe and forwards them to Builder88's server.
 * Browser-only, holds no secrets: preview calls carry the maker's session token,
 * live calls are identified only by the public app's slug.
 */
import { supabase } from "@/integrations/supabase/client";

export type BridgeTarget = { slug: string } | { projectId: string };

type CallMessage = { b88call: string; action: string; payload?: Record<string, unknown> };

async function authHeaders(target: BridgeTarget): Promise<Record<string, string>> {
  if (!("projectId" in target)) return {};
  const { data } = await supabase.auth.getSession();
  const t = data.session?.access_token;
  return t ? { Authorization: `Bearer ${t}` } : {};
}

async function readError(res: Response): Promise<string> {
  const text = await res.text().catch(() => "");
  try {
    const j = JSON.parse(text) as { error?: string };
    if (j.error) return j.error;
  } catch { /* not JSON */ }
  return text.slice(0, 200) || `Request failed (${res.status})`;
}

async function handle(target: BridgeTarget, m: CallMessage): Promise<unknown> {
  const headers = await authHeaders(target);
  if (m.action === "files.upload") {
    const file = m.payload?.["file"];
    if (!(file instanceof Blob)) throw new Error("Pick a file first.");
    const fd = new FormData();
    fd.set("target", JSON.stringify(target));
    fd.set("file", file, typeof m.payload?.["name"] === "string" ? (m.payload["name"] as string) : "file");
    const res = await fetch("/api/public/upload", { method: "POST", headers, body: fd });
    if (!res.ok) throw new Error(await readError(res));
    const out = (await res.json()) as { url: string };
    return { ...out, url: new URL(out.url, window.location.origin).toString() };
  }
  const res = await fetch("/api/public/bridge", {
    method: "POST",
    headers: { ...headers, "Content-Type": "application/json" },
    body: JSON.stringify({ target, action: m.action, payload: m.payload ?? {} }),
  });
  if (!res.ok) throw new Error(await readError(res));
  const out = (await res.json()) as { data: unknown };
  return out.data;
}

/**
 * Connects an iframe to the runtime. `getFrame` must return the CURRENT iframe so
 * only messages from it are answered. Returns an unsubscribe function.
 */
export function attachBridge(opts: {
  getFrame: () => HTMLIFrameElement | null;
  target: BridgeTarget;
  onRuntimeError?: (message: string) => void;
  onCall?: (action: string, ok: boolean, error?: string) => void;
}): () => void {
  const fn = (e: MessageEvent) => {
    const frame = opts.getFrame();
    if (!frame || e.source !== frame.contentWindow) return;
    const m = e.data as Partial<CallMessage> & { b88error?: unknown };
    if (typeof m?.b88error === "string") { opts.onRuntimeError?.(m.b88error); return; }
    if (typeof m?.b88call !== "string" || typeof m.action !== "string") return;
    const src = e.source as Window;
    const id = m.b88call;
    const action = m.action;
    handle(opts.target, m as CallMessage)
      .then((data) => { src.postMessage({ b88reply: id, ok: true, data }, "*"); opts.onCall?.(action, true); })
      .catch((err: unknown) => {
        const error = err instanceof Error ? err.message : "Request failed";
        src.postMessage({ b88reply: id, ok: false, error }, "*");
        opts.onCall?.(action, false, error);
      });
  };
  window.addEventListener("message", fn);
  return () => window.removeEventListener("message", fn);
}
