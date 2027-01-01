/**
 * Server-only streaming transport for Builder88's open-weight engines:
 * - DeepSeek V4.1 Flash 1214 (HF: deepseek-ai/DeepSeek-V4.1-Flash-1214) — default workhorse
 * - Kimi K3.1 Pro (HF: moonshotai/Kimi-K3.1-Pro) — pro / heavy build & 3D lane
 *
 * Uses OpenAI-compatible Chat Completions over SSE with zero extra dependencies.
 * Never forwards `reasoning_content` to the builder client (only final text deltas).
 */
import type { BuilderModelChoice } from "./builder-models";

export type StreamMode = "build" | "discuss" | "goal";
type EngineId = "deepseek-flash" | "kimi-k3.1-pro";
type ProviderKind = "deepseek-direct" | "moonshot-direct" | "together";

type Target = {
  engine: EngineId;
  provider: ProviderKind;
  endpoint: string;
  apiKey: string;
  model: string;
  hfRepo: string;
};

export type CustomStreamInput = {
  choice: BuilderModelChoice;
  mode: StreamMode;
  instructions: string;
  userText: string;
  history: { role: "user" | "assistant"; content: string }[];
  images: string[];
  prompt: string;
  hasErrors: boolean;
  /** Called when a stream produced zero visible text (used for automatic credit refunds). */
  onEmptyResponse?: () => void | Promise<void>;
};

const DEEPSEEK_HF = "deepseek-ai/DeepSeek-V4.1-Flash-1214";
const KIMI_HF = "moonshotai/Kimi-K3.1-Pro";
const HEADER_TIMEOUT_MS = 150_000;
const IDLE_TIMEOUT_MS = 120_000;
const MAX_OUTPUT_TOKENS_BUILD = 65_536;
const MAX_OUTPUT_TOKENS_DISCUSS = 16_384;

function envVal(name: string): string {
  return (process.env[name] ?? "").trim();
}

/** Validates HTTPS (or loopback HTTP for local development) and returns a safe /chat/completions URL. */
function resolveChatEndpoint(baseUrl: string): string | null {
  try {
    const u = new URL(baseUrl);
    const loopback = ["127.0.0.1", "localhost", "[::1]"].includes(u.hostname);
    if (u.username || u.password || u.search || u.hash) return null;
    if (u.protocol !== "https:" && !(loopback && u.protocol === "http:")) return null;
    const p = u.pathname.replace(/\/+$/, "");
    u.pathname = p.endsWith("/chat/completions") ? p : `${p}/chat/completions`;
    return u.toString();
  } catch {
    return null;
  }
}

function resolveTarget(engine: EngineId): Target | null {
  if (engine === "deepseek-flash") {
    const directKey = envVal("DEEPSEEK_API_KEY");
    if (directKey) {
      const endpoint = resolveChatEndpoint(
        envVal("DEEPSEEK_BASE_URL") || "https://api.deepseek.com",
      );
      if (endpoint) {
        return {
          engine,
          provider: "deepseek-direct",
          endpoint,
          apiKey: directKey,
          model: envVal("DEEPSEEK_MODEL") || "deepseek-flash",
          hfRepo: DEEPSEEK_HF,
        };
      }
    }
    const togetherKey = envVal("TOGETHER_API_KEY");
    if (togetherKey) {
      const endpoint = resolveChatEndpoint("https://api.together.ai/v1");
      if (endpoint) {
        return {
          engine,
          provider: "together",
          endpoint,
          apiKey: togetherKey,
          model: "deepseek-ai/DeepSeek-V4.1-Flash-1214",
          hfRepo: DEEPSEEK_HF,
        };
      }
    }
    return null;
  }

  const kimiKey = envVal("MOONSHOT_API_KEY") || envVal("KIMI_API_KEY");
  if (kimiKey) {
    const endpoint = resolveChatEndpoint(
      envVal("MOONSHOT_BASE_URL") || "https://api.moonshot.ai/v1",
    );
    if (endpoint) {
      return {
        engine,
        provider: "moonshot-direct",
        endpoint,
        apiKey: kimiKey,
        model: envVal("MOONSHOT_MODEL") || "kimi-k3.1-pro",
        hfRepo: KIMI_HF,
      };
    }
  }
  const togetherKey = envVal("TOGETHER_API_KEY");
  if (togetherKey) {
    const endpoint = resolveChatEndpoint("https://api.together.ai/v1");
    if (endpoint) {
      return {
        engine,
        provider: "together",
        endpoint,
        apiKey: togetherKey,
        model: "moonshotai/Kimi-K3.1-Pro",
        hfRepo: KIMI_HF,
      };
    }
  }
  return null;
}

