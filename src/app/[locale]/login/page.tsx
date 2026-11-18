import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { loginKey, loginLock } from "@/server/login-throttle";
import { signIn } from "@/server/auth";
import { AuthError } from "next-auth";
import { getMessages, isLocale, type Locale } from "@/lib/i18n";
import { LoginForm } from "@/components/LoginForm";
import { BrandPanel } from "@/components/BrandPanel";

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

  async function doLogin(formData: FormData) {
    "use server";
    
    // Extract username instead of email
    const username = formData.get("username") as string;
    const password = formData.get("password") as string;

    // too many failed attempts? don't even try (see server/login-throttle.ts)
    const ip = (await headers()).get("x-forwarded-for")?.split(",")[0]?.trim() ?? "";
    const lock = loginLock(loginKey(String(username ?? ""), ip));
    if (lock.locked) return redirect(`/${locale}/login?authFailed=locked&wait=${lock.minutes}`);

    try {
      await signIn("credentials", {
        username,
        password,
        redirectTo: returnTo,
      });
    } catch (err) {
      if (err instanceof AuthError) {
        // If credentials fail, redirect back to login with an error flag
        return redirect(`/${locale}/login?authFailed=1`);
      }
      // Must re-throw NEXT_REDIRECT errors
      throw err;
    }
  }

  const isLocked = error === "locked" || authFailed === "locked";
  const hasAuthFailure = (!!error && error !== "locked") || (!!authFailed && authFailed !== "locked");

  return (
    <div className="grid min-h-screen bg-[color:var(--bg)] text-[color:var(--ink)] lg:grid-cols-2">
      <BrandPanel locale={locale} messages={messages} />
      <main className="relative flex items-center justify-center bg-[color:var(--bg)] p-4 sm:p-8 lg:p-12 dark:bg-[radial-gradient(ellipse_at_top_right,_rgba(59,130,246,0.08),_transparent_58%)]">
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