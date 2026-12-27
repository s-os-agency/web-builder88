import { describe, expect, it } from "vitest";
import {
  buildQwenRuntimeRequest,
  QWEN_OMNI_MODEL,
  QWEN_OMNI_REVISION,
  qwenRuntimeEndpoint,
  QwenRuntimeError,
  validateQwenRuntimeResponse,
  type QwenOmniInput,
} from "@/lib/qwen-runtime.server";

const protocolResponse = {
  text: "synthetic protocol text",
  model: QWEN_OMNI_MODEL,
  revision: QWEN_OMNI_REVISION,
  id: "synthetic-response-id",
  elapsed_seconds: 1.25,
};

describe("Qwen runtime protocol helpers", () => {
  it("constructs the fixed endpoint using HTTPS and the required path", () => {
    expect(qwenRuntimeEndpoint("https://runtime.example.test/prefix/").toString())
      .toBe("https://runtime.example.test/prefix/v1/generate");
  });

  it.each([
    "http://runtime.example.test",
    "https://localhost",
    "https://node.localhost",
    "https://127.0.0.1",
    "https://runtime.example.test/?token=secret",
    "https://user:pass@runtime.example.test",
  ])("rejects a non-remote-HTTPS base URL: %s", (baseUrl) => {
    expect(() => qwenRuntimeEndpoint(baseUrl)).toThrow(QwenRuntimeError);
  });

  it("constructs only fields accepted by serve.py, without calling fetch", () => {
    const input = {
      prompt: "synthetic request",
      audio_output: true,
      max_tokens: 99,
      model: "untrusted-model",
      revision: "untrusted",
    } as unknown as QwenOmniInput;
    expect(() => buildQwenRuntimeRequest(input, "synthetic-token")).toThrow(QwenRuntimeError);

    const init = buildQwenRuntimeRequest({ prompt: "synthetic request", audio_output: true, max_tokens: 99 }, "synthetic-token");
    expect(init.method).toBe("POST");
    expect(init.redirect).toBe("error");
    expect(init.headers).toMatchObject({ Authorization: "Bearer synthetic-token", "Content-Type": "application/json" });
    expect(JSON.parse(String(init.body))).toEqual({
      prompt: "synthetic request",
      media: [],
      audio_output: true,
      use_audio_in_video: false,
      max_tokens: 99,
    });
  });

  it("accepts text-only and exact optional WAV audio responses with pinned identity", () => {
    expect(validateQwenRuntimeResponse(protocolResponse)).toEqual(protocolResponse);
    expect(validateQwenRuntimeResponse({
      ...protocolResponse,
      audio: { mime_type: "audio/wav", sample_rate: 24000, data_base64: "c3ludGhldGlj" },
    })).toEqual({
      ...protocolResponse,
      audio: { mime_type: "audio/wav", sample_rate: 24000, data_base64: "c3ludGhldGlj" },
    });
  });

  it.each([
    { ...protocolResponse, model: "substitute" },
    { ...protocolResponse, revision: "different-revision" },
    { ...protocolResponse, text: undefined },
    { ...protocolResponse, id: "" },
    { ...protocolResponse, audio: { mime_type: "audio/wav", sample_rate: 0, data_base64: "" } },
    { ...protocolResponse, tool_calls: [] },
  ])("rejects responses outside the explicit schema", (response) => {
    expect(() => validateQwenRuntimeResponse(response)).toThrow(QwenRuntimeError);
  });
});