function effortForKimi(input: CustomStreamInput): "low" | "high" | "max" {
  if (input.mode === "discuss") return "low";
  const e = envVal("BUILDER_KIMI_EFFORT");
  return e === "low" || e === "high" || e === "max" ? e : "high";
}

function effortForDeepSeek(input: CustomStreamInput): "low" | "high" | "max" {
  if (input.mode === "discuss" || input.hasErrors || input.prompt.trim().length < 180) return "low";
  const e = envVal("BUILDER_DEEPSEEK_EFFORT");
  return e === "low" || e === "high" || e === "max" ? e : "high";
}

function buildPayload(
  target: Target,
  input: CustomStreamInput,
  includeHistory: boolean,
): Record<string, unknown> {
  const maxTokens = input.mode === "discuss" ? MAX_OUTPUT_TOKENS_DISCUSS : MAX_OUTPUT_TOKENS_BUILD;
  const parts: Array<Record<string, unknown>> = [{ type: "text", text: input.userText }];
  for (const url of input.images) parts.push({ type: "image_url", image_url: { url } });

  const messages: Array<Record<string, unknown>> = [
    { role: "system", content: input.instructions },
  ];
  if (includeHistory && input.mode !== "goal") {
    for (const m of input.history.slice(-8)) {
      if (m.role !== "user" && m.role !== "assistant") continue;
      messages.push({ role: m.role, content: String(m.content).slice(0, 4000) });
    }
  }
  messages.push({ role: "user", content: parts });

  const payload: Record<string, unknown> = {
    model: target.model,
    messages,
    stream: true,
    max_tokens: maxTokens,
  };

  if (target.engine === "deepseek-flash") {
    if (target.provider === "deepseek-direct") {
      if (input.mode === "discuss") {
        payload["thinking"] = { type: "disabled" };
      } else {
        payload["thinking"] = { type: "enabled" };
        payload["reasoning_effort"] = effortForDeepSeek(input);
      }
      payload["temperature"] = 1.0;
      payload["top_p"] = 1.0;
      if (input.mode === "goal") payload["response_format"] = { type: "json_object" };
    } else {
      // Aggregator OpenAI-compatible APIs: reasoning_effort only, omit provider-specific `thinking` block.
      payload["reasoning_effort"] = effortForDeepSeek(input);
      payload["temperature"] = 1.0;
      payload["top_p"] = 1.0;
    }
  } else {
    // Kimi K3.1 Pro always reasons; omit temperature/top_p (fixed upstream) and never default to "max".
    payload["reasoning_effort"] = effortForKimi(input);
  }
  return payload;
}

type PendingRequest = {
  controller: AbortController;
  clearHeaderTimer: () => void;
  detachCaller: () => void;
};

function beginRequest(callerSignal: AbortSignal): PendingRequest {
  const controller = new AbortController();
  let timedOut = false;
  const timer = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, HEADER_TIMEOUT_MS);
  const onCallerAbort = () => controller.abort();
  callerSignal.addEventListener("abort", onCallerAbort, { once: true });
  if (callerSignal.aborted) controller.abort();
  return {
    controller,
    clearHeaderTimer: () => clearTimeout(timer),
    detachCaller: () => {
      clearTimeout(timer);
      callerSignal.removeEventListener("abort", onCallerAbort);
    },
  };
}

