import { notFound } from "next/navigation";
import { getReport } from "@/server/queries/reports";
import { auth } from "@/server/auth";
import { getMessages } from "@/lib/i18n";
import type { Locale } from "@/lib/zod";
import { ReportForm } from "@/components/ReportForm";
import { getBranch, listBranches } from "@/server/queries/branches";
import { can } from "@/server/permissions";

export default async function ReportPage({ params }: { params: Promise<{ locale: string; id: string }> }) {
  const { locale, id } = await params; 
  
  const session = await auth();
  if (!session?.user) return notFound();

  // Fetch report and branches in parallel
  const [data, branches] = await Promise.all([
    getReport(id),
    listBranches(),
  ]);

  if (!data) return notFound();
  if (session.user.role === "surveyor" && data.report.surveyorId !== session.user.id) return notFound();

  // a report keeps working even if its branch was deactivated later
  let branchList = branches;
  if (!branches.some((b) => b.id === data.report.branchId)) {
    const own = await getBranch(data.report.branchId);
    if (own) branchList = [...branches, own];
  }

  const messages = getMessages(locale as Locale);
  const readonly = data.report.status !== "draft";

  return (
    <div className="space-y-5">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="text-2xl font-semibold tracking-tight">
              {data.report.reportNo ?? (locale === "am" ? "ረቂቅ ሪፖርት" : "Draft Report")}
            </h1>
            {(data.report.revisionNo ?? 0) > 0 && (
              <span className="inline-flex items-center rounded-md border border-[color:var(--warn-line)] bg-[color:var(--warn-2)] px-2 py-0.5 font-mono text-xs font-semibold text-[color:var(--warn)]">
                Rev. #{data.report.revisionNo}
              </span>
            )}
          </div>
          <p className="text-sm text-[color:var(--mut)]">
            {data.branchName || "Awash Insurance"}
          </p>
        </div>
      </header>

      <ReportForm
        locale={locale}
        messages={messages}
        report={data.report}
        items={data.items}
        revisions={data.revisions}
        branches={branchList}
        canVoid={can(session.user.role, "reports.void")}
        readonly={readonly}
      />
    </div>
  );
}