import { redirect } from "next/navigation";
import { getMessages, isLocale, type Locale } from "@/lib/i18n";
import { LoginForm } from "@/components/LoginForm";
import { BrandPanel } from "@/components/BrandPanel";
import { loginWithCredentials } from "@/server/actions/auth";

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
    typeof next === "string" && next.startsWith(`/${locale}/`) && !next.startsWith("//")
      ? next
      : `/${locale}/reports`;

  const isLocked = error === "locked" || authFailed === "locked";
  const hasAuthFailure = (!!error && error !== "locked") || (!!authFailed && authFailed !== "locked");

  return (
    <div className="grid min-h-screen bg-[color:var(--bg)] text-[color:var(--ink)] lg:grid-cols-2">
      <BrandPanel locale={locale} messages={messages} />
      <main className="relative flex items-center justify-center bg-[color:var(--bg)] p-4 sm:p-8 lg:p-12 dark:bg-[radial-gradient(ellipse_at_top_right,_rgba(0,181,226,0.10),_transparent_58%)]">
        <LoginForm
          action={loginWithCredentials}
          locale={locale}
          messages={messages}
          returnTo={returnTo}
          error={hasAuthFailure}
          locked={isLocked ? Math.max(1, Number(wait) || 5) : 0}
          expired={!!expired}
        />
      </main>
    </div>
  );
}