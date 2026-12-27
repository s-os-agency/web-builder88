export const BUILDER88_PREVIEW_BRANCH_ID = "br-dry-math-bdviqn7h";

export function assertNeonBaselineReady({
  branchId,
  neonLedgerPresent,
  baselineRecorded,
  originalDataParityProven,
}) {
  if (branchId !== BUILDER88_PREVIEW_BRANCH_ID) {
    throw new Error(
      `Neon migration target must be the isolated preview branch ${BUILDER88_PREVIEW_BRANCH_ID}.`,
    );
  }
  if (!neonLedgerPresent)
    throw new Error(
      "Neon migration is blocked: the preview branch has no Neon-specific migration ledger.",
    );
  if (!baselineRecorded)
    throw new Error(
      "Neon migration is blocked: the current preview schema has not been recorded as a verified baseline.",
    );
  if (!originalDataParityProven)
    throw new Error("Neon migration is blocked until original-data parity is proven.");
  return true;
}
