export function canEditProjectWithVerifiedEmail(
  projectRole: string | null,
  emailVerified: unknown,
): boolean {
  return projectRole === "owner" || (projectRole === "editor" && emailVerified === true);
}

export function canViewProjectWithVerifiedEmail(
  projectRole: string | null,
  emailVerified: unknown,
): boolean {
  return projectRole === "owner" || (projectRole !== null && emailVerified === true);
}

export function canViewIntegrationConfig(
  projectRole: string | null,
  userId: string,
  connectedBy: string | null,
): boolean {
  return projectRole === "owner" || connectedBy === userId;
}

export function canConfigureIntegration(
  projectRole: string | null,
  emailVerified: unknown,
  userId: string,
  existingConnectedBy: string | null,
): boolean {
  if (!canEditProjectWithVerifiedEmail(projectRole, emailVerified)) return false;
  return projectRole === "owner" || existingConnectedBy === null || existingConnectedBy === userId;
}

export function canTestIntegration(
  projectRole: string | null,
  emailVerified: unknown,
  userId: string,
  connectedBy: string | null,
): boolean {
  if (!canEditProjectWithVerifiedEmail(projectRole, emailVerified)) return false;
  return projectRole === "owner" || connectedBy === userId;
}