async function doFetch(
  target: Target,
  payload: Record<string, unknown>,
  callerSignal: AbortSignal,
): Promise<{ res: Response; req: PendingRequest }> {
  const req = beginRequest(callerSignal);
  try {
    const res = await fetch(target.endpoint, {
      method: "POST",
      redirect: "error",
      signal: req.controller.signal,
      headers: {
        "content-type": "application/json",
        accept: "text/event-stream",
        authorization: `Bearer ${target.apiKey}`,
      },
      body: JSON.stringify(payload),
    });
    req.clearHeaderTimer();
    return { res, req };
  } catch (err) {
    req.detachCaller();
    throw err;
  }
}

async function openTarget(
  target: Target,
  input: CustomStreamInput,
  callerSignal: AbortSignal,
): Promise<{ res: Response; req: PendingRequest } | null> {
  let attempt = await doFetch(target, buildPayload(target, input, true), callerSignal).catch(
    () => null,
  );
  if (!attempt) {
    console.warn(`[builder88] ${target.engine} via ${target.provider} failed to connect.`);
    return null;
  }
  if (attempt.res.ok && attempt.res.body) return attempt;

  let detail = "";
  try {
    detail = (await attempt.res.text()).slice(0, 400);
  } catch {
    /* ignore */
  }
  const status = attempt.res.status;
  attempt.req.detachCaller();

  // Kimi K3.1 requires prior assistant reasoning_content on multi-turn calls; Builder88 only stores plain chat text.
  // Fall back to a single-turn request (currentHtml is already in userText) if the API insists on reasoning pass-back.
  if (target.engine === "kimi-k3.1-pro" && status === 400 && detail.includes("reasoning_content")) {
    console.warn(
      "[builder88] Kimi requested reasoning pass-back; retrying once with single-turn context.",
    );
    attempt = await doFetch(target, buildPayload(target, input, false), callerSignal).catch(
      () => null,
    );
    if (attempt && attempt.res.ok && attempt.res.body) return attempt;
    if (attempt) {
      try {
        await attempt.res.body?.cancel();
      } catch {
        /* ignore */
      }
      attempt.req.detachCaller();
    }
    return null;
  }

  console.warn(`[builder88] ${target.engine} via ${target.provider} rejected request (${status}).`);
  return null;
}

function toTextResponse(
  res: Response,
  req: PendingRequest,
  callerSignal: AbortSignal,
  headers: Record<string, string>,
  onEmptyResponse?: (() => void | Promise<void>) | undefined,
): Response {
  const reader = res.body!.getReader();
  const decoder = new TextDecoder();
  const encoder = new TextEncoder();
  let idleTimer: ReturnType<typeof setTimeout> | null = null;
  let timedOut = false;
  let released = false;

  const release = () => {
    if (released) return;
    released = true;
    if (idleTimer) clearTimeout(idleTimer);
    req.detachCaller();
  };
  const resetIdle = () => {
    if (idleTimer) clearTimeout(idleTimer);
    idleTimer = setTimeout(() => {
      timedOut = true;
      req.controller.abort();
    }, IDLE_TIMEOUT_MS);
  };

  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      let buffer = "";
      let sawText = false;
      let sawLengthStop = false;
      const emit = (s: string) => {
        if (!s) return;
        try {
          controller.enqueue(encoder.encode(s));
        } catch {
          /* stream already closed */
        }
      };

      let onEmptyFired = false;
      const notifyEmpty = () => {
        if (onEmptyFired) return;
        onEmptyFired = true;
        try { void onEmptyResponse?.(); } catch { /* ignore */ }
      };

      const handleLine = (raw: string): boolean => {
        const line = raw.endsWith("\r") ? raw.slice(0, -1) : raw;
        if (!line.startsWith("data:")) return true;
        const data = line.slice(5).trim();
        if (!data) return true;
        if (data === "[DONE]") return false;
        try {
          const chunk = JSON.parse(data) as {
            choices?: Array<{ delta?: { content?: unknown }; finish_reason?: string | null }>;
          };
          for (const choice of chunk.choices ?? []) {
            // Only forward final answer text — never chain-of-thought (`reasoning_content`).
            const c = choice.delta?.content;
            if (typeof c === "string" && c.length) {
              sawText = true;
              emit(c);
            }
            if (choice.finish_reason === "length") sawLengthStop = true;
          }
        } catch {
          // Ignore partial/non-JSON keepalive lines.
        }
        return true;
      };

      resetIdle();
      try {
        for (;;) {
          const { value, done } = await reader.read();
          resetIdle();
          if (done) break;
          buffer += decoder.decode(value, { stream: true });
          if (buffer.length > 2_000_000) throw new Error("SSE buffer overflow");
          let nl = buffer.indexOf("\n");
          while (nl !== -1) {
            const line = buffer.slice(0, nl);
            buffer = buffer.slice(nl + 1);
            if (!handleLine(line)) {
              // Received [DONE]; still drain cleanly below.
              break;
            }
            nl = buffer.indexOf("\n");
          }
        }
        buffer += decoder.decode();
        if (buffer.trim()) handleLine(buffer);
        if (!callerSignal.aborted) {
          if (!sawText) {
            notifyEmpty();
            emit("\n\n[[ERROR:The model returned an empty response. Please try again.]]");
          }
          else if (sawLengthStop)
            emit(
              "\n\n[[ERROR:The response hit the output length limit. Your previous saved app is unchanged — try a smaller step.]]",
            );
        }
      } catch {
        if (!sawText) notifyEmpty();
        if (!callerSignal.aborted) {
          emit(
            timedOut
              ? "\n\n[[ERROR:The AI took too long to respond. Your previous saved app is unchanged — please try again.]]"
              : "\n\n[[ERROR:The AI connection dropped before finishing. Your previous saved app is unchanged.]]",
          );
        }
      } finally {
        release();
        try {
          controller.close();
        } catch {
          /* already closed */
        }
      }
    },
    cancel() {
      req.controller.abort();
      release();
      return reader.cancel().catch(() => {});
    },
  });

  return new Response(stream, {
    headers: {
      "content-type": "text/plain; charset=utf-8",
      "cache-control": "no-cache, no-transform",
      ...headers,
    },
  });
}

