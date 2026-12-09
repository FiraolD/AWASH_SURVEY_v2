"use server";

import bcrypt from "bcryptjs";
import { eq } from "drizzle-orm";
import { AuthError } from "next-auth";
import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { users } from "~db/schema";
import { UserError } from "@/lib/action-result";
import { env } from "@/lib/env";
import { extractClientIp } from "@/lib/http/client-ip";
import { isLocale } from "@/lib/i18n";
import { safe } from "@/server/action-utils";
import { auth, signIn, signOut } from "@/server/auth";
import { withActor } from "@/server/audit";
import { loginKey, loginLock } from "@/server/login-throttle";

export type LoginFormState = {
  invalid?: boolean;
  lockedMinutes?: number;
  username?: string;
};

export async function loginWithCredentials(
  _prevState: LoginFormState,
  formData: FormData,
): Promise<LoginFormState> {
  const username = String(formData.get("username") ?? "");
  const password = String(formData.get("password") ?? "");
  const rawLocale = String(formData.get("locale") ?? "am");
  const rawReturnTo = String(formData.get("returnTo") ?? "");
  const trimmedUsername = username.trim();

  const safeLocale = isLocale(rawLocale) ? rawLocale : "am";
  const safeReturnTo =
    rawReturnTo === "/console" ||
    (rawReturnTo.startsWith(`/${safeLocale}/`) && !rawReturnTo.startsWith("//"))
      ? rawReturnTo
      : `/${safeLocale}/reports`;

  const ip = extractClientIp(await headers(), env.TRUST_PROXY_HEADERS);
  const lock = await loginLock(loginKey(trimmedUsername, ip));
  if (lock.locked) {
    return { invalid: false, lockedMinutes: lock.minutes, username };
  }

  try {
    await signIn("credentials", {
      username: trimmedUsername,
      password,
      redirect: false,
    });
  } catch (err) {
    if (err instanceof AuthError) {
      const updatedLock = await loginLock(loginKey(trimmedUsername, ip));
      if (updatedLock.locked) {
        return { invalid: false, lockedMinutes: updatedLock.minutes, username };
      }
      return { invalid: true, lockedMinutes: 0, username };
    }
    throw err;
  }

  redirect(safeReturnTo);
}

async function changePasswordImpl(newPassword: string) {
  const session = await auth();
  if (!session?.user?.id) throw new UserError("Your session has expired. Please sign in again.");

  if (typeof newPassword !== "string" || newPassword.length < 12)
    throw new UserError("Password must be at least 12 characters.");
  if (newPassword.length > 128) throw new UserError("Password is too long.");

  const passwordHash = await bcrypt.hash(newPassword, 10);

  // withActor: the change is attributed to this user in the audit log
  await withActor({ id: session.user.id, email: session.user.email ?? "" }, async (tx) => {
    const [cur] = await tx
      .select({ tokenVersion: users.tokenVersion })
      .from(users)
      .where(eq(users.id, session.user.id))
      .limit(1);
    const nextTokenVersion = Number(cur?.tokenVersion ?? 0) + 1;
    await tx
      .update(users)
      .set({
        passwordHash,
        mustChangePassword: false,
        tokenVersion: nextTokenVersion,
      })
      .where(eq(users.id, session.user.id));
  });

  revalidatePath("/", "layout");
  return { ok: true as const };
}

export async function changePassword(newPassword: string) {
  return safe(() => changePasswordImpl(newPassword));
}

export async function doSignOut(locale: string) {
  const safeLocale = isLocale(locale) ? locale : "am";
  await signOut({ redirectTo: `/${safeLocale}/login` });
}
