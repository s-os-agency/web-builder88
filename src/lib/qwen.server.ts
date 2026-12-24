/** Server-only, owner-configured Ollama Qwen transport. Never falls back to a paid gateway. */
type Message = { role: "system" | "user" | "assistant"; content: string; images?: string[] };
export class QwenError extends Error {
  constructor(message: string, public status = 503) { super(message); }
}
let inflight = 0;
export function asOllamaImage(value: string): string {
  const match = /^data:image\/(?:png|jpeg|jpg|webp|gif);base64,([A-Za-z0-9+/=]+)$/.exec(value);
  if (!match || match[1].length > 7_000_000) throw new QwenError("Unsupported or oversized image.", 400);
  return match[1];
}
export async function streamQwen(messages: Message[], signal: AbortSignal): Promise<Response> {
  const base = process.env.OLLAMA_BASE_URL?.trim();
  const model = process.env.OLLAMA_MODEL?.trim();
  if (!base || !model || !/qwen/i.test(model)) throw new QwenError("Qwen is not configured on this deployment.");
  let url: URL;
  try {
    url = new URL(base);
    if (!["http:", "https:"].includes(url.protocol) || url.username || url.password || url.search || url.hash) throw new Error();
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
    const key = process.env.OLLAMA_API_KEY;
    if (key) headers.Authorization = "Bearer " + key;
    const res = await fetch(url, { method: "POST", headers, signal: cancel.signal, body: JSON.stringify({ model, messages, stream: true, options: { num_predict: 8192 } }) });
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
