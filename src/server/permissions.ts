import "server-only";
import { auth } from "./auth";
import { eq } from "drizzle-orm";
import { db } from "~db/index";
import { users } from "~db/schema";
import { can, type Capability, type Role } from "@/lib/permissions";
import { isSessionVersionCurrent } from "./session-version";

export { can, type Capability, type Role };

/**
 * The signed-in user, re-checked against the database so account changes and token
 * revocations take effect without waiting for the JWT to expire.
 */
export async function getActiveSession() {
  const session = await auth();
  if (!session?.user?.id) return null;
  const [u] = await db
    .select({
      isActive: users.isActive,
      role: users.role,
      branchId: users.branchId,
      mustChangePassword: users.mustChangePassword,
      sessionVersion: users.sessionVersion,
    })
    .from(users)
    .where(eq(users.id, session.user.id))
    .limit(1);
  if (
    !u ||
    !u.isActive ||
    !isSessionVersionCurrent(session.user.sessionVersion, u.sessionVersion)
  ) {
    return null;
  }
  return {
    ...session.user,
    role: u.role,
    branchId: u.branchId ?? session.user.branchId,
    mustChangePassword: u.mustChangePassword,
  };
}

export async function getAuthorizedSession() {
  const user = await getActiveSession();
  return user && !user.mustChangePassword ? user : null;
}

export async function requireUser() {
  const live = await getActiveSession();

  if (!live) {
    throw new Error("UNAUTHORIZED");
  }
  if (live.mustChangePassword) {
    throw new Error("PASSWORD_CHANGE_REQUIRED");
  }

  return live;
}

export async function requireRole(roles: string | string[]) {
  const user = await requireUser();
  const allowed = Array.isArray(roles) ? roles : [roles];
  
  if (!allowed.includes(user.role)) {
    throw new Error("FORBIDDEN");
  }
  
  return user;
}

// FIX: Added the missing requireCapability function
export async function requireCapability(cap: Capability) {
  const user = await requireUser();
  
  if (!can(user.role, cap)) {
    throw new Error("FORBIDDEN");
  }
  
  return user;
}