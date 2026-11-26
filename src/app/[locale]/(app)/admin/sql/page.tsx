import { redirect } from "next/navigation";
import { AlertTriangle, Lock } from "lucide-react";
import { isLocale, type Locale } from "@/lib/i18n";
import { getActiveSession } from "@/server/permissions";
import { env } from "@/lib/env";
import { listMigrationStatus } from "@/server/actions/sql";
import { SqlConsole } from "@/components/SqlConsole";

export const dynamic = "force-dynamic";

export default async function SqlPage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  const currentLocale: Locale = isLocale(locale) ? locale : "am";

  const user = await getActiveSession();
  if (!user) {
    redirect(`/${currentLocale}/login?next=${encodeURIComponent(`/${currentLocale}/admin/sql`)}`);
  }
  if (user.mustChangePassword) {
    redirect(`/${currentLocale}/change-password`);
  }
  if (user.role !== "admin") {
    redirect(`/${currentLocale}/reports`);
  }

  const tr = (am: string, en: string) => (currentLocale === "am" ? am : en);

  if (!env.ALLOW_SQL_CONSOLE) {
    return (
      <div className="mx-auto my-8 max-w-md rounded-[var(--r-lg)] border border-[color:var(--line)] bg-[color:var(--card)] p-8 text-center shadow-[var(--shadow-sm)]">
        <div className="mx-auto mb-3.5 flex h-10 w-10 items-center justify-center rounded-lg border border-[color:var(--line)] bg-[color:var(--surface-subtle)] text-[color:var(--mut)]">
          <Lock className="h-5 w-5" />
        </div>
        <h1 className="text-lg font-semibold text-[color:var(--ink)]">
          {tr("የSQL መቆጣጠሪያ ታግዷል", "SQL console is disabled")}
        </h1>
        <p className="mt-2 text-sm text-[color:var(--mut)]">
          Set{" "}
          <code className="rounded bg-[color:var(--surface-subtle)] px-1.5 py-0.5 font-mono text-xs text-[color:var(--ink)]">
            ALLOW_SQL_CONSOLE=true
          </code>{" "}
          in{" "}
          <code className="rounded bg-[color:var(--surface-subtle)] px-1.5 py-0.5 font-mono text-xs text-[color:var(--ink)]">
            .env
          </code>{" "}
          and restart the server to enable it.
        </p>
      </div>
    );
  }

  const migrations = await listMigrationStatus();

  return (
    <section className="space-y-6">
      <header className="border-b border-[color:var(--line)] pb-5">
        <div className="space-y-1">
          <h1 className="text-balance text-2xl font-bold tracking-tight text-[color:var(--ink)] sm:text-3xl">
            {tr("የዳታቤዝ መሳሪያ", "Database tools")}
          </h1>
          <p className="text-sm text-[color:var(--mut)]">
            {tr(
              "ማይግሬሽኖችን ያስኪዱ፣ ወይም ጥያቄዎችን በቀጥታ ያሂዱ።",
              "Apply migrations or run ad-hoc queries against the database.",
            )}
          </p>
        </div>
      </header>

      <div className="rounded-[var(--r-lg)] border border-[color:var(--warn-line)] bg-[color:var(--warn-2)] p-4">
        <div className="flex items-start gap-3">
          <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-md border border-[color:var(--warn-line)] bg-[color:var(--card)] text-[color:var(--warn)]">
            <AlertTriangle className="h-4 w-4" />
          </div>
          <div className="text-sm text-[color:var(--warn)]">
            <p className="font-semibold">
              {tr("ይህ መሳሪያ ኃይለኛ ነው", "Proceed with caution")}
            </p>
            <p className="mt-0.5 text-xs opacity-90">
              {tr(
                "ማንኛውም ጥያቄ ዳታቤዙን ሊቀይር ወይም ሊያጠፋ ይችላል። ሁሉም ጥያቄዎች በኦዲት ሎግ ይመዘገባሉ።",
                "Any write query can modify or delete records directly. All executed queries are logged to the audit trail.",
              )}
            </p>
          </div>
        </div>
      </div>

      <SqlConsole locale={currentLocale} migrations={migrations} />
    </section>
  );
}