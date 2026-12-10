import { getMessages, isLocale, type Locale } from "@/lib/i18n";
import { requireRole } from "@/server/permissions";
import { listUsersPaged } from "@/server/queries/users";
import { listBranches } from "@/server/queries/branches";
import { AdminUsersTable } from "@/components/AdminUsersTable";

export default async function AdminUsersPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{
    q?: string;
    role?: string;
    branch?: string;
    active?: string;
    page?: string;
  }>;
}) {
  const { locale } = await params;
  const [administrator, sp] = await Promise.all([
    requireRole("admin"),
    searchParams,
  ]);

  const currentLocale: Locale = isLocale(locale) ? locale : "am";
  const messages = getMessages(currentLocale);

  const [branches, paged] = await Promise.all([
    listBranches(),
    listUsersPaged({
      q: sp.q,
      role:
        (sp.role as "admin" | "supervisor" | "surveyor" | undefined) ||
        undefined,
      branchId: sp.branch ? Number(sp.branch) : undefined,
      active: (sp.active as "all" | "active" | "inactive") ?? "all",
      page: sp.page ? Number(sp.page) : 1,
    }),
  ]);
  const { rows, total, page, pageSize } = paged;

  return (
    <section className="space-y-6">
      <header className="border-b border-[color:var(--line)] pb-5">
        <div className="space-y-1">
          <h1 className="text-balance text-2xl font-bold tracking-tight text-[color:var(--ink)] sm:text-3xl">
            {messages.users.title}
          </h1>
          <p className="text-sm text-[color:var(--mut)]">
            {messages.users.subtitle}
          </p>
        </div>
      </header>

      <AdminUsersTable
        rows={rows}
        total={total}
        page={page}
        pageSize={pageSize}
        branches={branches}
        currentUserId={administrator.id}
        locale={currentLocale}
      />
    </section>
  );
}