import type { NextAuthConfig } from "next-auth";
import { env } from "@/lib/env";

const isHttpsEnv = Boolean(
  process.env.K_SERVICE ||
    process.env.APP_URL?.startsWith("https://") ||
    env.AUTH_URL?.startsWith("https://") ||
    process.env.AUTH_TRUST_SECURE_COOKIES === "true",
);

const sameSitePolicy = env.AUTH_COOKIE_SAMESITE;
const useSecureCookies = isHttpsEnv || sameSitePolicy === "none";

export const authConfig = {
  secret: env.AUTH_SECRET,
  trustHost: true,
  ...(useSecureCookies
    ? {
        useSecureCookies: true,
        cookies: {
          sessionToken: {
            name: "__Secure-authjs.session-token",
            options: {
              httpOnly: true,
              sameSite: sameSitePolicy,
              path: "/",
              secure: true,
            },
          },
          callbackUrl: {
            name: "__Secure-authjs.callback-url",
            options: {
              sameSite: sameSitePolicy,
              path: "/",
              secure: true,
            },
          },
          csrfToken: {
            name: "__Host-authjs.csrf-token",
            options: {
              httpOnly: true,
              sameSite: sameSitePolicy,
              path: "/",
              secure: true,
            },
          },
        },
      }
    : {
        cookies: {
          sessionToken: {
            name: "authjs.session-token",
            options: {
              httpOnly: true,
              sameSite: sameSitePolicy,
              path: "/",
            },
          },
        },
      }),
  pages: {
    signIn: "/am/login",
  },
  logger: {
    error(error) {
      const type = (error as { type?: string }).type;
      if (error.name === "CredentialsSignin" || type === "CredentialsSignin") {
        return;
      }
      console.error("[auth][error]", error);
    },
  },
  // sessions end after SESSION_HOURS (default 12) so a lost phone or a deactivated account cannot linger
  session: { strategy: "jwt", maxAge: Number(process.env.SESSION_HOURS ?? 12) * 3600 },
  callbacks: {
    async jwt({ token, user }) {
      if (user) {
        token.id = user.id ?? token.sub ?? "";
        token.role = user.role;
        token.branchId = user.branchId;
        token.branchScope = user.branchScope ?? "all";
        token.username = user.username;
        token.mustChangePassword = user.mustChangePassword;
        token.tokenVersion = user.tokenVersion ?? 0;
      }
      return token;
    },
    async session({ session, token }) {
      if (session.user) {
        session.user.id = token.id as string;
        session.user.role = token.role as string;
        session.user.branchId = token.branchId as number;
        session.user.branchScope = (token.branchScope as "all" | "branch") ?? "all";
        session.user.username = token.username as string;
        session.user.mustChangePassword = token.mustChangePassword as boolean;
        session.user.tokenVersion = Number(token.tokenVersion ?? 0);
      }
      return session;
    },
  },
  providers: [], // Providers are added in auth.ts
} satisfies NextAuthConfig;