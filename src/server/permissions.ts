import "server-only";
import { auth } from "./auth";
import { eq } from "drizzle-orm";
import { db } from "~db/index";
import { users } from "~db/schema";
import { isConsoleAuthed } from "./console-auth";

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
 * The signed-in user, re-checked against the database: a deactivated or deleted account loses access
 * immediately (the JWT alone stays valid until it expires), and role/branch changes apply at once.
 */
export async function getActiveSession() {
  const session = await auth();
  if (!session?.user?.id) return null;
  const [u] = await db
    .select({ isActive: users.isActive, role: users.role, branchId: users.branchId })
    .from(users)
    .where(eq(users.id, session.user.id))
    .limit(1);
  if (!u || !u.isActive) return null;
  return { ...session.user, role: u.role, branchId: u.branchId ?? session.user.branchId };
}

export async function requireUser() {
  const live = await getActiveSession();

  if (!live) {
    // The /console page has its own password and a SIGNED cookie (see console-auth.ts).
    if (await isConsoleAuthed()) {
      return {
        id: "00000000-0000-0000-0000-000000000000",
        email: "console@system.local",
        role: "admin",
        name: "Console Admin",
      } as any;
    }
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