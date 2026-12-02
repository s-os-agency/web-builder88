import { afterEach, describe, expect, it, vi } from "vitest";
import { attachBridge } from "@/lib/bridge";

vi.mock("@/integrations/supabase/client", () => ({
  supabase: { auth: { getSession: vi.fn() } },
}));

afterEach(() => vi.restoreAllMocks());

describe("parent iframe bridge", () => {
  it("forwards public app calls and removes its listener on cleanup", async () => {
    const fetchMock = vi.spyOn(globalThis, "fetch").mockResolvedValue(
      new Response(JSON.stringify({ data: { records: ["example"] } }), {
        headers: { "Content-Type": "application/json" },
      }),
    );
    const frame = document.createElement("iframe");
    document.body.append(frame);
    const source = frame.contentWindow;
    if (!source) throw new Error("Missing iframe window");
    const reply = vi.spyOn(source, "postMessage");
    const onCall = vi.fn();
    const cleanup = attachBridge({ getFrame: () => frame, target: { slug: "public-app" }, onCall });
    try {
      window.dispatchEvent(new MessageEvent("message", {
        source,
        data: { b88call: "call-1", action: "db.list", payload: { collection: "tasks" } },
      }));
      await vi.waitFor(() => expect(reply).toHaveBeenCalledWith({
        b88reply: "call-1", ok: true, data: { records: ["example"] },
      }, "*"));
      expect(fetchMock).toHaveBeenCalledWith("/api/public/bridge", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ target: { slug: "public-app" }, action: "db.list", payload: { collection: "tasks" } }),
      });
      expect(onCall).toHaveBeenCalledWith("db.list", true);
      cleanup();
      window.dispatchEvent(new MessageEvent("message", {
        source, data: { b88call: "call-2", action: "db.list" },
      }));
      expect(fetchMock).toHaveBeenCalledTimes(1);
    } finally {
      cleanup();
      frame.remove();
    }
  });

  it("ignores calls from windows other than the current iframe", () => {
    const fetchMock = vi.spyOn(globalThis, "fetch");
    const frame = document.createElement("iframe");
    document.body.append(frame);
    const cleanup = attachBridge({ getFrame: () => frame, target: { slug: "public-app" } });
    try {
      window.dispatchEvent(new MessageEvent("message", {
        source: window, data: { b88call: "untrusted", action: "db.list" },
      }));
      expect(fetchMock).not.toHaveBeenCalled();
    } finally {
      cleanup();
      frame.remove();
    }
  });
});