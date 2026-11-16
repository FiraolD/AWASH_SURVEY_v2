import type { NextAuthConfig } from "next-auth";
import { env } from "@/lib/env";

export const authConfig = {
  secret: env.AUTH_SECRET,
  trustHost: true,
  pages: {
    signIn: "/am/login",
  },
  // sessions end after SESSION_HOURS (default 12) so a lost phone or a deactivated account cannot linger
  session: { strategy: "jwt", maxAge: Number(process.env.SESSION_HOURS ?? 12) * 3600 },
  callbacks: {
    async jwt({ token, user }) {
      if (user) {
        token.id = user.id;
        token.role = user.role;
        token.branchId = user.branchId;
        token.username = user.username;
        token.mustChangePassword = user.mustChangePassword;
      }
      return token;
    },
    async session({ session, token }) {
      if (session.user) {
        session.user.id = token.id as string;
        session.user.role = token.role as string;
        session.user.branchId = token.branchId as number;
        session.user.username = token.username as string;
        session.user.mustChangePassword = token.mustChangePassword as boolean;
      }
      return session;
    },
  },
  providers: [], // Providers are added in auth.ts
} satisfies NextAuthConfig;