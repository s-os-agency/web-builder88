import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { send, ManagedEmailError } = vi.hoisted(() => ({
  send: vi.fn(),
  ManagedEmailError: class extends Error {
    constructor(public code: string) { super(code); }
  },
}));

vi.mock("@lovable.dev/email-js", () => ({ sendLovableEmail: send, EmailAPIError: ManagedEmailError }));
vi.mock("@react-email/render", () => ({ render: vi.fn().mockResolvedValue("Rendered email") }));

import { sendTemplateEmail } from "@/lib/email-templates/send-email";

describe("managed app-email sending", () => {
  beforeEach(() => {
    vi.stubEnv("LOVABLE_API_KEY", "test-key");
    send.mockReset();
    send.mockResolvedValue(undefined);
  });
  afterEach(() => vi.unstubAllEnvs());

  it("sends from builder88.io and preserves event deduplication", async () => {
    await expect(sendTemplateEmail("app-notification", "recipient@example.com", { idempotencyKey: "app-update-event-123" })).resolves.toEqual({ sent: true });
    expect(send).toHaveBeenCalledWith(expect.objectContaining({
      from: { name: "Builder88", address: "noreply@builder88.io" },
      sender_domain: "builder88.io", to: "recipient@example.com", idempotency_key: "app-update-event-123", purpose: "transactional",
    }), expect.any(Object));
  });

  it("does not retry or bypass a suppressed recipient", async () => {
    send.mockRejectedValue(new ManagedEmailError("recipient_suppressed"));
    await expect(sendTemplateEmail("app-notification", "recipient@example.com")).resolves.toEqual({ sent: false, reason: "recipient_suppressed" });
    expect(send).toHaveBeenCalledTimes(1);
  });

  it("reports domain verification failures rather than claiming delivery", async () => {
    send.mockRejectedValue(new ManagedEmailError("domain_not_verified"));
    await expect(sendTemplateEmail("app-notification", "recipient@example.com")).rejects.toMatchObject({ code: "domain_not_verified" });
  });

  it("does not send an unregistered template", async () => {
    await expect(sendTemplateEmail("unknown-template", "recipient@example.com")).rejects.toThrow("not found");
    expect(send).not.toHaveBeenCalled();
  });
});