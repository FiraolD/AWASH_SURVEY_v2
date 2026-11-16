import { redirect } from "next/navigation";
import Link from "next/link";
import { getLocale, getMessages, isLocale, type Locale } from "@/lib/i18n";
import { can, getActiveSession } from "@/server/permissions";
import { SessionGuard } from "@/components/SessionGuard";
import { env } from "@/lib/env";
import { LangSwitch } from "@/components/LangSwitch";
import { SignOutButton } from "@/components/SignOutButton";
import { AppNav } from "@/components/AppNav";

export default async function AppLayout({
  children,
  params,
}: {
  children: React.ReactNode;
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  
  // Ensure the locale from the URL is valid, fallback to default
  if (!isLocale(locale)) redirect(`/am/login`);

  // re-checked against the database: deactivated users are signed out at once
  const user = await getActiveSession();
  if (!user) redirect(`/${locale}/login`);

  // Now we know it's a valid Locale type
  const currentLocale = locale as Locale;
  const messages = getMessages(currentLocale);
  const role = user.role;

  const initials =
    (user.name ?? user.email ?? "U")
      .split(" ")
      .filter(Boolean)
      .map((p) => p[0])
      .slice(0, 2)
      .join("")
      .toUpperCase() || "U";

  const roleLabel =
    currentLocale === "am"
      ? user.role === "admin"
        ? "አስተዳዳሪ"
        : user.role === "supervisor"
          ? "ሱፐርቫይዘር"
          : "ሰርቬየር"
      : user.role.charAt(0).toUpperCase() + user.role.slice(1);

  return (
    <div className="min-h-screen bg-[color:var(--bg)]">
      <SessionGuard />
      <header className="no-print sticky top-0 z-20 border-b border-[color:var(--line)] bg-white/95 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-[1400px] items-center justify-between gap-6 px-4 sm:px-6 lg:px-8">
          {/* Zone 1: Brand mark */}
          <Link
            href={`/${locale}/reports`}
            className="flex items-center gap-2.5 whitespace-nowrap shrink-0 transition-opacity hover:opacity-90"
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/logo.jpg"
              alt="Awash Survey"
              className="h-8 w-8 rounded-[var(--r-sm)] object-contain"
            />
            <span className="text-base font-bold tracking-tight text-[color:var(--ink)] whitespace-nowrap">
              {messages.app.title}
            </span>
          </Link>

          {/* Zone 2: Primary navigation */}
          <AppNav
            locale={locale}
            canSeeParts={can(role, "parts.view")}
            canSeeUsers={can(role, "users.manage")}
            canSeeAudit={can(role, "audit.view")}
            canSeeBranches={can(role, "users.manage")}
            labels={{
              reports: messages.nav.reports,
              parts: messages.nav.parts,
              users: messages.nav.users,
              audit: messages.audit.title,
              branches: messages.nav.branches,
            }}
          />

          {/* Zone 3: User context, language switch & sign-out */}
          <div className="flex items-center gap-3 shrink-0">
            <div className="hidden items-center gap-2.5 pr-1 sm:flex">
              <span className="flex h-8 w-8 items-center justify-center rounded-[var(--r)] bg-[color:var(--acc-2)] text-xs font-semibold text-[color:var(--acc)]">
                {initials}
              </span>
              <div className="hidden leading-tight xl:block">
                <div className="max-w-[160px] truncate text-sm font-medium text-[color:var(--ink)]">
                  {user.name ?? user.email ?? "User"}
                </div>
                <div className="text-xs text-[color:var(--mut)]">{roleLabel}</div>
              </div>
            </div>

            <span aria-hidden="true" className="hidden h-5 w-px bg-[color:var(--line)] sm:block" />

            <LangSwitch current={currentLocale} />
            <SignOutButton label={messages.app.logout} locale={locale} />
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-[1400px] px-4 py-6 pb-24 sm:px-6 lg:px-8 md:pb-8">
        {children}
      </main>
    </div>
  );
}