import type { NextAuthConfig } from "next-auth";
import { env } from "@/lib/env";

export function createAuthConfig(isHttps = false): NextAuthConfig {
  const sameSite: "none" | "lax" = isHttps ? "none" : "lax";

  return {
    secret: env.AUTH_SECRET,
    trustHost: true,
    pages: {
      signIn: "/am/login",
    },
    cookies: {
      sessionToken: {
        name: "authjs.session-token",
        options: {
          httpOnly: true,
          sameSite,
          path: "/",
          secure: isHttps,
        },
      },
      csrfToken: {
        name: "authjs.csrf-token",
        options: {
          httpOnly: true,
          sameSite,
          path: "/",
          secure: isHttps,
        },
      },
      callbackUrl: {
        name: "authjs.callback-url",
        options: {
          sameSite,
          path: "/",
          secure: isHttps,
        },
      },
    },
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
    providers: [],
  };
}

export const authConfig = createAuthConfig(false) satisfies NextAuthConfig;