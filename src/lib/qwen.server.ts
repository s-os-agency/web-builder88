/** Server-only transport for the canonical S-Omni runtime or explicitly configured Ollama Qwen. No silent provider fallback. */
type Message = { role: "system" | "user" | "assistant"; content: string; images?: string[] };
export class QwenError extends Error {
  constructor(message: string, public status = 503) { super(message); }
}
let inflight = 0;
export function asOllamaImage(value: string): string {
  const match = /^data:image\/(?:png|jpeg|jpg|webp|gif);base64,([A-Za-z0-9+/=]+)$/.exec(value);
  const image = match?.[1];
  if (!image || image.length > 7_000_000) throw new QwenError("Unsupported or oversized image.", 400);
  return image;
}
/** Canonical S-Omni gateway contract, pinned to the deployed model revision.
 * This worker is non-streaming and currently caps output at 512 tokens. */
async function requestOmni(messages: Message[], signal: AbortSignal): Promise<Response> {
  const base = process.env["S_OMNI_BASE_URL"]?.trim();
  const token = process.env["S_OMNI_BEARER_TOKEN"]?.trim();
  if (!base) throw new QwenError("The S-Omni gateway is not configured.");
  let endpoint: URL;
  try {
    const url = new URL(base);
    const local = ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname);
    if (url.username || url.password || url.search || url.hash ||
        (url.protocol !== "https:" && !(local && url.protocol === "http:")) || (!local && !token)) throw new Error();
    endpoint = new URL(url.pathname.replace(/\/+$/, "") + "/v1/generate", url.origin);
  } catch { throw new QwenError("S-Omni requires an approved HTTPS gateway and scoped token."); }
  const prompt = messages.map(m => `${m.role.toUpperCase()}:\n${m.content}`).join("\n\n");
  if (prompt.length > 16000) throw new QwenError("The current S-Omni runtime supports prompts up to 16,000 characters.", 400);
  const media = messages.flatMap(m => (m.images ?? []).map(data_base64 => {
    const mime_type = data_base64.startsWith("iVBORw0KGgo") ? "image/png" : data_base64.startsWith("/9j/") ? "image/jpeg" : null;
    if (!mime_type) throw new QwenError("S-Omni accepts PNG or JPEG images only.", 400);
    return { mime_type, data_base64 };
  }));
  if (media.length > 4 || media.reduce((n, m) => n + m.data_base64.length, 0) > Math.floor(16 * 1024 * 1024 * 4 / 3)) {
    throw new QwenError("S-Omni accepts at most four images and 16 MiB total.", 400);
  }
  if (inflight >= 1) throw new QwenError("S-Omni is busy. Please try again.", 429);
  inflight++;
  const cancel = new AbortController();
  const stop = () => cancel.abort();
  signal.addEventListener("abort", stop, { once: true });
  if (signal.aborted) stop();
  const timer = setTimeout(stop, 180_000);
  try {
    const res = await fetch(endpoint, {
      method: "POST", redirect: "error", signal: cancel.signal,
      headers: { "Content-Type": "application/json", ...(token ? { Authorization: "Bearer " + token } : {}) },
      body: JSON.stringify({ prompt, media, audio_output: false, use_audio_in_video: false, max_tokens: 512 }),
    });
    if (!res.ok) throw new QwenError("S-Omni rejected the request.", res.status === 429 ? 429 : res.status === 400 ? 400 : 503);
    const result = await res.json() as { id?: string; model?: string; revision?: string; text?: string };
    if (!result.id || result.model !== "Qwen/Qwen2.5-Omni-7B" || result.revision !== "ae9e1690543ffd5c0221dc27f79834d0294cba00" || typeof result.text !== "string" || !result.text.trim()) {
      throw new QwenError("The gateway response does not match the pinned Qwen model.");
    }
    return new Response(result.text, { headers: { "content-type": "text/plain; charset=utf-8", "cache-control": "no-store" } });
  } catch (err) { if (err instanceof QwenError) throw err; throw new QwenError("Could not reach the approved S-Omni gateway."); }
  finally { clearTimeout(timer); signal.removeEventListener("abort", stop); inflight--; }
}

