"use client";

import { AlertTriangle, RefreshCw } from "lucide-react";

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  if (typeof window !== "undefined") {
    console.error("[global-error]", error.digest ?? error.message);
  }

  return (
    <html>
      <body className="bg-[#f6f8fb] text-[#0f172a] antialiased">
        <main className="flex min-h-screen items-center justify-center p-6">
          <div className="w-full max-w-md rounded-xl border border-[#e2e8f0] bg-white p-8 text-center shadow-sm">
            <div className="mx-auto mb-4 flex h-11 w-11 items-center justify-center rounded-lg border border-[#fecaca] bg-[#fef2f2] text-[#dc2626]">
              <AlertTriangle className="h-5 w-5" />
            </div>
            <h1 className="text-lg font-semibold text-[#0f172a]">
              Something went wrong
            </h1>
            <p className="mt-1.5 text-sm text-[#64748b]">
              The problem has been logged. Try again — if it persists, contact your administrator
              {error.digest ? ` (ref ${error.digest.slice(0, 8)})` : ""}.
            </p>
            <button
              type="button"
              onClick={reset}
              className="mt-6 inline-flex h-10 w-full items-center justify-center gap-2 rounded-lg bg-[#005baa] px-4 text-sm font-medium text-white hover:bg-[#004687]"
            >
              <RefreshCw className="h-4 w-4" />
              <span>Try again</span>
            </button>
          </div>
        </main>
      </body>
    </html>
  );
}