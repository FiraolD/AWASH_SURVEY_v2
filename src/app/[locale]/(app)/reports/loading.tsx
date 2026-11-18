export default function ReportsLoading() {
  return (
    <section className="space-y-6" aria-busy="true" aria-label="Loading reports">
      {/* Header skeleton */}
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[color:var(--line)] pb-5">
        <div className="space-y-2">
          <div className="skeleton h-8 w-52" />
          <div className="skeleton h-4 w-40" />
        </div>
        <div className="skeleton h-9 w-36 rounded-[var(--r)]" />
      </div>

      {/* Stats + Chart card skeleton */}
      <div className="overflow-hidden rounded-[var(--r-lg)] border border-[color:var(--line)] bg-[color:var(--card)] shadow-[var(--shadow-xs)]">
        <div className="flex items-center justify-between border-b border-[color:var(--line)] px-5 py-4">
          <div className="space-y-1.5">
            <div className="skeleton h-4 w-48" />
            <div className="skeleton h-3 w-36" />
          </div>
          <div className="skeleton h-7 w-24" />
        </div>
        <div className="grid grid-cols-1 divide-y divide-[color:var(--line)] border-b border-[color:var(--line)] sm:grid-cols-4 sm:divide-x sm:divide-y-0">
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className="space-y-2 px-5 py-3.5">
              <div className="skeleton h-3 w-20" />
              <div className="skeleton h-6 w-14" />
            </div>
          ))}
        </div>
        <div className="p-5">
          <div className="skeleton h-[220px] w-full rounded-[var(--r)]" />
        </div>
      </div>

      {/* Filter bar skeleton */}
      <div className="rounded-[var(--r-lg)] border border-[color:var(--line)] bg-[color:var(--card)] p-4 shadow-[var(--shadow-xs)]">
        <div className="mb-4 flex items-center justify-between border-b border-[color:var(--line)] pb-3.5">
          <div className="skeleton h-8 w-72 rounded-[var(--r)]" />
          <div className="skeleton h-4 w-44" />
        </div>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
          {[0, 1, 2, 3, 4].map((i) => (
            <div key={i} className="space-y-1.5">
              <div className="skeleton h-3 w-16" />
              <div className="skeleton h-9 w-full rounded-[var(--r)]" />
            </div>
          ))}
        </div>
      </div>

      {/* Table skeleton */}
      <div className="overflow-hidden rounded-[var(--r-lg)] border border-[color:var(--line)] bg-[color:var(--card)] shadow-[var(--shadow-xs)]">
        <div className="border-b border-[color:var(--line)] bg-[color:var(--bg)] px-4 py-3">
          <div className="skeleton h-4 w-full max-w-2xl" />
        </div>
        <div className="divide-y divide-[color:var(--line)]">
          {Array.from({ length: 6 }).map((_, idx) => (
            <div key={idx} className="flex items-center justify-between gap-4 px-4 py-3.5">
              <div className="skeleton h-4 w-28" />
              <div className="skeleton h-4 w-20" />
              <div className="skeleton h-4 w-24" />
              <div className="hidden h-4 w-32 md:block skeleton" />
              <div className="skeleton h-6 w-20 rounded-[var(--r-sm)]" />
              <div className="skeleton h-7 w-28 rounded-[var(--r-sm)]" />
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
