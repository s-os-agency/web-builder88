export function canViewIntegrationConfig(
  projectRole: string | null,
  userId: string,
  connectedBy: string | null,
): boolean {
  return projectRole === "owner" || connectedBy === userId;
}