export function lovableFallbackAllowed(): boolean {
  const v = envVal("BUILDER_FALLBACK_TO_LOVABLE").toLowerCase();
  return v !== "0" && v !== "false";
}

/**
 * Streams from configured DeepSeek / Kimi engines, falling back across custom engines before first byte.
 * Returns null when the caller should use the existing Lovable AI Gateway path
 * (explicit gpt-6-astra choice, no custom keys configured, or all custom providers unreachable).
 */
export async function streamCustomBuilderModel(
  input: CustomStreamInput & { signal: AbortSignal },
): Promise<Response | null> {
  if (input.choice === "gpt-6-astra") return null;

  const primary: EngineId = input.choice === "kimi-k3.1-pro" ? "kimi-k3.1-pro" : "deepseek-flash";
  let order: EngineId[] =
    primary === "deepseek-flash"
      ? ["deepseek-flash", "kimi-k3.1-pro"]
      : ["kimi-k3.1-pro", "deepseek-flash"];
  const defaultOverride = envVal("BUILDER_DEFAULT_ENGINE");
  if (
    input.choice === "auto" &&
    (defaultOverride === "kimi-k3.1-pro" || defaultOverride === "deepseek-flash")
  ) {
    order =
      defaultOverride === "kimi-k3.1-pro"
        ? ["kimi-k3.1-pro", "deepseek-flash"]
        : ["deepseek-flash", "kimi-k3.1-pro"];
  }

  for (let i = 0; i < order.length; i++) {
    const engine = order[i];
    if (!engine) continue;
    const target = resolveTarget(engine);
    if (!target) continue;
    if (input.signal.aborted)
      return new Response("", { headers: { "content-type": "text/plain; charset=utf-8" } });
    const opened = await openTarget(target, input, input.signal);
    if (!opened) continue;
    const isFallback = order[0] !== target.engine;
    return toTextResponse(opened.res, opened.req, input.signal, {
      "x-builder88-model": input.choice,
      "x-builder88-model-used": target.engine,
      "x-builder88-upstream-model": target.model,
      "x-builder88-provider": target.provider,
      "x-builder88-fallback": isFallback ? "1" : "0",
    }, input.onEmptyResponse);
  }
  return null;
}
