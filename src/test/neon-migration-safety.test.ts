import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it, vi } from "vitest";
import {
  cleanupUploadedObjectAfterMetadataFailure,
  removeObjectsBeforeMetadata,
} from "@/lib/file-cleanup.server";
import { getNeonObjectStorageConfig } from "@/lib/neon-storage-config.server";
import {
  assertNeonBaselineReady,
  BUILDER88_PREVIEW_BRANCH_ID,
} from "../../scripts/neon-migration-gate.mjs";

const root = process.cwd();

describe("Neon migration baseline gate", () => {
  it("keeps application blocked unless the isolated preview baseline, Neon ledger, and parity are all proven", () => {
    expect(() =>
      assertNeonBaselineReady({
        branchId: BUILDER88_PREVIEW_BRANCH_ID,
        neonLedgerPresent: false,
        baselineRecorded: false,
        originalDataParityProven: false,
      }),
    ).toThrow(/no Neon-specific migration ledger/);
    expect(() =>
      assertNeonBaselineReady({
        branchId: BUILDER88_PREVIEW_BRANCH_ID,
        neonLedgerPresent: true,
        baselineRecorded: true,
        originalDataParityProven: false,
      }),
    ).toThrow(/original-data parity/);
    expect(() =>
      assertNeonBaselineReady({
        branchId: "br-cold-frost-bdp6g1p4",
        neonLedgerPresent: true,
        baselineRecorded: true,
        originalDataParityProven: true,
      }),
    ).toThrow(/isolated preview branch/);
    expect(
      assertNeonBaselineReady({
        branchId: BUILDER88_PREVIEW_BRANCH_ID,
        neonLedgerPresent: true,
        baselineRecorded: true,
        originalDataParityProven: true,
      }),
    ).toBe(true);
  });

  it("records migration execution as disabled and removes runnable preview migration entry points", () => {
    const manifest = JSON.parse(
      readFileSync(resolve(root, "drizzle/neon-preview/manifest.json"), "utf8"),
    );
    const packageJson = JSON.parse(readFileSync(resolve(root, "package.json"), "utf8"));
    const journal = JSON.parse(
      readFileSync(resolve(root, "drizzle/migrations/meta/_journal.json"), "utf8"),
    );
    expect(manifest.applyEnabled).toBe(false);
    expect(manifest.baseline).toMatchObject({
      verified: false,
      neonLedgerPresent: false,
      originalDataParityProven: false,
    });
    expect(journal.entries.map((entry: { tag: string }) => entry.tag)).toEqual([
      "0000_build88_schema",
      "0001_real_integrations_skills_plugins_uploads",
      "0002_restrict_profiles_read_policy",
      "0003_migration",
    ]);
    expect(
      Object.entries(packageJson.scripts).some(([name, command]) =>
        /migrate-neon-preview|db:migrate|drizzle-kit\s+migrate/i.test(`${name} ${command}`),
      ),
    ).toBe(false);
    expect(existsSync(resolve(root, "scripts/migrate-neon-preview.mjs"))).toBe(false);
  });
});

describe("Neon object-storage configuration", () => {
  const valid = {
    NEON_OBJECT_STORAGE_BUCKET: "build88-files",
    AWS_ENDPOINT_URL_S3: "https://br-dry-math-bdviqn7h.storage.c-8.us-east-2.aws.neon.tech",
    AWS_REGION: "us-east-2",
    AWS_ACCESS_KEY_ID: "preview-access-key",
    AWS_SECRET_ACCESS_KEY: "preview-secret-key",
  };

  it("requires an explicit bucket and endpoint and returns validated settings", () => {
    expect(getNeonObjectStorageConfig(valid)).toEqual({
      bucket: "build88-files",
      endpoint: valid.AWS_ENDPOINT_URL_S3,
      region: "us-east-2",
      accessKeyId: "preview-access-key",
      secretAccessKey: "preview-secret-key",
    });
    expect(() => getNeonObjectStorageConfig({ ...valid, NEON_OBJECT_STORAGE_BUCKET: "" })).toThrow(
      /NEON_OBJECT_STORAGE_BUCKET/,
    );
  });

  it("fails closed on non-HTTPS endpoints, invalid bucket names, and missing credentials", () => {
    expect(() =>
      getNeonObjectStorageConfig({ ...valid, AWS_ENDPOINT_URL_S3: "http://localhost:9000" }),
    ).toThrow(/HTTPS/);
    expect(() =>
      getNeonObjectStorageConfig({ ...valid, NEON_OBJECT_STORAGE_BUCKET: "Build88_Files" }),
    ).toThrow(/valid lowercase S3 bucket/);
    expect(() => getNeonObjectStorageConfig({ ...valid, AWS_SECRET_ACCESS_KEY: "" })).toThrow(
      /credentials are not configured/,
    );
  });
});

describe("project file cleanup ordering", () => {
  it("removes each object before deleting its metadata", async () => {
    const actions: string[] = [];
    await removeObjectsBeforeMetadata(
      ["a", "b"],
      async (file) => {
        actions.push(`object:${file}`);
      },
      async () => {
        actions.push("metadata");
      },
    );
    expect(actions).toEqual(["object:a", "object:b", "metadata"]);
  });

  it("leaves metadata intact and stops after an object deletion failure", async () => {
    const removeMetadata = vi.fn(async () => undefined);
    const removeObject = vi.fn(async (file: string) => {
      if (file === "a") throw new Error("object store unavailable");
    });
    await expect(
      removeObjectsBeforeMetadata(["a", "b"], removeObject, removeMetadata),
    ).rejects.toThrow("object store unavailable");
    expect(removeObject).toHaveBeenCalledTimes(1);
    expect(removeMetadata).not.toHaveBeenCalled();
  });

  it("does not issue metadata deletion for an empty file list", async () => {
    const removeMetadata = vi.fn(async () => undefined);
    await removeObjectsBeforeMetadata([], async () => undefined, removeMetadata);
    expect(removeMetadata).not.toHaveBeenCalled();
  });

  it("preserves the metadata failure after successful uploaded-object cleanup", async () => {
    const metadataError = new Error("metadata insert failed");
    const removeObject = vi.fn(async () => undefined);
    const thrown = await cleanupUploadedObjectAfterMetadataFailure(
      removeObject,
      metadataError,
    ).catch((error: unknown) => error);
    expect(thrown).toBe(metadataError);
    expect(removeObject).toHaveBeenCalledOnce();
  });

  it("surfaces both failures when uploaded-object cleanup also fails", async () => {
    const metadataError = new Error("metadata insert failed");
    const cleanupError = new Error("object store unavailable");
    const thrown = await cleanupUploadedObjectAfterMetadataFailure(async () => {
      throw cleanupError;
    }, metadataError).catch((error: unknown) => error);
    expect(thrown).toBeInstanceOf(AggregateError);
    expect((thrown as AggregateError).message).toMatch(/metadata insertion failed/);
    expect((thrown as AggregateError).errors).toEqual([metadataError, cleanupError]);
  });
});
