import { describe, it, expect } from "vitest";
import { extractHtml, splitReply } from "@/lib/html";

describe("reply parsing", () => {
  it("extracts the html document from a fenced block", () => {
    const t = "Done!\n```html\n<!doctype html><html><body>hi</body></html>\n```\nSUGGESTIONS:\n- Add dark mode";
    expect(extractHtml(t)).toBe("<!doctype html><html><body>hi</body></html>");
  });
  it("returns null in discuss replies without code", () => {
    expect(extractHtml("Let's talk about it")).toBeNull();
  });
  it("splits suggestions out of the message", () => {
    const r = splitReply("Built it.\nSUGGESTIONS:\n- Add login\n- Add charts");
    expect(r.message).toBe("Built it.");
    expect(r.suggestions).toEqual(["Add login", "Add charts"]);
  });
});
