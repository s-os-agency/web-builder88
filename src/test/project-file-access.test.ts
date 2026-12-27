import { describe, expect, it } from "vitest";
import { canBulkDeleteProjectFiles } from "@/lib/project-file-access";

describe("bulk project file cleanup authorization", () => {
  it("requires an owner role and a successful role lookup", () => {
    expect(canBulkDeleteProjectFiles("owner", null)).toBe(true);
    expect(canBulkDeleteProjectFiles("editor", null)).toBe(false);
    expect(canBulkDeleteProjectFiles(null, null)).toBe(false);
    expect(canBulkDeleteProjectFiles("owner", new Error("role lookup failed"))).toBe(false);
  });
});
