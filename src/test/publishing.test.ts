import { describe, expect, it } from "vitest";
import { isTemplateAvailable } from "@/lib/publishing";

describe("publishing-ready template fulfillment", () => {
  it("allows free templates with a working remix path", () => {
    expect(isTemplateAvailable("Free")).toBe(true);
    expect(isTemplateAvailable(" free ")).toBe(true);
  });
  it("rejects paid offers without a real checkout", () => {
    expect(isTemplateAvailable("$9")).toBe(false);
    expect(isTemplateAvailable("$25/mo")).toBe(false);
  });
  it("rejects placeholder or unspecified offers", () => {
    expect(isTemplateAvailable("")).toBe(false);
    expect(isTemplateAvailable("Coming soon")).toBe(false);
    expect(isTemplateAvailable("Demo")).toBe(false);
  });
});