export default function ReportDetailLoading() {
  return (
    <div className="space-y-5" aria-busy="true" aria-label="Loading report">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="space-y-2">
          <div className="skeleton h-7 w-48" />
          <div className="skeleton h-4 w-32" />
        </div>
        <div className="flex gap-2">
          <div className="skeleton h-9 w-24 rounded-[var(--r)]" />
          <div className="skeleton h-9 w-28 rounded-[var(--r)]" />
        </div>
      </div>

      <div className="rounded-[var(--r-lg)] border border-[color:var(--line)] bg-[color:var(--card)] p-5 shadow-[var(--shadow-xs)]">
        <div className="mb-4 skeleton h-5 w-36" />
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {Array.from({ length: 9 }).map((_, idx) => (
            <div key={idx} className="space-y-1.5">
              <div className="skeleton h-3 w-24" />
              <div className="skeleton h-9 w-full rounded-[var(--r)]" />
            </div>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        {[0, 1].map((col) => (
          <div
            key={col}
            className="rounded-[var(--r-lg)] border border-[color:var(--line)] bg-[color:var(--card)] p-5 shadow-[var(--shadow-xs)]"
          >
            <div className="mb-4 flex items-center justify-between">
              <div className="skeleton h-5 w-40" />
              <div className="skeleton h-8 w-24 rounded-[var(--r)]" />
            </div>
            <div className="space-y-2.5">
              {Array.from({ length: 5 }).map((_, row) => (
                <div key={row} className="skeleton h-11 w-full rounded-[var(--r)]" />
              ))}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
