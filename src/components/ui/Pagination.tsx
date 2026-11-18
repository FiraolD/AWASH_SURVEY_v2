"use client";
import { useRouter, useSearchParams, usePathname } from "next/navigation";
import { ChevronLeft, ChevronRight, ChevronsLeft, ChevronsRight } from "lucide-react";

export function Pagination({
  page,
  pageSize,
  total,
}: {
  page: number;
  pageSize: number;
  total: number;
}) {
  const router = useRouter();
  const path = usePathname();
  const sp = useSearchParams();
  const pages = Math.max(1, Math.ceil(total / pageSize));

  const go = (p: number) => {
    const next = new URLSearchParams(sp.toString());
    next.set("page", String(p));
    router.push(`${path}?${next.toString()}`);
  };

  if (pages <= 1) return null;

  const first = Math.max(1, Math.min(page - 2, pages - 4));
  const window = Array.from({ length: Math.min(5, pages) }, (_, i) => first + i);

  const btnCls =
    "inline-flex h-8 w-8 items-center justify-center rounded-md border border-[color:var(--line-2)] bg-[color:var(--card)] text-[color:var(--ink-2)] hover:bg-[color:var(--surface-subtle)] disabled:cursor-not-allowed disabled:opacity-40";

  return (
    <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
      <p className="text-xs font-medium tabular-nums text-[color:var(--mut)]">
        {total.toLocaleString()} total · Page {page} of {pages}
      </p>
      <div className="flex items-center gap-1">
        <button
          type="button"
          onClick={() => go(1)}
          disabled={page === 1}
          aria-label="First page"
          className={btnCls}
        >
          <ChevronsLeft className="h-3.5 w-3.5" />
        </button>
        <button
          type="button"
          onClick={() => go(page - 1)}
          disabled={page === 1}
          aria-label="Previous page"
          className={btnCls}
        >
          <ChevronLeft className="h-3.5 w-3.5" />
        </button>
        {window.map((p) => (
          <button
            type="button"
            key={p}
            onClick={() => go(p)}
            aria-current={p === page ? "page" : undefined}
            className={
              "inline-flex h-8 min-w-8 items-center justify-center rounded-md px-2.5 text-xs font-medium tabular-nums " +
              (p === page
                ? "bg-[color:var(--acc)] text-white"
                : "border border-[color:var(--line-2)] bg-[color:var(--card)] text-[color:var(--ink-2)] hover:bg-[color:var(--surface-subtle)]")
            }
          >
            {p}
          </button>
        ))}
        <button
          type="button"
          onClick={() => go(page + 1)}
          disabled={page === pages}
          aria-label="Next page"
          className={btnCls}
        >
          <ChevronRight className="h-3.5 w-3.5" />
        </button>
        <button
          type="button"
          onClick={() => go(pages)}
          disabled={page === pages}
          aria-label="Last page"
          className={btnCls}
        >
          <ChevronsRight className="h-3.5 w-3.5" />
        </button>
      </div>
    </div>
  );
}