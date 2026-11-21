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

export const ROLE_CAPABILITIES: Record<Role, readonly Capability[]> = {
  admin: [
    "reports.view",
    "reports.edit",
    "reports.finalize",
    "reports.reopen",
    "reports.void",
    "parts.view",
    "parts.edit",
    "users.manage",
    "audit.view",
    "sql.run",
  ],
  supervisor: [
    "reports.view",
    "reports.edit",
    "reports.finalize",
    "reports.reopen",
    "reports.void",
    "parts.view",
    "parts.edit",
  ],
  surveyor: [
    "reports.view",
    "reports.edit",
    "reports.finalize",
    "reports.reopen",
  ],
};

export function can(role: Role | string | undefined, cap: Capability): boolean {
  if (!role) return false;
  return ROLE_CAPABILITIES[role as Role]?.includes(cap) ?? false;
}
