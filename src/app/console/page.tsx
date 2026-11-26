import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowLeft, Database, Lock } from "lucide-react";
import { getActiveSession } from "@/server/permissions";
import { env } from "@/lib/env";
import { SqlConsole } from "@/components/SqlConsole";
import { SignOutButton } from "@/components/SignOutButton";
import { listMigrationStatus } from "@/server/actions/sql";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "System Console",
  robots: "noindex, nofollow",
};

export default async function ConsolePage() {
  const user = await getActiveSession();

  if (!user) {
    redirect("/am/login?next=%2Fconsole");
  }

  if (user.mustChangePassword) {
    redirect("/am/change-password");
  }

  if (user.role !== "admin") {
    redirect("/am/reports");
  }

  const migrations = env.ALLOW_SQL_CONSOLE
    ? await listMigrationStatus()
    : null;

  return (
    <div className="min-h-screen bg-[color:var(--bg)] text-[color:var(--ink)]">
      <header className="border-b border-[color:var(--line)] bg-[color:var(--card)]">
        <div className="mx-auto flex h-14 max-w-6xl items-center justify-between gap-4 px-4 sm:px-6">
          <div className="flex items-center gap-3">
            <div className="flex h-8 w-8 items-center justify-center rounded-md border border-[color:var(--acc-line)] bg-[color:var(--acc-2)] text-[color:var(--acc-ink)]">
              <Database className="h-4 w-4" />
            </div>
            <div className="leading-tight">
              <h1 className="text-sm font-semibold text-[color:var(--ink)]">
                Database Console
              </h1>
              <p className="text-xs text-[color:var(--mut)]">
                Administrator access · Operations are audited
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            <Link
              href="/en/reports"
              className="inline-flex h-8 items-center gap-1.5 rounded-md border border-[color:var(--line)] bg-[color:var(--card)] px-2.5 text-xs font-medium text-[color:var(--ink-2)] hover:bg-[color:var(--surface-subtle)] whitespace-nowrap"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span>Workspace</span>
            </Link>
            <SignOutButton label="Sign out" locale="am" />
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-4 py-6 sm:px-6">
        {migrations === null ? (
          <div className="mx-auto my-8 max-w-md rounded-[var(--r-lg)] border border-[color:var(--line)] bg-[color:var(--card)] p-8 text-center shadow-[var(--shadow-sm)]">
            <div className="mx-auto mb-3.5 flex h-10 w-10 items-center justify-center rounded-lg border border-[color:var(--line)] bg-[color:var(--surface-subtle)] text-[color:var(--mut)]">
              <Lock className="h-5 w-5" />
            </div>
            <h2 className="text-lg font-semibold text-[color:var(--ink)]">
              SQL console is disabled
            </h2>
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
        ) : (
          <SqlConsole locale="en" migrations={migrations} />
        )}
      </main>
    </div>
  );
}
