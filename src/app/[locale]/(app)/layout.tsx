import { redirect } from "next/navigation";
import { auth } from "@/server/auth";
import { getMessages, isLocale, type Locale } from "@/lib/i18n";
import { can } from "@/server/permissions";
import { env } from "@/lib/env";
import { AppShell } from "@/components/AppNav";

export default async function AppLayout({
  children,
  params,
}: {
  children: React.ReactNode;
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;

  if (!isLocale(locale)) {
    redirect("/am/login");
  }

  const session = await auth();
  if (!session?.user) {
    redirect(`/${locale}/login`);
  }

  const currentLocale = locale as Locale;
  const messages = getMessages(currentLocale);
  const role = session.user.role;
  const displayName = session.user.name ?? session.user.username ?? "User";
  const initials = displayName
    .split(/\s+/)
    .filter(Boolean)
    .map((p) => p[0])
    .slice(0, 2)
    .join("")
    .toUpperCase() || "U";

  const tr = (am: string, en: string) => (currentLocale === "am" ? am : en);

  return (
    <AppShell
      locale={currentLocale}
      canSeeParts={can(role, "parts.view")}
      canSeeUsers={can(role, "users.manage")}
      canSeeAudit={can(role, "audit.view")}
      canSeeBranches={role === "admin"}
      canSeeCustomParts={role === "admin"}
      canSeeSql={can(role, "sql.run") && env.ALLOW_SQL_CONSOLE}
      user={{
        name: displayName,
        role: role ?? "surveyor",
        initials,
      }}
      labels={{
        brand: messages.app.title,
        workspace: tr("የሥራ ቦታ", "Workspace"),
        administration: messages.nav.admin ?? tr("አስተዳደር", "Administration"),
        reports: messages.nav.reports,
        newReport: messages.reports.new,
        help: tr("እገዛ እና መመሪያ", "Help & Guide"),
        parts: messages.nav.parts.trim(),
        customParts: messages.nav.customParts ?? tr("በእጅ የተጨመሩ", "Custom parts"),
        branches: messages.nav.branches ?? tr("ቅርንጫፎች", "Branches"),
        users: messages.nav.users,
        audit: messages.audit.title,
        sql: tr("ዳታቤዝ", "Database"),
        logout: messages.app.logout,
      }}
    >
      {children}
    </AppShell>
  );
}