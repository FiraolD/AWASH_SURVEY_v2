import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { loginKey, loginLock } from "@/server/login-throttle";
import { signIn } from "@/server/auth";
import { AuthError } from "next-auth";
import { getMessages, isLocale, type Locale } from "@/lib/i18n";
import { LoginForm, type LoginFormState } from "@/components/LoginForm";
import { BrandPanel } from "@/components/BrandPanel";
import { env } from "@/lib/env";
import { extractClientIp } from "@/lib/http/client-ip";

export default async function LoginPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ error?: string; authFailed?: string; wait?: string; expired?: string; next?: string }>;
}) {
  const { locale } = await params;
  const { error, authFailed, wait, expired, next } = await searchParams;

  if (!isLocale(locale)) {
    redirect("/am/login");
  }

  const messages = getMessages(locale as Locale);

  // only ever return to a page of this app (no open redirects)
  const returnTo =
    typeof next === "string" && next.startsWith(`/${locale}/`) && !next.startsWith("//") ? next : `/${locale}/reports`;

  async function doLogin(
    _prevState: LoginFormState,
    formData: FormData,
  ): Promise<LoginFormState> {
    "use server";

    const username = String(formData.get("username") ?? "");
    const password = String(formData.get("password") ?? "");
    const trimmedUsername = username.trim();

    // too many failed attempts? don't even try (see server/login-throttle.ts)
    const ip = extractClientIp(await headers(), env.TRUST_PROXY_HEADERS);
    const lock = await loginLock(loginKey(trimmedUsername, ip));
    if (lock.locked) {
      return { invalid: false, lockedMinutes: lock.minutes, username };
    }

    try {
      await signIn("credentials", {
        username: trimmedUsername,
        password,
        redirectTo: returnTo,
      });
      return {};
    } catch (err) {
      if (err instanceof AuthError) {
        const updatedLock = await loginLock(loginKey(trimmedUsername, ip));
        if (updatedLock.locked) {
          return { invalid: false, lockedMinutes: updatedLock.minutes, username };
        }
        return { invalid: true, lockedMinutes: 0, username };
      }
      // Must re-throw NEXT_REDIRECT errors so Next.js performs the redirect
      throw err;
    }
  }

  const isLocked = error === "locked" || authFailed === "locked";
  const hasAuthFailure = (!!error && error !== "locked") || (!!authFailed && authFailed !== "locked");

  return (
    <div className="grid min-h-screen bg-[color:var(--bg)] text-[color:var(--ink)] lg:grid-cols-2">
      <BrandPanel locale={locale} messages={messages} />
      <main className="relative flex items-center justify-center bg-[color:var(--bg)] p-4 sm:p-8 lg:p-12 dark:bg-[radial-gradient(ellipse_at_top_right,_rgba(0,181,226,0.10),_transparent_58%)]">
        <LoginForm
          action={doLogin}
          locale={locale}
          messages={messages}
          error={hasAuthFailure}
          locked={isLocked ? Math.max(1, Number(wait) || 5) : 0}
          expired={!!expired}
        />
      </main>
    </div>
  );
}