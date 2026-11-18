export default function AdminLoading() {
  return (
    <section className="space-y-6" aria-busy="true" aria-label="Loading administration section">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[color:var(--line)] pb-5">
        <div className="space-y-2">
          <div className="skeleton h-8 w-56" />
          <div className="skeleton h-4 w-80 max-w-full" />
        </div>
        <div className="skeleton h-9 w-36 rounded-[var(--r)]" />
      </div>

      <div className="rounded-[var(--r-lg)] border border-[color:var(--line)] bg-[color:var(--card)] p-4 shadow-[var(--shadow-xs)]">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <div className="skeleton h-9 w-full rounded-[var(--r)]" />
          <div className="skeleton h-9 w-full rounded-[var(--r)]" />
          <div className="skeleton h-9 w-full rounded-[var(--r)]" />
        </div>
      </div>

      <div className="overflow-hidden rounded-[var(--r-lg)] border border-[color:var(--line)] bg-[color:var(--card)] shadow-[var(--shadow-xs)]">
        <div className="border-b border-[color:var(--line)] bg-[color:var(--bg)] px-4 py-3">
          <div className="skeleton h-4 w-full max-w-xl" />
        </div>
        <div className="divide-y divide-[color:var(--line)]">
          {Array.from({ length: 7 }).map((_, idx) => (
            <div key={idx} className="flex items-center justify-between gap-4 px-4 py-3.5">
              <div className="skeleton h-4 w-32" />
              <div className="skeleton h-4 w-44" />
              <div className="hidden h-4 w-24 md:block skeleton" />
              <div className="skeleton h-6 w-20 rounded-[var(--r-sm)]" />
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
