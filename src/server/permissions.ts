import "server-only";
import { auth } from "./auth";
import { eq } from "drizzle-orm";
import { db } from "~db/index";
import { users } from "~db/schema";
import { can, type Capability, type Role } from "@/lib/permissions";

export { can, type Capability, type Role };

/**
 * The signed-in user, re-checked against the database: a deactivated or deleted account loses access
 * immediately (the JWT alone stays valid until it expires), and role/branch changes apply at once.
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
    })
    .from(users)
    .where(eq(users.id, session.user.id))
    .limit(1);
  if (!u || !u.isActive) return null;
  return {
    ...session.user,
    role: u.role,
    branchId: u.branchId ?? session.user.branchId,
    mustChangePassword: u.mustChangePassword,
  };
}

export async function requireUser() {
  const live = await getActiveSession();

  if (!live) {
    throw new Error("UNAUTHORIZED");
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