export async function streamQwen(messages: Message[], signal: AbortSignal, trial?: {request: Request; userId: string; projectId: string}): Promise<Response> {
  const explicit = process.env["BUILDER88_AI_PROVIDER"]?.trim();
  if (explicit === "vercel-trial") {
    const { requestVercelTrial } = await import("./vercel-trial.server");
    return requestVercelTrial(messages, signal, trial);
  }
  if (explicit && explicit !== "omni" && explicit !== "ollama") throw new QwenError("Unknown or disabled inference provider.");
  if (explicit === "omni" || (!explicit && process.env["S_OMNI_BASE_URL"]?.trim())) return requestOmni(messages, signal);
  const base = process.env["OLLAMA_BASE_URL"]?.trim();
  const model = process.env["OLLAMA_MODEL"]?.trim();
  if (!base || !model || !/qwen/i.test(model)) throw new QwenError("Qwen is not configured on this deployment.");
  let url: URL;
  try {
    url = new URL(base);
    const local = ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname);
    if ((url.protocol !== "https:" && !(local && url.protocol === "http:")) || url.username || url.password || url.search || url.hash || (!local && !process.env["OLLAMA_API_KEY"]?.trim())) throw new Error();
    url.pathname = url.pathname.replace(/\/+$/, "") + "/api/chat";
  } catch { throw new QwenError("Qwen endpoint configuration is invalid."); }
  if (inflight >= 4) throw new QwenError("Qwen is busy. Please try again.", 429);
  inflight++;
  const cancel = new AbortController();
  const stop = () => cancel.abort();
  signal.addEventListener("abort", stop, { once: true });
  if (signal.aborted) stop();
  const timer = setTimeout(stop, 180_000);
  let released = false;
  const release = () => { if (released) return; released = true; clearTimeout(timer); signal.removeEventListener("abort", stop); inflight--; };
  try {
    const headers: Record<string,string> = { "Content-Type": "application/json", Accept: "application/x-ndjson" };
    const key = process.env["OLLAMA_API_KEY"];
    if (key) headers["Authorization"] = "Bearer " + key;
    const res = await fetch(url, { method: "POST", redirect: "error", headers, signal: cancel.signal, body: JSON.stringify({ model, messages, stream: true, options: { num_predict: 8192 } }) });
    if (!res.ok || !res.body) { await res.body?.cancel().catch(() => {}); throw new QwenError("Qwen runtime rejected the request.", res.status === 429 ? 429 : 503); }
    const reader = res.body.getReader(), decoder = new TextDecoder(), encoder = new TextEncoder();
    let ended = false, buffer = "";
    function consume(line: string, ctl: ReadableStreamDefaultController<Uint8Array>) {
      if (!line.trim()) return;
      const item = JSON.parse(line) as { message?: { content?: string }; error?: string; done?: boolean };
      if (item.error) throw new Error("Qwen reported an error");
      if (typeof item.message?.content === "string" && item.message.content) ctl.enqueue(encoder.encode(item.message.content));
      if (item.done) ended = true;
    }
    const out = new ReadableStream<Uint8Array>({
      async start(ctl) {
        try {
          while (true) {
            const { value, done } = await reader.read();
            if (done) break;
            buffer += decoder.decode(value, { stream: true });
            const lines = buffer.split("\n");
            buffer = lines.pop() ?? "";
            if (buffer.length > 10_000_000) throw new Error("Invalid stream");
            for (const line of lines) consume(line, ctl);
          }
          buffer += decoder.decode();
          if (buffer.trim()) consume(buffer, ctl);
          if (!ended && !cancel.signal.aborted) throw new Error("Incomplete Qwen response");
        } catch { if (!signal.aborted) try { ctl.enqueue(encoder.encode("\n\n[[ERROR:Qwen stopped unexpectedly. Please try again.]]")); } catch {} }
        finally { release(); try { ctl.close(); } catch {} }
      },
      cancel() { stop(); release(); return reader.cancel().catch(() => {}); },
    });
    return new Response(out, { headers: { "content-type": "text/plain; charset=utf-8", "cache-control": "no-store" } });
  } catch (err) { release(); if (err instanceof QwenError) throw err; throw new QwenError("Could not reach the configured Qwen runtime."); }
}
