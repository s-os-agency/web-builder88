import { describe, expect, it } from "vitest";
import {
  buildQwenRuntimeRequest,
  QWEN_OMNI_MODEL,
  QWEN_OMNI_REVISION,
  qwenRuntimeEndpoint,
  QwenRuntimeError,
  validateQwenRuntimeResponse,
} from "@/lib/qwen-runtime.server";

const validResponse = {
  text: "synthetic protocol text",
  model: QWEN_OMNI_MODEL,
  revision: QWEN_OMNI_REVISION,
  id: "synthetic-response-id",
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
    "https://runtime.example.test/?token=secret",
    "https://user:pass@runtime.example.test",
  ])("rejects a non-remote-HTTPS base URL: %s", (baseUrl) => {
    expect(() => qwenRuntimeEndpoint(baseUrl)).toThrow(QwenRuntimeError);
  });

  it("constructs a pinned POST request without calling fetch", () => {
    const init = buildQwenRuntimeRequest({ prompt: "synthetic request", model: "untrusted-model", revision: "untrusted" }, "synthetic-token");
    expect(init.method).toBe("POST");
    expect(init.redirect).toBe("error");
    expect(init.headers).toMatchObject({ Authorization: "Bearer synthetic-token", "Content-Type": "application/json" });
    expect(JSON.parse(String(init.body))).toEqual({
      prompt: "synthetic request",
      model: QWEN_OMNI_MODEL,
      revision: QWEN_OMNI_REVISION,
    });
  });

  it("accepts text-only and optional audio responses with exact pinned identity", () => {
    expect(validateQwenRuntimeResponse(validResponse)).toEqual(validResponse);
    expect(validateQwenRuntimeResponse({
      ...validResponse,
      audio: { mime_type: "audio/wav", sample_rate: 24000, data_base64: "c3ludGhldGlj" },
    })).toEqual({
      ...validResponse,
      audio: { mime_type: "audio/wav", sample_rate: 24000, data_base64: "c3ludGhldGlj" },
    });
  });

  it.each([
    { ...validResponse, model: "substitute" },
    { ...validResponse, revision: "different-revision" },
    { ...validResponse, text: undefined },
    { ...validResponse, id: "" },
    { ...validResponse, audio: { mime_type: "audio/wav", sample_rate: 0, data_base64: "" } },
  ])("rejects responses outside the explicit schema", (response) => {
    expect(() => validateQwenRuntimeResponse(response)).toThrow(QwenRuntimeError);
  });
});
