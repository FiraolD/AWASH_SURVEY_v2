import NextAuth from "next-auth";
import { authConfig } from "@/server/auth.config";
import { NextResponse } from "next/server";
import { isLocale } from "@/lib/i18n";
import { env } from "@/lib/env";

const DEFAULT_LOCALE = env.DEFAULT_LOCALE ?? "am";
const PUBLIC_FILE = /\.(.*)$/;

// Initialize NextAuth with the Edge-safe config
const { auth } = NextAuth(authConfig);

function withRequestId(res: NextResponse, requestId: string): NextResponse {
  res.headers.set("x-request-id", requestId);
  return res;
}

export default auth((req) => {
  const requestId = req.headers.get("x-request-id")?.trim() || crypto.randomUUID();
  const requestHeaders = new Headers(req.headers);
  requestHeaders.set("x-request-id", requestId);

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
  const isVerifyRoute = pathname === `/${locale}/verify` || pathname === "/verify";
  const isChangePasswordRoute = pathname.includes("/change-password");

  const passThrough = () =>
    withRequestId(
      NextResponse.next({ request: { headers: requestHeaders } }),
      requestId,
    );

  if (pathname.startsWith("/console")) {
    if (req.headers.get("next-action")) {
      return passThrough();
    }
    const cookieLocale = req.cookies.get("locale")?.value;
    const authLocale = cookieLocale && isLocale(cookieLocale) ? cookieLocale : DEFAULT_LOCALE;
    if (!isLoggedIn) {
      return withRequestId(
        NextResponse.redirect(
          new URL(`/${authLocale}/login?next=${encodeURIComponent(pathname)}`, nextUrl),
        ),
        requestId,
      );
    }
    if (req.auth?.user?.mustChangePassword) {
      return withRequestId(
        NextResponse.redirect(new URL(`/${authLocale}/change-password`, nextUrl)),
        requestId,
      );
    }
    if (req.auth?.user?.role !== "admin") {
      return withRequestId(
        NextResponse.redirect(new URL(`/${authLocale}/reports`, nextUrl)),
        requestId,
      );
    }
    return passThrough();
  }

  if (isApiRoute || isPublicFile) {
    return passThrough();
  }

  if (segs.length === 0 || !isLocale(segs[0])) {
    const cookie = req.cookies.get("locale")?.value;
    const redirectLocale = cookie && isLocale(cookie) ? cookie : DEFAULT_LOCALE;
    const rest = pathname === "/" ? "" : pathname;
    return withRequestId(
      NextResponse.redirect(new URL(`/${redirectLocale}${rest}${search}`, req.url)),
      requestId,
    );
  }

  if (req.headers.get("next-action")) {
    return passThrough();
  }

  if (isVerifyRoute) {
    return passThrough();
  }

  if (!isLoggedIn && !isLoginRoute) {
    const back =
      pathname === `/${locale}` || pathname === `/${locale}/`
        ? ""
        : `?next=${encodeURIComponent(pathname)}`;
    return withRequestId(
      NextResponse.redirect(new URL(`/${locale}/login${back}`, nextUrl)),
      requestId,
    );
  }

  if (isLoggedIn && req.auth?.user?.mustChangePassword && !isChangePasswordRoute) {
    return withRequestId(
      NextResponse.redirect(new URL(`/${locale}/change-password`, nextUrl)),
      requestId,
    );
  }

  if (isLoggedIn && !req.auth?.user?.mustChangePassword && isChangePasswordRoute) {
    return withRequestId(
      NextResponse.redirect(new URL(`/${locale}/reports`, nextUrl)),
      requestId,
    );
  }

  if (
    isLoggedIn &&
    pathname.startsWith(`/${locale}/admin`) &&
    req.auth?.user?.role !== "admin"
  ) {
    return withRequestId(
      NextResponse.redirect(new URL(`/${locale}/reports`, nextUrl)),
      requestId,
    );
  }

  return passThrough();
});

export const config = {
  matcher: ["/((?!api|_next/static|_next/image|favicon.ico).*)"],
};