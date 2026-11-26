import { describe, it, expect } from "vitest";
import { commandMenu, goalProgress, parseCommand, parseGoalPlan } from "@/lib/commands";

describe("slash commands", () => {
  it("leaves plain messages alone", () => {
    expect(parseCommand("Add a login page")).toBeNull();
  });
  it("reads /goal with its objective", () => {
    expect(parseCommand("/goal a booking site with reminders")).toEqual({ kind: "command", name: "goal", param: null, arg: "a booking site with reminders" });
  });
  it("reads /skill:name with a request", () => {
    expect(parseCommand("/skill:arabic-rtl translate the menu")).toEqual({ kind: "command", name: "skill", param: "arabic-rtl", arg: "translate the menu" });
  });
  it("reads /plugin:google_sheets", () => {
    expect(parseCommand("/plugin:google_sheets")).toEqual({ kind: "command", name: "plugin", param: "google_sheets", arg: "" });
  });
  it("flags unknown commands instead of sending them to the AI", () => {
    expect(parseCommand("/deploy now")).toEqual({ kind: "unknown", raw: "/deploy" });
  });
  it("filters the menu by what was typed, prefix matches first", () => {
    const items = commandMenu("/go");
    expect(items[0]?.label).toBe("/goal");
    expect(commandMenu("/goal something")).toEqual([]);
  });
});

describe("goal plans", () => {
  it("parses a fenced JSON plan", () => {
    const plan = parseGoalPlan('```json\n{"summary":"A shop","steps":[{"title":"Catalog","prompt":"Build the product grid"},{"title":"Cart","prompt":"Add a cart"}]}\n```');
    expect(plan?.steps.map((s) => s.title)).toEqual(["Catalog", "Cart"]);
    expect(plan?.summary).toBe("A shop");
  });
  it("caps plans at 8 steps", () => {
    const steps = Array.from({ length: 12 }, (_, i) => ({ title: `S${i}`, prompt: "do it" }));
    expect(parseGoalPlan(JSON.stringify({ steps }))?.steps).toHaveLength(8);
  });
  it("rejects replies without usable steps", () => {
    expect(parseGoalPlan("Sure! Here's what I'd do.")).toBeNull();
    expect(parseGoalPlan('{"steps":[]}')).toBeNull();
  });
  it("reports progress from finished steps", () => {
    expect(goalProgress({ objective: "x", summary: "", finished: false, steps: [
      { title: "a", prompt: "a", status: "done" }, { title: "b", prompt: "b", status: "running" },
      { title: "c", prompt: "c", status: "pending" }, { title: "d", prompt: "d", status: "done" },
    ] })).toBe(50);
  });
});

describe("built-in skills", () => {
  it("every built-in skill can be used as /skill:<key>", async () => {
    const { BUILTIN_SKILLS } = await import("@/lib/skills");
    const keys = BUILTIN_SKILLS.map((s) => s.key);
    expect(new Set(keys).size).toBe(keys.length);
    for (const k of keys) {
      expect(parseCommand(`/skill:${k} build it`)).toEqual({ kind: "command", name: "skill", param: k, arg: "build it" });
    }
  });
});

describe("design themes", () => {
  it("every theme pulls in a real built-in skill", async () => {
    const { THEMES } = await import("@/lib/themes");
    const { builtinSkill } = await import("@/lib/skills");
    for (const t of THEMES) expect(builtinSkill(t.skill)?.key).toBe(t.skill);
  });
});
