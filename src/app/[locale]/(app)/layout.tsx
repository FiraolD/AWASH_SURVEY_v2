import { redirect } from "next/navigation";
import { getMessages, isLocale, type Locale } from "@/lib/i18n";
import { can, getActiveSession } from "@/server/permissions";
import { SessionGuard } from "@/components/SessionGuard";
import { AppShell } from "@/components/AppShell";

export default async function AppLayout({
  children,
  params,
}: {
  children: React.ReactNode;
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;

  if (!isLocale(locale)) redirect(`/am/login`);

  // re-checked against the database: deactivated users are signed out at once
  const user = await getActiveSession();
  if (!user) redirect(`/${locale}/login`);
  if (user.mustChangePassword) redirect(`/${locale}/change-password`);

  const currentLocale = locale as Locale;
  const messages = getMessages(currentLocale);
  const role = user.role;
  const tr = (am: string, en: string) => (currentLocale === "am" ? am : en);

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
    <>
      <SessionGuard />
      <AppShell
        locale={currentLocale}
        appTitle={messages.app.title}
        userName={user.name ?? user.email ?? "User"}
        initials={initials}
        roleLabel={roleLabel}
        signOutLabel={messages.app.logout}
        canSeeParts={can(role, "parts.view")}
        canSeeUsers={can(role, "users.manage")}
        canSeeBranches={can(role, "users.manage")}
        canSeeAudit={can(role, "audit.view")}
        canSeeSystem={role === "admin"}
        labels={{
          reports: messages.nav.reports,
          exportReports:
            (messages.nav as Record<string, string>).export ??
            tr("ሪፖርት መላኪያ", "Export Reports"),
          parts: messages.nav.parts,
          users: messages.nav.users,
          branches: messages.nav.branches,
          audit: messages.audit.title,
          system: tr("ስርዓት እና ምትኬ", "System & Backup"),
          help:
            (messages.nav as Record<string, string>).help ??
            tr("መመሪያ እና እገዛ", "Guide & Help"),
          workspaceGroup: tr("ስራ", "Workspace"),
          adminGroup: tr("አስተዳደር", "Administration"),
        }}
      >
        {children}
      </AppShell>
    </>
  );
}