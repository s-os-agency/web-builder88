import assert from "node:assert/strict";
import { readdir, readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { assertNeonBaselineReady } from "./neon-migration-gate.mjs";

const root = process.cwd();
const migrationDir = resolve(root, "drizzle/migrations");
const journalPath = resolve(migrationDir, "meta/_journal.json");
const journal = JSON.parse(await readFile(journalPath, "utf8"));
const expectedLegacyTags = [
  "0000_build88_schema",
  "0001_real_integrations_skills_plugins_uploads",
  "0002_restrict_profiles_read_policy",
  "0003_migration",
];
const migrationFiles = (await readdir(migrationDir))
  .filter((name) => /^\d{4}_.+\.sql$/.test(name))
  .sort();

assert.equal(journal.dialect, "postgresql", "Legacy journal must target PostgreSQL.");
assert.deepEqual(
  journal.entries.map((entry) => entry.tag),
  expectedLegacyTags,
  "Keep the legacy 0000–0003 journal unchanged; Neon candidates must remain unregistered until a Neon baseline/ledger exists.",
);
for (const [idx, entry] of journal.entries.entries()) {
  assert.equal(entry.idx, idx, `Legacy journal index ${idx} must be contiguous.`);
  assert.equal(
    entry.version,
    journal.version,
    `Migration ${entry.tag} has a mismatched format version.`,
  );
}

const manifest = JSON.parse(
  await readFile(resolve(root, "drizzle/neon-preview/manifest.json"), "utf8"),
);
assert.equal(manifest.format, "builder88-neon-preview-migrations-v1");
assert.equal(manifest.status, "blocked_pending_baseline_ledger_and_parity");
assert.equal(manifest.target.provider, "Neon");
assert.equal(manifest.target.branchId, "br-dry-math-bdviqn7h");
assert.equal(manifest.target.productionAllowed, false);
assert.equal(manifest.baseline.verified, false);
assert.equal(manifest.baseline.neonLedgerPresent, false);
assert.equal(manifest.baseline.originalDataParityProven, false);
assert.equal(manifest.applyEnabled, false, "Manifest must not enable migration execution.");
for (const tag of [
  "0004_neon_builder88_schema",
  "0005_neon_server_runtime",
  "0006_neon_auth_rls_hardening",
]) {
  assert.ok(
    !journal.entries.some((entry) => entry.tag === tag),
    `${tag} must remain unregistered/unapplied.`,
  );
}

const packageJson = JSON.parse(await readFile(resolve(root, "package.json"), "utf8"));
for (const [name, command] of Object.entries(packageJson.scripts ?? {})) {
  assert.ok(
    !/migrate-neon-preview|db:migrate|drizzle-kit\s+migrate/i.test(`${name} ${command}`),
    `Runnable migration script is enabled: ${name}`,
  );
}
assert.ok(
  !(await readdir(resolve(root, "scripts"))).includes("migrate-neon-preview.mjs"),
  "Preview migration runner must not exist.",
);
for (const input of [
  {
    branchId: "br-dry-math-bdviqn7h",
    neonLedgerPresent: false,
    baselineRecorded: false,
    originalDataParityProven: false,
  },
  {
    branchId: "br-dry-math-bdviqn7h",
    neonLedgerPresent: true,
    baselineRecorded: true,
    originalDataParityProven: false,
  },
  {
    branchId: "br-cold-frost-bdp6g1p4",
    neonLedgerPresent: true,
    baselineRecorded: true,
    originalDataParityProven: true,
  },
]) {
  assert.throws(
    () => assertNeonBaselineReady(input),
    /blocked|must be the isolated preview branch/i,
  );
}
assert.equal(
  assertNeonBaselineReady({
    branchId: "br-dry-math-bdviqn7h",
    neonLedgerPresent: true,
    baselineRecorded: true,
    originalDataParityProven: true,
  }),
  true,
  "Only a future, explicitly verified preview baseline can pass the pure gate.",
);

const forbidden = [
  ["row deletion", /\bDELETE\s+FROM\b/i],
  ["truncate", /\bTRUNCATE\b/i],
  ["table/schema/database drop", /\bDROP\s+(?:TABLE|SCHEMA|DATABASE)\b/i],
  ["column drop", /\bALTER\s+TABLE\b[\s\S]*?\bDROP\s+COLUMN\b/i],
];
for (const filename of migrationFiles) {
  const sql = (await readFile(resolve(migrationDir, filename), "utf8"))
    .replace(/--[^\n]*/g, "")
    .replace(/\/\*[\s\S]*?\*\//g, "");
  for (const [label, pattern] of forbidden) {
    assert.ok(!pattern.test(sql), `${filename} contains a prohibited ${label} operation.`);
  }
}
const migration0001 = await readFile(
  resolve(migrationDir, "0001_real_integrations_skills_plugins_uploads.sql"),
  "utf8",
);
assert.ok(
  !/\bDELETE\s+FROM\s+public\.integrations\b/i.test(migration0001),
  "Legacy integration migration must preserve existing rows.",
);
const hardening = await readFile(resolve(migrationDir, "0006_neon_auth_rls_hardening.sql"), "utf8");
for (const required of [
  "emailVerified",
  "projects_owner_id_immutable",
  "int view owner or connector",
  "integrations owner or connector update",
  "integrations owner or connector delete",
]) {
  assert.ok(hardening.includes(required), `Auth/RLS hardening candidate is missing ${required}.`);
}

const rollbackDoc = await readFile(resolve(root, "docs/NEON-PREVIEW-MIGRATIONS.md"), "utf8");
assert.ok(
  rollbackDoc.includes("BLOCKED"),
  "Docs must clearly state migration execution is blocked.",
);
assert.ok(
  rollbackDoc.includes("original-data parity"),
  "Docs must require original-data parity before migration execution.",
);
assert.ok(
  rollbackDoc.includes("Rollback is application-only"),
  "Rollback guidance must preserve additive database schema.",
);

console.log(
  `Static migration safety checks passed: ${journal.entries.length} legacy entries unchanged; Neon apply remains blocked; migration runner absent; destructive SQL checks passed.`,
);
