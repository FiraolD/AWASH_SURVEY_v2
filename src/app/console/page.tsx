import { redirect } from "next/navigation";
import { auth } from "@/server/auth";
import { SqlConsole } from "@/components/SqlConsole";
import { listMigrationStatus } from "@/server/actions/sql";

export const metadata = {
  title: "System Console",
  robots: "noindex, nofollow",
};

export default async function ConsolePage() {
  const session = await auth();

  if (!session?.user?.id) {
    redirect("/am/login");
  }

  if (session.user.role !== "admin") {
    redirect("/am/reports");
  }

  // listMigrationStatus independently enforces administrator authorization.
  const migrations = await listMigrationStatus();

  return (
    <main className="min-h-screen bg-[#0f172a] p-4 text-slate-200">
      <div className="mx-auto max-w-6xl space-y-6">
        <header className="flex items-center justify-between border-b border-slate-700 pb-4">
          <div>
            <h1 className="text-2xl font-bold text-emerald-400">Database Console</h1>
            <p className="text-sm text-slate-400">
              Administrator access · Direct database operations are audited.
            </p>
          </div>
          <form action="/api/auth/signout" method="post">
            <button
              type="submit"
              className="rounded-md border border-slate-600 bg-slate-800 px-4 py-2 text-sm font-medium text-slate-300 hover:bg-slate-700 hover:text-white"
            >
              Sign out
            </button>
          </form>
        </header>

        <section className="rounded-xl border border-slate-700 bg-slate-800/50 p-4">
          <SqlConsole locale="en" migrations={migrations} />
        </section>
      </div>
    </main>
  );
}
