import "server-only";
import { auth } from "./auth";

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

const MATRIX: Record<Role, Capability[]> = {
  admin: [
    "reports.view", "reports.edit", "reports.finalize", "reports.reopen", "reports.void",
    "parts.view", "parts.edit", "users.manage", "audit.view", "sql.run"
  ],
  supervisor: [
    "reports.view", "reports.edit", "reports.finalize", "reports.reopen", "reports.void",
    "parts.view", "parts.edit"
  ],
  surveyor: [
    "reports.view", "reports.edit", "reports.finalize", "reports.reopen"
  ],
};

export function can(role: Role | string | undefined, cap: Capability): boolean {
  if (!role) return false;
  return MATRIX[role as Role]?.includes(cap) ?? false;
}

/**
 * Resolve the authenticated application user.
 * Privileged access must always originate from a verified Auth.js session;
 * request cookies or client-provided identity values are never trusted.
 */
export async function requireUser() {
  const session = await auth();
  if (!session?.user?.id || !session.user.role) {
    throw new Error("UNAUTHORIZED");
  }
  return session.user;
}

export async function requireRole(roles: string | string[]) {
  const user = await requireUser();
  const allowed = Array.isArray(roles) ? roles : [roles];

  if (!allowed.includes(user.role)) {
    throw new Error("FORBIDDEN");
  }

  return user;
}

export async function requireCapability(cap: Capability) {
  const user = await requireUser();

  if (!can(user.role, cap)) {
    throw new Error("FORBIDDEN");
  }

  return user;
}
