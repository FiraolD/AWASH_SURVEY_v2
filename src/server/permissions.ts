import "server-only";
import * as React from "react";
import { NextResponse } from "next/server";
import { auth } from "./auth";
import { eq } from "drizzle-orm";
import { db } from "~db/index";
import { users } from "~db/schema";
import {
  can,
  getSupervisorBranchRestriction,
  type Capability,
  type Role,
} from "@/lib/permissions";

export { can, getSupervisorBranchRestriction, type Capability, type Role };

export type ActiveSessionUser = {
  id: string;
  name?: string | null;
  email?: string | null;
  role: string;
  branchId: number;
  branchScope: "all" | "branch";
  username: string;
  mustChangePassword: boolean;
  tokenVersion: number;
};

const requestCache: <T extends (...args: never[]) => unknown>(fn: T) => T =
  typeof (React as unknown as { cache?: <T>(fn: T) => T }).cache === "function"
    ? (React as unknown as { cache: <T>(fn: T) => T }).cache
    : <T>(fn: T) => fn;

/**
 * The signed-in user, re-checked against the database once per server request:
 * a deactivated, deleted, or token-revoked account loses access immediately,
 * and role/branch/scope changes apply at once without duplicate DB round-trips
 * across layout + page Server Components.
 */
export const getActiveSession = requestCache(
  async (): Promise<ActiveSessionUser | null> => {
    const session = await auth();
    if (!session?.user?.id) return null;
    const [u] = await db
      .select({
        isActive: users.isActive,
        role: users.role,
        branchId: users.branchId,
        branchScope: users.branchScope,
        mustChangePassword: users.mustChangePassword,
        tokenVersion: users.tokenVersion,
      })
      .from(users)
      .where(eq(users.id, session.user.id))
      .limit(1);

    if (!u || !u.isActive) return null;

    const sessionTokenVersion = Number(session.user.tokenVersion ?? 0);
    const dbTokenVersion = Number(u.tokenVersion ?? 0);
    if (sessionTokenVersion !== dbTokenVersion) {
      return null;
    }

    return {
      ...session.user,
      role: u.role,
      branchId: u.branchId ?? session.user.branchId,
      branchScope: u.branchScope === "branch" ? "branch" : "all",
      mustChangePassword: u.mustChangePassword,
      tokenVersion: dbTokenVersion,
    };
  },
);

export async function requireUser(): Promise<ActiveSessionUser> {
  const live = await getActiveSession();

  if (!live) {
    throw new Error("UNAUTHORIZED");
  }

  return live;
}

export async function requireRole(roles: string | string[]): Promise<ActiveSessionUser> {
  const user = await requireUser();
  const allowed = Array.isArray(roles) ? roles : [roles];

  if (!allowed.includes(user.role)) {
    throw new Error("FORBIDDEN");
  }

  return user;
}

export async function requireCapability(cap: Capability): Promise<ActiveSessionUser> {
  const user = await requireUser();

  if (!can(user.role, cap)) {
    throw new Error("FORBIDDEN");
  }

  return user;
}

/**
 * Live API guard enforcing active account, valid tokenVersion, password-rotation
 * completion, and optional role/capability restrictions.
 */
export async function requireApiSession(opts?: {
  allowPasswordChange?: boolean;
  roles?: string[];
  capability?: Capability;
}): Promise<
  | { user: ActiveSessionUser; response: null }
  | { user: null; response: NextResponse }
> {
  const user = await getActiveSession();
  if (!user) {
    return {
      user: null,
      response: NextResponse.json({ error: "Unauthorized" }, { status: 401 }),
    };
  }

  if (!opts?.allowPasswordChange && user.mustChangePassword) {
    return {
      user: null,
      response: NextResponse.json(
        { error: "Password rotation required before accessing APIs." },
        { status: 403 },
      ),
    };
  }

  if (opts?.roles && !opts.roles.includes(user.role)) {
    return {
      user: null,
      response: NextResponse.json({ error: "Forbidden" }, { status: 403 }),
    };
  }

  if (opts?.capability && !can(user.role, opts.capability)) {
    return {
      user: null,
      response: NextResponse.json({ error: "Forbidden" }, { status: 403 }),
    };
  }

  return { user, response: null };
}