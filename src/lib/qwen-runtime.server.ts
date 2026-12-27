/**
 * Server-only adapter for the pinned Qwen2.5-Omni runtime.
 * This module is intentionally not wired into the production Astra route.
 */
export const QWEN_OMNI_MODEL = "Qwen/Qwen2.5-Omni-7B" as const;
export const QWEN_OMNI_REVISION = "ae9e1690543ffd5c0221dc27f79834d0294cba00" as const;

export type QwenOmniAudio = {
  mime_type: string;
  sample_rate: number;
  data_base64: string;
};

export type QwenOmniResponse = {
  text: string;
  audio?: QwenOmniAudio;
  model: typeof QWEN_OMNI_MODEL;
  revision: typeof QWEN_OMNI_REVISION;
  id: string;
};

export type QwenOmniInput = {
  prompt: string;
  [key: string]: unknown;
};

export class QwenRuntimeError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "QwenRuntimeError";
  }
}

/** Build a fixed-path endpoint from a remote HTTPS origin; never accept URL credentials or fragments. */
export function qwenRuntimeEndpoint(baseUrl: string): URL {
  let base: URL;
  try {
    base = new URL(baseUrl);
  } catch {
    throw new QwenRuntimeError("S_OMNI_BASE_URL must be a valid remote HTTPS URL.");
  }
  const host = base.hostname.toLowerCase();
  if (
    base.protocol !== "https:" ||
    !host ||
    host === "localhost" ||
    host.endsWith(".localhost") ||
    host.endsWith(".local") ||
    base.username ||
    base.password ||
    base.search ||
    base.hash
  ) {
    throw new QwenRuntimeError("S_OMNI_BASE_URL must be a valid remote HTTPS URL.");
  }
  base.pathname = `${base.pathname.replace(/\/+$/, "")}/v1/generate`;
  return base;
}

/** Construct the exact pinned inference request without performing network I/O. */
export function buildQwenRuntimeRequest(input: QwenOmniInput, bearerToken: string): RequestInit {
  if (!bearerToken.trim()) throw new QwenRuntimeError("S_OMNI_BEARER_TOKEN is required.");
  return {
    method: "POST",
    redirect: "error",
    headers: {
      Authorization: `Bearer ${bearerToken}`,
      "Content-Type": "application/json",
      Accept: "application/json",
    },
    body: JSON.stringify({ ...input, model: QWEN_OMNI_MODEL, revision: QWEN_OMNI_REVISION }),
  };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/** Validate the JSON protocol response; rejects substitutions and malformed optional audio. */
export function validateQwenRuntimeResponse(value: unknown): QwenOmniResponse {
  if (!isRecord(value)) throw new QwenRuntimeError("Qwen runtime returned an invalid response.");
  if (
    typeof value.text !== "string" ||
    value.model !== QWEN_OMNI_MODEL ||
    value.revision !== QWEN_OMNI_REVISION ||
    typeof value.id !== "string" ||
    value.id.length === 0
  ) {
    throw new QwenRuntimeError("Qwen runtime response did not match the pinned model contract.");
  }
  let audio: QwenOmniAudio | undefined;
  if (value.audio !== undefined) {
    if (
      !isRecord(value.audio) ||
      typeof value.audio.mime_type !== "string" ||
      value.audio.mime_type.length === 0 ||
      typeof value.audio.sample_rate !== "number" ||
      !Number.isFinite(value.audio.sample_rate) ||
      value.audio.sample_rate <= 0 ||
      typeof value.audio.data_base64 !== "string"
    ) {
      throw new QwenRuntimeError("Qwen runtime response contained invalid audio metadata.");
    }
    audio = {
      mime_type: value.audio.mime_type,
      sample_rate: value.audio.sample_rate,
      data_base64: value.audio.data_base64,
    };
  }
  return {
    text: value.text,
    ...(audio ? { audio } : {}),
    model: QWEN_OMNI_MODEL,
    revision: QWEN_OMNI_REVISION,
    id: value.id,
  };
}

/** Perform one authenticated request; tokens are never included in URLs or log output. */
export async function generateWithQwenRuntime(input: QwenOmniInput): Promise<QwenOmniResponse> {
  const baseUrl = process.env["S_OMNI_BASE_URL"];
  const bearerToken = process.env["S_OMNI_BEARER_TOKEN"];
  if (!baseUrl) throw new QwenRuntimeError("S_OMNI_BASE_URL is required.");
  if (!bearerToken) throw new QwenRuntimeError("S_OMNI_BEARER_TOKEN is required.");
  const response = await fetch(qwenRuntimeEndpoint(baseUrl), buildQwenRuntimeRequest(input, bearerToken));
  if (!response.ok) throw new QwenRuntimeError(`Qwen runtime request failed with HTTP ${response.status}.`);
  let json: unknown;
  try {
    json = await response.json();
  } catch {
    throw new QwenRuntimeError("Qwen runtime returned invalid JSON.");
  }
  return validateQwenRuntimeResponse(json);
}
