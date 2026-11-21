"use client";

import { useEffect } from "react";
import Link from "next/link";
import { AlertTriangle, RefreshCw } from "lucide-react";

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.warn("[global-error]", error.digest ?? error.message);
    try {
      void fetch("/api/admin/system/errors", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        keepalive: true,
        body: JSON.stringify({
          source: "client:global-error",
          level: "error",
          message: error.message || "Unhandled client error",
          stack: error.stack ?? null,
          route: typeof window !== "undefined" ? window.location.pathname : null,
          meta: error.digest ? { digest: error.digest } : null,
        }),
      }).catch(() => {});
    } catch {
      // ignore reporting failures
    }
  }, [error]);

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
            <div className="mt-6 flex flex-col gap-2">
              <button
                type="button"
                onClick={reset}
                className="inline-flex h-10 w-full items-center justify-center gap-2 rounded-lg bg-[#233e90] px-4 text-sm font-medium text-white hover:bg-[#05379a]"
              >
                <RefreshCw className="h-4 w-4" />
                <span>Try again</span>
              </button>
              <Link
                href="/"
                className="inline-flex h-10 w-full items-center justify-center rounded-lg border border-[#e2e8f0] bg-white px-4 text-sm font-medium text-[#334155] hover:bg-[#f8fafc]"
              >
                Back to home
              </Link>
            </div>
          </div>
        </main>
      </body>
    </html>
  );
}