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
  searchParams: Promise<{ error?: string; wait?: string; expired?: string; next?: string }>;
}) {
  const { locale } = await params;
  const { error, wait, expired, next } = await searchParams;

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
    if (lock.locked) return redirect(`/${locale}/login?error=locked&wait=${lock.minutes}`);

    try {
      await signIn("credentials", {
        username,
        password,
        redirectTo: returnTo,
      });
    } catch (err) {
      if (err instanceof AuthError) {
        // If credentials fail, redirect back to login with an error flag
        return redirect(`/${locale}/login?error=1`);
      }
      // Must re-throw NEXT_REDIRECT errors
      throw err;
    }
  }

  return (
    <div className="grid min-h-screen lg:grid-cols-2">
      <BrandPanel locale={locale} messages={messages} />
      <main className="flex items-center justify-center p-4 sm:p-8 lg:p-12">
        <LoginForm
          action={doLogin}
          locale={locale}
          messages={messages}
          error={!!error && error !== "locked"}
          locked={error === "locked" ? Math.max(1, Number(wait) || 5) : 0}
          expired={!!expired}
        />
      </main>
    </div>
  );
}