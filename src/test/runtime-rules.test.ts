import { describe, it, expect } from "vitest";
import { isDue, renderTemplate, isValidEventName } from "@/lib/automation-shared";
import { isActionAllowed } from "@/lib/plugins";
import { parseSpreadsheetId } from "@/lib/connectors";
import { inlineSafe, isValidStoragePath, safeFileName } from "@/lib/files";
import { buildInstructions } from "@/lib/prompt";

describe("plugin gating for generated apps", () => {
  it("blocks Slack calls unless the Slack plugin is on", () => {
    expect(isActionAllowed("slack.send", [])).toBe(false);
    expect(isActionAllowed("slack.send", ["slack"])).toBe(true);
  });
  it("needs the Cloud database plugin for records", () => {
    expect(isActionAllowed("db.add", ["slack"])).toBe(false);
    expect(isActionAllowed("db.add", ["cloud_db"])).toBe(true);
  });
  it("always allows automation events", () => {
    expect(isActionAllowed("emit", [])).toBe(true);
  });
  it("rejects unknown actions", () => {
    expect(isActionAllowed("secrets.read", ["cloud_db", "slack"])).toBe(false);
  });
});

describe("automation templates and schedules", () => {
  it("fills {{fields}} from event data", () => {
    expect(renderTemplate("New signup: {{name}} ({{email}})", { name: "Sam", email: "sam@x.com" })).toBe("New signup: Sam (sam@x.com)");
  });
  it("blanks missing fields and reads nested ones", () => {
    expect(renderTemplate("{{missing}}|{{order.total}}", { order: { total: 42 } })).toBe("|42");
  });
  it("only accepts simple event names", () => {
    expect(isValidEventName("tasks.added")).toBe(true);
    expect(isValidEventName("drop table;")).toBe(false);
  });
  it("runs daily schedules once a day", () => {
    const now = new Date("2026-05-02T09:00:00Z");
    expect(isDue("daily", null, now)).toBe(true);
    expect(isDue("daily", "2026-05-02T08:00:00Z", now)).toBe(false);
    expect(isDue("daily", "2026-05-01T09:00:00Z", now)).toBe(true);
    expect(isDue("hourly", "2026-05-02T08:00:00Z", now)).toBe(true);
    expect(isDue("weekly", "2026-04-28T09:00:00Z", now)).toBe(false);
    expect(isDue("sometimes", null, now)).toBe(false);
  });
});

describe("integration settings", () => {
  it("pulls the spreadsheet id out of a Google Sheets link", () => {
    expect(parseSpreadsheetId("https://docs.google.com/spreadsheets/d/1BxiMVs0XRA5nFMdKvBdBZjgmUUqptlbs74OgVE2upms/edit#gid=0")).toBe("1BxiMVs0XRA5nFMdKvBdBZjgmUUqptlbs74OgVE2upms");
    expect(parseSpreadsheetId("not a sheet")).toBeNull();
  });
});

describe("uploaded files", () => {
  const pid = "6b82c6d1-a786-4aaa-9e43-fa078d75df2b";
  const fid = "0b0e1c2d-1111-4222-8333-944455556666";
  it("only serves paths inside a project's folders", () => {
    expect(isValidStoragePath(`${pid}/uploads/${fid}-photo.png`)).toBe(true);
    expect(isValidStoragePath(`${pid}/../secrets/${fid}-x`)).toBe(false);
    expect(isValidStoragePath(`${pid}/other/${fid}-photo.png`)).toBe(false);
  });
  it("never renders HTML or SVG uploads inline", () => {
    expect(inlineSafe("image/png")).toBe(true);
    expect(inlineSafe("text/html")).toBe(false);
    expect(inlineSafe("image/svg+xml")).toBe(false);
  });
  it("cleans file names", () => {
    expect(safeFileName("My Résumé (final).pdf")).toBe("My-Resume-final.pdf");
  });
});

describe("AI instructions", () => {
  it("documents only the enabled plugins and includes skills", () => {
    const t = buildInstructions({ mode: "build", plugins: ["slack"], skills: [{ title: "Brand voice", instructions: "Be playful." }] });
    expect(t).toContain("Builder88.slack.send");
    expect(t).not.toContain("Builder88.db.collection");
    expect(t).toContain("### Brand voice");
  });
  it("keeps discuss mode code-free", () => {
    expect(buildInstructions({ mode: "discuss", plugins: ["slack"], skills: [] })).toContain("NEVER output code");
  });
});
