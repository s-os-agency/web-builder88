/**
 * Server-only adapter for the pinned Qwen2.5-Omni runtime.
 * This module is intentionally not wired into the production Astra route.
 */
import { isIP } from "node:net";

export const QWEN_OMNI_MODEL = "Qwen/Qwen2.5-Omni-7B" as const;
export const QWEN_OMNI_REVISION = "ae9e1690543ffd5c0221dc27f79834d0294cba00" as const;
export const QWEN_OMNI_TIMEOUT_MS = 180_000;

export type QwenOmniMedia = {
  mime_type: "image/png" | "image/jpeg" | "audio/wav" | "audio/mpeg" | "video/mp4";
  data_base64: string;
};

export type QwenOmniInput = {
  prompt: string;
  media?: QwenOmniMedia[];
  audio_output?: boolean;
  use_audio_in_video?: boolean;
  max_tokens?: number;
};

export type QwenOmniAudio = {
  mime_type: "audio/wav";
  sample_rate: 24000;
  data_base64: string;
};

export type QwenOmniResponse = {
  text: string;
  audio?: QwenOmniAudio;
  model: typeof QWEN_OMNI_MODEL;
  revision: typeof QWEN_OMNI_REVISION;
  id: string;
  elapsed_seconds?: number;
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
  const host = base.hostname.toLowerCase().replace(/^\[|\]$/g, "");
  if (
    base.protocol !== "https:" ||
    !host ||
    host === "localhost" ||
    host.endsWith(".localhost") ||
    host.endsWith(".local") ||
    isIP(host) !== 0 ||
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

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/** Project only fields accepted by serve.py; model/revision are verified on the response, not sent as request fields. */
function validateInput(input: QwenOmniInput): Required<QwenOmniInput> {
  if (!isRecord(input)) throw new QwenRuntimeError("Qwen runtime request must be an object.");
  const allowed = new Set(["prompt", "media", "audio_output", "use_audio_in_video", "max_tokens"]);
  if (Object.keys(input).some((key) => !allowed.has(key))) {
    throw new QwenRuntimeError("Qwen runtime request contains unsupported fields.");
  }
  if (typeof input.prompt !== "string" || input.prompt.trim().length < 1 || input.prompt.length > 16_000) {
    throw new QwenRuntimeError("Qwen runtime prompt must contain 1 to 16000 characters.");
  }
  const media = input.media ?? [];
  const supportedMedia = new Set(["image/png", "image/jpeg", "audio/wav", "audio/mpeg", "video/mp4"]);
  const base64Pattern = /^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/;
  if (!Array.isArray(media) || media.length > 4 || media.some((item) =>
    !isRecord(item) ||
    Object.keys(item).some((key) => key !== "mime_type" && key !== "data_base64") ||
    typeof item.mime_type !== "string" || !supportedMedia.has(item.mime_type) ||
    typeof item.data_base64 !== "string" || item.data_base64.length === 0 || !base64Pattern.test(item.data_base64)
  )) {
    throw new QwenRuntimeError("Qwen runtime media must use supported MIME types and base64 bytes.");
  }
  const audioOutput = input.audio_output ?? false;
  const useAudioInVideo = input.use_audio_in_video ?? false;
  const maxTokens = input.max_tokens ?? 256;
  if (typeof audioOutput !== "boolean" || typeof useAudioInVideo !== "boolean") {
    throw new QwenRuntimeError("Qwen runtime audio flags must be boolean.");
  }
  if (!Number.isInteger(maxTokens) || maxTokens < 1 || maxTokens > 512) {
    throw new QwenRuntimeError("Qwen runtime max_tokens must be between 1 and 512.");
  }
  return {
    prompt: input.prompt,
    media,
    audio_output: audioOutput,
    use_audio_in_video: useAudioInVideo,
    max_tokens: maxTokens,
  };
}

/** Construct the existing runtime's exact request without performing network I/O. */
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
    body: JSON.stringify(validateInput(input)),
  };
}

/** Validate the JSON protocol response; allows the runtime's elapsed_seconds, rejects other fields. */
export function validateQwenRuntimeResponse(value: unknown): QwenOmniResponse {
  if (!isRecord(value)) throw new QwenRuntimeError("Qwen runtime returned an invalid response.");
  const allowed = new Set(["id", "model", "revision", "text", "audio", "elapsed_seconds"]);
  if (Object.keys(value).some((key) => !allowed.has(key))) {
    throw new QwenRuntimeError("Qwen runtime response contained unsupported fields.");
  }
  const text = value["text"];
  const model = value["model"];
  const revision = value["revision"];
  const id = value["id"];
  const elapsedSeconds = value["elapsed_seconds"];
  if (
    typeof text !== "string" ||
    model !== QWEN_OMNI_MODEL ||
    revision !== QWEN_OMNI_REVISION ||
    typeof id !== "string" ||
    id.length === 0 ||
    (elapsedSeconds !== undefined && (typeof elapsedSeconds !== "number" || !Number.isFinite(elapsedSeconds) || elapsedSeconds < 0))
  ) {
    throw new QwenRuntimeError("Qwen runtime response did not match the pinned model contract.");
  }
  let audio: QwenOmniAudio | undefined;
  const audioValue = value["audio"];
  if (audioValue !== undefined) {
    if (!isRecord(audioValue)) {
      throw new QwenRuntimeError("Qwen runtime response contained invalid audio metadata.");
    }
    const mimeType = audioValue["mime_type"];
    const sampleRate = audioValue["sample_rate"];
    const dataBase64 = audioValue["data_base64"];
    if (
      Object.keys(audioValue).some((key) => !["mime_type", "sample_rate", "data_base64"].includes(key)) ||
      mimeType !== "audio/wav" ||
      sampleRate !== 24000 ||
      typeof dataBase64 !== "string" ||
      dataBase64.length === 0 ||
      !/^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/.test(dataBase64)
    ) {
      throw new QwenRuntimeError("Qwen runtime response contained invalid audio metadata.");
    }
    audio = {
      mime_type: "audio/wav",
      sample_rate: 24000,
      data_base64: dataBase64,
    };
  }
  return {
    text,
    ...(audio ? { audio } : {}),
    model: QWEN_OMNI_MODEL,
    revision: QWEN_OMNI_REVISION,
    id,
    ...(elapsedSeconds !== undefined ? { elapsed_seconds: elapsedSeconds } : {}),
  };
}

/** Perform one authenticated request; tokens are never included in URLs or log output. */
export async function generateWithQwenRuntime(input: QwenOmniInput): Promise<QwenOmniResponse> {
  const baseUrl = process.env["S_OMNI_BASE_URL"];
  const bearerToken = process.env["S_OMNI_BEARER_TOKEN"];
  if (!baseUrl) throw new QwenRuntimeError("S_OMNI_BASE_URL is required.");
  if (!bearerToken) throw new QwenRuntimeError("S_OMNI_BEARER_TOKEN is required.");
  const response = await fetch(qwenRuntimeEndpoint(baseUrl), {
    ...buildQwenRuntimeRequest(input, bearerToken),
    signal: AbortSignal.timeout(QWEN_OMNI_TIMEOUT_MS),
  });
  if (!response.ok) throw new QwenRuntimeError(`Qwen runtime request failed with HTTP ${response.status}.`);
  let json: unknown;
  try {
    json = await response.json();
  } catch {
    throw new QwenRuntimeError("Qwen runtime returned invalid JSON.");
  }
  return validateQwenRuntimeResponse(json);
}
