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

describe("app names", () => {
  it("names an app from its first request", async () => {
    const { nameFromPrompt } = await import("@/lib/html");
    expect(nameFromPrompt("Build me a booking app for my barber shop, with reminders")).toBe("Booking app for my barber shop");
    expect(nameFromPrompt("/goal A client portal. With invoices")).toBe("A client portal");
    expect(nameFromPrompt("   ")).toBe("Untitled app");
  });
});
