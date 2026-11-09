export type Role = "admin" | "supervisor" | "surveyor";

export type Capability =
  | "reports.view"
  | "reports.edit"
  | "reports.finalize"
  | "reports.reopen"
  | "reports.void"
  | "parts.view"
  | "parts.edit"
  | "users.manage"
  | "audit.view"
  | "sql.run";

const MATRIX: Record<Role, readonly Capability[]> = {
  admin: [
    "reports.view", "reports.edit", "reports.finalize", "reports.reopen", "reports.void",
    "parts.view", "parts.edit", "users.manage", "audit.view", "sql.run",
  ],
  supervisor: [
    "reports.view", "reports.edit", "reports.finalize", "reports.reopen", "reports.void",
    "parts.view", "parts.edit",
  ],
  surveyor: ["reports.view", "reports.edit", "reports.finalize", "reports.reopen"],
};

export function can(role: Role | string | undefined, capability: Capability): boolean {
  if (!role) return false;
  return MATRIX[role as Role]?.includes(capability) ?? false;
}

/** Surveyors are scoped to reports they own; supervisors/admins use their wider policy. */
export function canAccessReport(
  role: Role | string | undefined,
  userId: string,
  reportOwnerId: string,
): boolean {
  if (!role) return false;
  return role !== "surveyor" || userId === reportOwnerId;
}

/** Only administrators may move a report between branches. */
export function canChangeReportBranch(role: Role | string | undefined): boolean {
  return role === "admin";
}

/** Bulk item mutations must be confined to exactly one report. */
export function isSingleReportSelection(reportIds: readonly string[]): boolean {
  return reportIds.length > 0 && new Set(reportIds).size === 1;
}
