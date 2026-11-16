import NextAuth from "next-auth";
import CredentialsProvider from "next-auth/providers/credentials";
import bcrypt from "bcryptjs";
import { eq } from "drizzle-orm";
import { db } from "~db/index";
import { users } from "~db/schema";
import { authConfig } from "./auth.config";
import { clearLoginFailures, loginKey, loginLock, registerLoginFailure } from "./login-throttle";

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
        if (!credentials?.username || !credentials?.password) return null;

        const ip = request?.headers?.get?.("x-forwarded-for")?.split(",")[0]?.trim() ?? "";
        const key = loginKey(String(credentials.username), ip);
        if (loginLock(key).locked) return null; // locked out: do not even check the password

        const [user] = await db
          .select()
          .from(users)
          .where(eq(users.username, credentials.username as string))
          .limit(1);

        if (!user || !user.isActive) {
          registerLoginFailure(key);
          return null;
        }

        const isValid = await bcrypt.compare(
          credentials.password as string,
          user.passwordHash
        );

        if (!isValid) {
          registerLoginFailure(key);
          return null;
        }
        clearLoginFailures(key);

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
          mustChangePassword: user.mustChangePassword,
        };
      },
    }),
  ],
});