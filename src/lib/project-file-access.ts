export function canBulkDeleteProjectFiles(role: string | null, rpcError: unknown): boolean {
  return !rpcError && role === "owner";
}
