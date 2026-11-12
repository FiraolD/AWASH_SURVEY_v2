import { getMessages, isLocale, type Locale } from "@/lib/i18n";
import { requireRole } from "@/server/permissions";
import { listUsersPaged } from "@/server/queries/users";
import { listBranches } from "@/server/queries/branches";
import { AdminUsersTable } from "@/components/AdminUsersTable";
import { auth } from "@/server/auth";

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
  await requireRole("admin");
  const sp = await searchParams;

  const currentLocale: Locale = isLocale(locale) ? locale : "am";
  const messages = getMessages(currentLocale);

  const session = await auth();
  const branches = await listBranches();

  const { rows, total, page, pageSize } = await listUsersPaged({
    q: sp.q,
    role:
      (sp.role as "admin" | "supervisor" | "surveyor" | undefined) ||
      undefined,
    branchId: sp.branch ? Number(sp.branch) : undefined,
    active: (sp.active as "all" | "active" | "inactive") ?? "all",
    page: sp.page ? Number(sp.page) : 1,
  });

  return (
<<<<<<< HEAD
    <section className="space-y-5">
      <header>
        <h1 className="text-2xl font-semibold tracking-tight">{locale === "am" ? "ተጠቃሚዎች" : "Users"}</h1>
        <p className="text-sm text-[color:var(--mut)]">
          {locale === "am"
            ? "ማን መግባት እንደሚችል፣ ሚናቸውን እና የትኛው ቅርንጫፍ እንደሚገኙ ያስተዳድሩ"
            : "Manage who can sign in, their role, and which branch they belong to"}
        </p>
=======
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
>>>>>>> fc59006e169cab5f3045cc0925af9670426a96d2
      </header>

      <AdminUsersTable
        rows={rows}
        total={total}
        page={page}
        pageSize={pageSize}
        branches={branches}
        currentUserId={session!.user.id}
        locale={currentLocale}
      />
    </section>
  );
}