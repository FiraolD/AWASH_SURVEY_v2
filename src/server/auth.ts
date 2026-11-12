import NextAuth from "next-auth";
import CredentialsProvider from "next-auth/providers/credentials";
import bcrypt from "bcryptjs";
import { eq } from "drizzle-orm";
import { headers } from "next/headers";
import type { NextRequest } from "next/server";
import { db } from "~db/index";
import { users } from "~db/schema";
import { env } from "@/lib/env";
import { createAuthConfig } from "./auth.config";

async function isHttpsRequest(req?: NextRequest): Promise<boolean> {
  if (req) {
    return (
      req.headers.get("x-forwarded-proto") === "https" ||
      req.nextUrl?.protocol === "https:" ||
      Boolean(env.AUTH_URL?.startsWith("https://"))
    );
  }
  try {
    const h = await headers();
    return (
      h.get("x-forwarded-proto") === "https" ||
      Boolean(env.AUTH_URL?.startsWith("https://"))
    );
  } catch {
    return Boolean(env.AUTH_URL?.startsWith("https://"));
  }
}

export const { handlers, auth, signIn, signOut } = NextAuth(async (req) => {
  const isHttps = await isHttpsRequest(req);
  const baseConfig = createAuthConfig(isHttps);

  return {
    ...baseConfig,
    providers: [
      CredentialsProvider({
        name: "Credentials",
        credentials: {
          username: { label: "Username", type: "text" },
          password: { label: "Password", type: "password" },
        },
        async authorize(credentials) {
          if (!credentials?.username || !credentials?.password) return null;

          const [user] = await db
            .select()
            .from(users)
            .where(eq(users.username, credentials.username as string))
            .limit(1);

          if (!user || !user.isActive) return null;

          const isValid = await bcrypt.compare(
            credentials.password as string,
            user.passwordHash
          );

          if (!isValid) return null;

          try {
            await db
              .update(users)
              .set({ lastLoginAt: new Date() })
              .where(eq(users.id, user.id));
          } catch (dbError) {
            console.error("Failed to update lastLoginAt:", dbError);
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
  };
});