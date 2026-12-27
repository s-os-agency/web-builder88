import { describe, expect, it } from "vitest";
import { canViewIntegrationConfig } from "@/lib/integration-config-access";

describe("integration config visibility", () => {
  it("allows project owners and the teammate who connected the integration", () => {
    expect(canViewIntegrationConfig("owner", "owner-1", "connector-1")).toBe(true);
    expect(canViewIntegrationConfig("editor", "connector-1", "connector-1")).toBe(true);
  });

  it("does not return a teammate's integration config to another project viewer", () => {
    expect(canViewIntegrationConfig("editor", "viewer-1", "connector-1")).toBe(false);
    expect(canViewIntegrationConfig(null, "viewer-1", null)).toBe(false);
  });
});
