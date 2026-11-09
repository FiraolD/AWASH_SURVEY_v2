import "server-only";
import { auth } from "./auth";

export { can } from "./authorization-policy";
export type { Role, Capability } from "./authorization-policy";
import { can, type Capability } from "./authorization-policy";

/**
 * Resolve the authenticated application user.
 * Privileged access must always originate from a verified Auth.js session;
 * request cookies or client-provided identity values are never trusted.
 */
export async function requireUser() {
  const session = await auth();
  const user = session?.user;
  if (!user?.id || !user.role || typeof user.email !== "string" || !user.email) {
    throw new Error("UNAUTHORIZED");
  }
  return {
    ...user,
    id: user.id,
    role: user.role,
    email: user.email,
  };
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
