import NextAuth from "next-auth";
import CredentialsProvider from "next-auth/providers/credentials";
import bcrypt from "bcryptjs";
import { eq } from "drizzle-orm";
import { db } from "~db/index";
import { users } from "~db/schema";
import { authConfig } from "./auth.config";
import { clearLoginFailures, loginKey, loginLock, registerLoginFailure } from "./login-throttle";
import { env } from "@/lib/env";
import { extractClientIp } from "@/lib/http/client-ip";

export const { handlers, auth, signIn, signOut } = NextAuth({
  ...authConfig,
  providers: [
    CredentialsProvider({
      name: "Credentials",
      credentials: {
        username: { label: "Username", type: "text" },
        password: { label: "Password", type: "password" },
      },
      async authorize(credentials, request) {
        const rawUsername = String(credentials?.username ?? "").trim();
        const rawPassword = String(credentials?.password ?? "");
        if (!rawUsername || !rawPassword) return null;

        const ip = extractClientIp(request?.headers, env.TRUST_PROXY_HEADERS);
        const key = loginKey(rawUsername, ip);
        if ((await loginLock(key)).locked) return null; // locked out: do not even check the password

        let [user] = await db
          .select()
          .from(users)
          .where(eq(users.username, rawUsername))
          .limit(1);

        if (!user && rawUsername !== rawUsername.toLowerCase()) {
          [user] = await db
            .select()
            .from(users)
            .where(eq(users.username, rawUsername.toLowerCase()))
            .limit(1);
        }

        if (!user && rawUsername.includes("@")) {
          [user] = await db
            .select()
            .from(users)
            .where(eq(users.email, rawUsername.toLowerCase()))
            .limit(1);
        }

        if (!user || !user.isActive) {
          await registerLoginFailure(key);
          return null;
        }

        const isValid = await bcrypt.compare(
          credentials.password as string,
          user.passwordHash
        );

        if (!isValid) {
          await registerLoginFailure(key);
          return null;
        }
        await clearLoginFailures(key);

        // FIX: Wrap the update in a try/catch so it doesn't crash the login if the DB query fails
        try {
          await db
            .update(users)
            .set({ lastLoginAt: new Date() })
            .where(eq(users.id, user.id));
        } catch (dbError) {
          console.error("Failed to update lastLoginAt:", dbError);
          // We log the error but allow the login to proceed
        }

        return {
          id: user.id,
          name: user.fullName,
          email: user.email,
          username: user.username,
          role: user.role,
          branchId: user.branchId!,
          branchScope: user.branchScope === "branch" ? "branch" : "all",
          mustChangePassword: user.mustChangePassword,
          tokenVersion: Number(user.tokenVersion ?? 0),
        };
      },
    }),
  ],
});