import Link from "next/link";
import { ArrowLeft, FileQuestion } from "lucide-react";

export default function ReportNotFound() {
  return (
    <div className="mx-auto my-8 max-w-md rounded-[var(--r-lg)] border border-[color:var(--line)] bg-[color:var(--card)] p-10 text-center shadow-[var(--shadow-sm)]">
      <div className="mx-auto mb-4 flex h-11 w-11 items-center justify-center rounded-lg border border-[color:var(--line)] bg-[color:var(--surface-subtle)] text-[color:var(--mut)]">
        <FileQuestion className="h-5 w-5" />
      </div>
      <h2 className="text-lg font-semibold text-[color:var(--ink)]">
        Report not found
      </h2>
      <p className="mt-1.5 text-sm text-[color:var(--mut)]">
        It may have been deleted, or the link is out of date.
      </p>
      <Link
        href="/am/reports"
        className="mt-6 inline-flex h-9 items-center gap-1.5 rounded-[var(--r)] bg-[color:var(--acc)] px-4 text-xs font-semibold text-white hover:bg-[color:var(--acc-h)]"
      >
        <ArrowLeft className="h-3.5 w-3.5" />
        <span>Back to reports</span>
      </Link>
    </div>
  );
}