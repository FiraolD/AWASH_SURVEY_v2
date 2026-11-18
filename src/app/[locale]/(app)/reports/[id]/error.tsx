"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { AlertTriangle, ArrowLeft, RefreshCw } from "lucide-react";

export default function ReportError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  const params = useParams<{ locale?: string }>();
  const locale = params?.locale === "en" ? "en" : "am";
  const tr = (am: string, en: string) => (locale === "am" ? am : en);

  return (
    <div className="mx-auto my-8 max-w-lg rounded-[var(--r-lg)] border border-[color:var(--rep-line)] bg-[color:var(--card)] p-8 shadow-[var(--shadow-sm)]">
      <div className="flex items-start gap-3.5">
        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-[color:var(--rep-line)] bg-[color:var(--rep-2)] text-[color:var(--rep)]">
          <AlertTriangle className="h-5 w-5" />
        </div>
        <div className="min-w-0 flex-1">
          <h2 className="text-base font-semibold text-[color:var(--ink)]">
            {tr("ይህን ሪፖርት መጫን አልተቻለም", "Could not load this report")}
          </h2>
          <p className="mt-1 text-sm text-[color:var(--mut)]">
            {error.message}
            {error.digest ? (
              <span className="ml-1 font-mono text-xs">
                (ref {error.digest.slice(0, 8)})
              </span>
            ) : null}
          </p>
          <div className="mt-5 flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={reset}
              className="inline-flex h-9 items-center gap-1.5 rounded-[var(--r)] bg-[color:var(--acc)] px-3.5 text-xs font-semibold text-white hover:bg-[color:var(--acc-h)]"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              <span>{tr("እንደገና ሞክር", "Try again")}</span>
            </button>
            <Link
              href={`/${locale}/reports`}
              className="inline-flex h-9 items-center gap-1.5 rounded-[var(--r)] border border-[color:var(--line)] bg-[color:var(--card)] px-3.5 text-xs font-medium text-[color:var(--ink-2)] hover:bg-[color:var(--surface-subtle)]"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span>{tr("ወደ ሪፖርቶች ተመለስ", "Back to reports")}</span>
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}