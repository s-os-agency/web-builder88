import { describe, expect, it } from "vitest";
import {
  canConfigureIntegration,
  canEditProjectWithVerifiedEmail,
  canTestIntegration,
  canViewIntegrationConfig,
  canViewProjectWithVerifiedEmail,
} from "@/lib/integration-config-access";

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

describe("verified project-member access", () => {
  it("allows owners and verified editors, but fails closed for unverified or unknown roles", () => {
    expect(canEditProjectWithVerifiedEmail("owner", false)).toBe(true);
    expect(canEditProjectWithVerifiedEmail("editor", true)).toBe(true);
    expect(canEditProjectWithVerifiedEmail("editor", false)).toBe(false);
    expect(canEditProjectWithVerifiedEmail("editor", undefined)).toBe(false);
    expect(canEditProjectWithVerifiedEmail("viewer", true)).toBe(false);
    expect(canEditProjectWithVerifiedEmail(null, true)).toBe(false);
    expect(canViewProjectWithVerifiedEmail("owner", false)).toBe(true);
    expect(canViewProjectWithVerifiedEmail("viewer", true)).toBe(true);
    expect(canViewProjectWithVerifiedEmail("viewer", false)).toBe(false);
    expect(canViewProjectWithVerifiedEmail(null, true)).toBe(false);
  });
});

describe("integration mutation access", () => {
  it("lets owners configure integrations and verified editors configure only new or their own", () => {
    expect(canConfigureIntegration("owner", false, "owner-1", "connector-1")).toBe(true);
    expect(canConfigureIntegration("editor", true, "editor-1", null)).toBe(true);
    expect(canConfigureIntegration("editor", true, "editor-1", "editor-1")).toBe(true);
    expect(canConfigureIntegration("editor", true, "editor-1", "connector-1")).toBe(false);
    expect(canConfigureIntegration("editor", false, "editor-1", null)).toBe(false);
  });

  it("limits external integration tests to owners or the verified connector", () => {
    expect(canTestIntegration("owner", false, "owner-1", "connector-1")).toBe(true);
    expect(canTestIntegration("editor", true, "connector-1", "connector-1")).toBe(true);
    expect(canTestIntegration("editor", true, "editor-1", "connector-1")).toBe(false);
    expect(canTestIntegration("editor", false, "connector-1", "connector-1")).toBe(false);
    expect(canTestIntegration(null, true, "viewer-1", null)).toBe(false);
  });
});
