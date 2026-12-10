export default function ReportsExportLoading() {
  return (
    <section className="space-y-6" aria-busy="true" aria-label="Loading reports export">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[color:var(--line)] pb-5">
        <div className="space-y-2">
          <div className="skeleton h-8 w-56" />
          <div className="skeleton h-4 w-72" />
        </div>
        <div className="flex gap-2">
          <div className="skeleton h-9 w-32 rounded-[var(--r)]" />
          <div className="skeleton h-9 w-32 rounded-[var(--r)]" />
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {[0, 1, 2, 3].map((i) => (
          <div
            key={i}
            className="rounded-[var(--r-lg)] border border-[color:var(--line)] bg-[color:var(--card)] p-4 shadow-[var(--shadow-xs)]"
          >
            <div className="skeleton h-3 w-24" />
            <div className="mt-2 skeleton h-7 w-16" />
          </div>
        ))}
      </div>

      <div className="rounded-[var(--r-lg)] border border-[color:var(--line)] bg-[color:var(--card)] p-5 shadow-[var(--shadow-xs)]">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {Array.from({ length: 8 }).map((_, i) => (
            <div key={i} className="space-y-1.5">
              <div className="skeleton h-3 w-20" />
              <div className="skeleton h-9 w-full rounded-[var(--r)]" />
            </div>
          ))}
        </div>
      </div>

      <div className="overflow-hidden rounded-[var(--r-lg)] border border-[color:var(--line)] bg-[color:var(--card)] shadow-[var(--shadow-xs)]">
        <div className="divide-y divide-[color:var(--line)]">
          {Array.from({ length: 6 }).map((_, idx) => (
            <div key={idx} className="flex items-center justify-between gap-4 px-4 py-3.5">
              <div className="skeleton h-4 w-32" />
              <div className="skeleton h-4 w-24" />
              <div className="skeleton h-4 w-28" />
              <div className="skeleton h-4 w-20" />
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
