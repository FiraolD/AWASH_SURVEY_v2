import NextAuth, { type NextAuthRequest } from "next-auth";
import { NextResponse, type NextFetchEvent, type NextRequest } from "next/server";
import { createAuthConfig } from "@/server/auth.config";
import { isLocale } from "@/lib/i18n";
import { env } from "@/lib/env";

const DEFAULT_LOCALE = env.DEFAULT_LOCALE ?? "am";
const PUBLIC_FILE = /\.(.*)$/;

function redirectTo(req: NextRequest, path: string) {
  const fwdHost = req.headers.get("x-forwarded-host") ?? req.headers.get("host");
  const fwdProto =
    req.headers.get("x-forwarded-proto") ??
    (req.nextUrl.protocol.replace(":", "") || "http");
  if (fwdHost) {
    return NextResponse.redirect(new URL(path, `${fwdProto}://${fwdHost}`));
  }
  return NextResponse.redirect(new URL(path, req.nextUrl));
}

function handleAuthMiddleware(req: NextAuthRequest) {
  const { nextUrl } = req;
  const isLoggedIn = !!req.auth;

  const pathname = nextUrl.pathname;
  const search = nextUrl.search;
  const segs = pathname.split("/").filter(Boolean);

  const rawLocale = segs[0];
  const locale = isLocale(rawLocale) ? rawLocale : DEFAULT_LOCALE;

  const isApiRoute = pathname.startsWith("/api");
  const isPublicFile = PUBLIC_FILE.test(pathname) || pathname.includes("/favicon.ico");
  const isLoginRoute = pathname === `/${locale}/login` || pathname === "/login";
  const isChangePasswordRoute = pathname.includes("/change-password");

  if (pathname.startsWith("/console")) {
    return NextResponse.next();
  }

  if (isApiRoute || isPublicFile) {
    return NextResponse.next();
  }

  if (segs.length === 0 || !isLocale(segs[0])) {
    const cookie = req.cookies.get("locale")?.value;
    const redirectLocale = cookie && isLocale(cookie) ? cookie : DEFAULT_LOCALE;
    const rest = pathname === "/" ? "" : pathname;
    return redirectTo(req, `/${redirectLocale}${rest}${search}`);
  }

  if (!isLoggedIn && !isLoginRoute) {
    return redirectTo(req, `/${locale}/login`);
  }

  if (isLoggedIn && req.auth?.user?.mustChangePassword && !isChangePasswordRoute) {
    return redirectTo(req, `/${locale}/change-password`);
  }

  return NextResponse.next();
}

const handleHttp = NextAuth(createAuthConfig(false)).auth(handleAuthMiddleware);
const handleHttps = NextAuth(createAuthConfig(true)).auth(handleAuthMiddleware);

export default function middleware(req: NextRequest, event: NextFetchEvent) {
  const isHttps =
    req.headers.get("x-forwarded-proto") === "https" ||
    req.nextUrl?.protocol === "https:" ||
    Boolean(env.AUTH_URL?.startsWith("https://"));

  return (isHttps ? handleHttps : handleHttp)(req, event as any);
}

export const config = {
  matcher: ["/((?!api|_next/static|_next/image|favicon.ico).*)"],
};