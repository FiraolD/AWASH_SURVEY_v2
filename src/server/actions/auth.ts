"use server";

import bcrypt from "bcryptjs";
import { eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { db } from "~db/index";
import { users } from "~db/schema";
import { UserError } from "@/lib/action-result";
import { safe } from "@/server/action-utils";
import { auth, signOut } from "@/server/auth";
import { withActor } from "@/server/audit";

async function changePasswordImpl(newPassword: string) {
  const session = await auth();
  if (!session?.user?.id) throw new UserError("Your session has expired. Please sign in again.");

  if (typeof newPassword !== "string" || newPassword.length < 12)
    throw new UserError("Password must be at least 12 characters.");
  if (newPassword.length > 128) throw new UserError("Password is too long.");

  const passwordHash = await bcrypt.hash(newPassword, 10);

  // withActor: the change is attributed to this user in the audit log
  await withActor({ id: session.user.id, email: session.user.email ?? "" }, async (tx) => {
    await tx
      .update(users)
      .set({ passwordHash, mustChangePassword: false })
      .where(eq(users.id, session.user.id));
  });

  revalidatePath("/", "layout");
  return { ok: true as const };
}

export async function changePassword(newPassword: string) {
  return safe(() => changePasswordImpl(newPassword));
}

export async function doSignOut(locale: string) {
  await signOut({ redirectTo: `/${locale}/login` });
}
