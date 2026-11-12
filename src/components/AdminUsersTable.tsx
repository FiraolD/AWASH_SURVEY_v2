"use client";

<<<<<<< HEAD
import { unwrap } from "@/lib/action-result";
import { formatDateTime } from "@/lib/format";
=======
>>>>>>> fc59006e169cab5f3045cc0925af9670426a96d2
import { useEffect, useState, useTransition } from "react";
import { useRouter, useSearchParams, usePathname } from "next/navigation";
import {
  Ban,
  CheckCircle2,
  KeyRound,
  Pencil,
  Plus,
  Power,
  RotateCcw,
  Search,
  Shield,
  Users as UsersIcon,
} from "lucide-react";
import { Button } from "@/components/ui/Button";
import { ConfirmDialog, Modal } from "@/components/ui/Modal";
import { Field, Input, Select } from "@/components/ui/Input";
import { Pagination } from "@/components/ui/Pagination";
import { StatusTag, type StatusTone } from "@/components/ui/StatusTag";
import { toast } from "@/components/ui/Toast";
import {
  createUser,
  updateUser,
  setUserActive,
  resetUserPassword,
} from "@/server/actions/users";
import type { UserRow } from "@/server/queries/users";

type Branch = { id: number; code: string; names: Record<string, string> };

export function AdminUsersTable({
  rows,
  total,
  page,
  pageSize,
  branches,
  currentUserId,
  locale,
}: {
  rows: UserRow[];
  total: number;
  page: number;
  pageSize: number;
  branches: Branch[];
  currentUserId: string;
  locale: string;
}) {
  const router = useRouter();
  const path = usePathname();
  const sp = useSearchParams();
  const [, start] = useTransition();

  const tr = (am: string, en: string) => (locale === "am" ? am : en);

  const [q, setQ] = useState(sp?.get("q") ?? "");
  const [role, setRole] = useState(sp?.get("role") ?? "");
  const [branch, setBranch] = useState(sp?.get("branch") ?? "");
  const [active, setActive] = useState(sp?.get("active") ?? "all");

  const [creating, setCreating] = useState(false);
  const [editing, setEditing] = useState<UserRow | null>(null);
  const [resetting, setResetting] = useState<UserRow | null>(null);
  const [confirmDeactivate, setConfirmDeactivate] = useState<UserRow | null>(null);

  const applyFilters = () => {
    const next = new URLSearchParams();
    if (q.trim()) next.set("q", q.trim());
    if (role) next.set("role", role);
    if (branch) next.set("branch", branch);
    if (active && active !== "all") next.set("active", active);
    next.set("page", "1");
    router.push(`${path}?${next.toString()}`);
  };

  const clearFilters = () => {
    setQ("");
    setRole("");
    setBranch("");
    setActive("all");
    router.push(path);
  };

  const toggleActive = (row: UserRow) => {
    if (row.isActive) {
      setConfirmDeactivate(row);
    } else {
      start(async () => {
        try {
          await setUserActive(row.id, true);
          toast.success(tr("ተጠቃሚው እንደገና ነቅቷል", "User reactivated"));
          router.refresh();
        } catch (err) {
          toast.error(err instanceof Error ? err.message : "Failed");
        }
      });
    }
  };

  const doDeactivate = (row: UserRow) => {
    start(async () => {
      try {
        await setUserActive(row.id, false);
        toast.success(tr("ተጠቃሚው ጠፍቷል", "User deactivated"));
        router.refresh();
      } catch (err) {
        toast.error(err instanceof Error ? err.message : "Failed");
      }
    });
  };

  const roleMeta: Record<UserRow["role"], { label: string; tone: StatusTone }> = {
    admin: { label: tr("አስተዳዳሪ", "Admin"), tone: "accent" },
    supervisor: { label: tr("ሱፐርቫይዘር", "Supervisor"), tone: "info" },
    surveyor: { label: tr("ሰርቬየር", "Surveyor"), tone: "neutral" },
  };

  const hasFilters = Boolean(q.trim() || role || branch || (active && active !== "all"));

  return (
    <>
      <div className="rounded-[var(--r-lg)] border border-[color:var(--line)] bg-white p-4 shadow-[var(--shadow-xs)]">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-12">
          <div className="relative lg:col-span-4">
            <Search
              aria-hidden="true"
              className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[color:var(--mut)]"
            />
            <Input
              value={q}
              onChange={(e) => setQ(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && applyFilters()}
              placeholder={tr(
                "ስም፣ ኢሜይል ወይም ስልክ ፈልግ…",
                "Search name, username, email, or phone…",
              )}
              className="pl-9"
            />
          </div>
          <div className="lg:col-span-2">
            <Select value={role} onChange={(e) => setRole(e.target.value)}>
              <option value="">{tr("ሁሉም ሚናዎች", "All roles")}</option>
              <option value="admin">{tr("አስተዳዳሪ", "Admin")}</option>
              <option value="supervisor">{tr("ሱፐርቫይዘር", "Supervisor")}</option>
              <option value="surveyor">{tr("ሰርቬየር", "Surveyor")}</option>
            </Select>
          </div>
          <div className="lg:col-span-2">
            <Select value={branch} onChange={(e) => setBranch(e.target.value)}>
              <option value="">{tr("ሁሉም ቅርንጫፎች", "All branches")}</option>
              {branches.map((b) => (
                <option key={b.id} value={b.id}>
                  {locale === "am"
                    ? b.names.am ?? b.names.en
                    : b.names.en ?? b.code}
                </option>
              ))}
            </Select>
          </div>
          <div className="lg:col-span-2">
            <Select value={active} onChange={(e) => setActive(e.target.value)}>
              <option value="all">{tr("ሁሉም", "All statuses")}</option>
              <option value="active">{tr("ንቁ ብቻ", "Active only")}</option>
              <option value="inactive">{tr("የተሰናበቱ ብቻ", "Inactive only")}</option>
            </Select>
          </div>
          <div className="flex items-center gap-2 lg:col-span-2">
            <Button
              variant="ghost"
              onClick={clearFilters}
              disabled={!hasFilters}
              className="flex-1"
              icon={<RotateCcw className="h-3.5 w-3.5" />}
            >
              {tr("አጽዳ", "Clear")}
            </Button>
            <Button variant="secondary" onClick={applyFilters} className="flex-1">
              {tr("አጣራ", "Apply")}
            </Button>
          </div>
        </div>

        <div className="mt-3.5 flex flex-wrap items-center justify-between gap-3 border-t border-[color:var(--line)] pt-3">
          <p className="text-xs tabular-nums text-[color:var(--mut)]">
            {total.toLocaleString()} {tr("ተጠቃሚዎች", total === 1 ? "user" : "users")}
          </p>
          <Button
            variant="primary"
            size="sm"
            onClick={() => setCreating(true)}
            icon={<Plus className="h-3.5 w-3.5" />}
          >
            {tr("ተጠቃሚ ጨምር", "Add user")}
          </Button>
        </div>
      </div>

<<<<<<< HEAD
      {/* Table */}
      {/* Phones: cards */}
      <div className="space-y-3 md:hidden">
        {rows.length === 0 && (
          <div className="rounded-[var(--r-lg)] border border-[color:var(--line)] bg-white px-4 py-10 text-center text-[color:var(--mut)]">
            {tr("ምንም ተጠቃሚ አልተገኘም", "No users match these filters")}
          </div>
        )}
        {rows.map((r) => {
          const isMe = r.id === currentUserId;
          return (
            <div
              key={r.id}
              className={"rounded-[var(--r-lg)] border border-[color:var(--line)] bg-white p-4 shadow-[var(--shadow-sm)] " + (r.isActive ? "" : "opacity-60")}
            >
              <div className="flex items-start gap-3">
                <span className="flex h-10 w-10 flex-none items-center justify-center rounded-full bg-[color:var(--acc)] text-sm font-semibold text-white">
                  {r.fullName.split(" ").map((p) => p[0]).slice(0, 2).join("").toUpperCase()}
                </span>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-medium">{r.fullName}</span>
                    {isMe && <span className="rounded-full bg-[color:var(--bg)] px-1.5 py-0.5 text-[10px] text-[color:var(--mut)]">{tr("እርስዎ", "you")}</span>}
                    {roleBadge(r.role)}
                  </div>
                  <div className="font-mono text-xs text-[color:var(--ink-2)]">{r.username}</div>
                  <div className="truncate font-mono text-xs text-[color:var(--mut)]">{r.email}</div>
                  {r.phone && <div className="text-xs text-[color:var(--mut)]">{r.phone}</div>}
                  <div className="mt-1 text-xs text-[color:var(--mut)]">
                    {r.branchNames ? (locale === "am" ? r.branchNames.am ?? r.branchNames.en : r.branchNames.en ?? r.branchCode) : "—"}
                    {" · "}
                    {r.lastLoginAt ? formatDateTime(r.lastLoginAt) : tr("አልገባም", "Never")}
                  </div>
                </div>
              </div>
              <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
                <span className={"inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-[11px] font-medium " + (r.isActive ? "bg-[color:var(--success-2)] text-[color:var(--success)]" : "bg-[color:var(--bg)] text-[color:var(--mut)]")}>
                  <span className={"h-1.5 w-1.5 rounded-full " + (r.isActive ? "bg-[color:var(--success)]" : "bg-[color:var(--mut)]")} />
                  {r.isActive ? tr("ንቁ", "Active") : tr("ተሰናብቷል", "Inactive")}
                </span>
                <div className="flex items-center gap-1">
                  <Button variant="secondary" size="sm" onClick={() => setEditing(r)}>{tr("አርትዕ", "Edit")}</Button>
                  <Button variant="secondary" size="sm" onClick={() => setResetting(r)}>{tr("የይለፍ ቃል", "Password")}</Button>
                  <Button variant={r.isActive ? "outline-danger" : "secondary"} size="sm" disabled={isMe && r.isActive} onClick={() => toggleActive(r)}>
                    {r.isActive ? tr("አቁም", "Deactivate") : tr("አንቃ", "Activate")}
                  </Button>
                </div>
              </div>
            </div>
          );
        })}
        <div className="rounded-[var(--r-lg)] border border-[color:var(--line)] bg-white">
          <Pagination page={page} pageSize={pageSize} total={total} />
        </div>
      </div>

      {/* Tablets and desktops: table */}
      <div className="hidden overflow-x-auto md:block rounded-[var(--r-lg)] border border-[color:var(--line)] bg-white shadow-[var(--shadow-sm)]">
        <table className="w-full text-sm">
          <thead className="bg-[color:var(--bg)] text-left text-xs uppercase tracking-wide text-[color:var(--mut)]">
            <tr>
              <th className="px-4 py-3">{tr("ስም", "Name")}</th>
              <th className="px-4 py-3">{tr("የተጠቃሚ ስም", "Username")}</th>
              <th className="px-4 py-3">{tr("ኢሜይል", "Email")}</th>
              <th className="hidden px-4 py-3 md:table-cell">{tr("ሚና", "Role")}</th>
              <th className="hidden px-4 py-3 lg:table-cell">{tr("ቅርንጫፍ", "Branch")}</th>
              <th className="hidden px-4 py-3 xl:table-cell">{tr("የመጨረሻ መግቢያ", "Last login")}</th>    
              <th className="px-4 py-3">{tr("ሁኔታ", "Status")}</th>
              <th className="w-32 px-4 py-3"></th>
            </tr>
          </thead>
          <tbody>
            {rows.length === 0 && (
=======
      <div className="overflow-hidden rounded-[var(--r-lg)] border border-[color:var(--line)] bg-white shadow-[var(--shadow-xs)]">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="border-b border-[color:var(--line)] bg-[color:var(--bg)] text-left text-[11px] font-semibold uppercase tracking-wider text-[color:var(--mut)]">
>>>>>>> fc59006e169cab5f3045cc0925af9670426a96d2
              <tr>
                <th className="px-4 py-3 whitespace-nowrap">{tr("ስም", "Name")}</th>
                <th className="px-4 py-3 whitespace-nowrap">{tr("የተጠቃሚ ስም", "Username")}</th>
                <th className="px-4 py-3 whitespace-nowrap">{tr("ኢሜይል", "Email")}</th>
                <th className="hidden px-4 py-3 whitespace-nowrap md:table-cell">
                  {tr("ሚና", "Role")}
                </th>
                <th className="hidden px-4 py-3 whitespace-nowrap lg:table-cell">
                  {tr("ቅርንጫፍ", "Branch")}
                </th>
                <th className="hidden px-4 py-3 whitespace-nowrap xl:table-cell">
                  {tr("የመጨረሻ መግቢያ", "Last login")}
                </th>
                <th className="px-4 py-3 whitespace-nowrap">{tr("ሁኔታ", "Status")}</th>
                <th className="w-28 px-4 py-3 text-right whitespace-nowrap">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[color:var(--line)]">
              {rows.length === 0 && (
                <tr>
                  <td colSpan={8} className="px-4 py-14 text-center">
                    <div className="mx-auto flex max-w-sm flex-col items-center space-y-2">
                      <div className="flex h-10 w-10 items-center justify-center rounded-lg border border-[color:var(--line)] bg-[color:var(--surface-subtle)] text-[color:var(--mut)]">
                        <UsersIcon className="h-5 w-5" />
                      </div>
<<<<<<< HEAD
                    </div>
                  </td>
                  <td className="px-4 py-3">
                    {/* <-- ADDED: Display username --> */}
                    <span className="font-mono text-xs font-medium">{r.username}</span>
                  </td>
                  <td className="px-4 py-3">
                    <span className="font-mono text-xs">{r.email}</span>
                  </td>
                  <td className="hidden px-4 py-3 md:table-cell">
                    {roleBadge(r.role)}
                  </td>
                  <td className="hidden px-4 py-3 text-xs lg:table-cell">
                    {r.branchNames ? (locale === "am" ? r.branchNames.am ?? r.branchNames.en : r.branchNames.en ?? r.branchCode) : "—"}
                  </td>
                  <td className="hidden px-4 py-3 text-xs tabular-nums text-[color:var(--mut)] xl:table-cell">
                    {r.lastLoginAt ? formatDateTime(r.lastLoginAt) : tr("አልገባም", "Never")}
                  </td>
                  <td className="px-4 py-3">
                    <span className={"inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-[11px] font-medium " + (r.isActive ? "bg-[color:var(--success-2)] text-[color:var(--success)]" : "bg-[color:var(--bg)] text-[color:var(--mut)]")}>
                      <span className={"h-1.5 w-1.5 rounded-full " + (r.isActive ? "bg-[color:var(--success)]" : "bg-[color:var(--mut)]")} />
                      {r.isActive ? tr("ንቁ", "Active") : tr("ተሰናብቷል", "Inactive")}
                    </span>
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex items-center justify-end gap-1">
                      <Button variant="icon" size="xs" title={tr("አርትዕ", "Edit")} onClick={() => setEditing(r)}>
                        <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M12 20h9M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4Z" /></svg>
                      </Button>
                      <Button variant="icon" size="xs" title={tr("የይለፍ ቃል ቀይር", "Reset password")} onClick={() => setResetting(r)}>
                        <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><rect x="3" y="11" width="18" height="11" rx="2" /><path d="M7 11V7a5 5 0 0 1 10 0v4" /></svg>
                      </Button>
                      <Button variant="icon" size="xs" title={r.isActive ? tr("አቁም", "Deactivate") : tr("አንቃ", "Activate")} disabled={isMe && r.isActive} onClick={() => toggleActive(r)}>
                        {r.isActive ? (
                          <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M18.36 6.64A9 9 0 1 1 5.64 6.64M12 2v10" /></svg>
                        ) : (
                          <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M5 12h14M12 5v14" /></svg>
                        )}
                      </Button>
=======
                      <p className="text-sm font-medium text-[color:var(--ink)]">
                        {tr("ምንም ተጠቃሚ አልተገኘም", "No users match these filters")}
                      </p>
>>>>>>> fc59006e169cab5f3045cc0925af9670426a96d2
                    </div>
                  </td>
                </tr>
              )}
              {rows.map((r) => {
                const isMe = r.id === currentUserId;
                const rm = roleMeta[r.role];
                return (
                  <tr
                    key={r.id}
                    className={
                      "transition-colors " +
                      (r.isActive ? "hover:bg-[color:var(--bg)]/60" : "opacity-65")
                    }
                  >
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-2.5">
                        <span className="flex h-8 w-8 flex-none items-center justify-center rounded-md border border-[#bfdbfe] bg-[color:var(--acc-2)] text-xs font-semibold text-[color:var(--acc)]">
                          {r.fullName
                            .split(" ")
                            .filter(Boolean)
                            .map((p) => p[0])
                            .slice(0, 2)
                            .join("")
                            .toUpperCase()}
                        </span>
                        <div className="min-w-0">
                          <div className="truncate font-medium text-[color:var(--ink)]">
                            {r.fullName}
                            {isMe && (
                              <span className="ml-1.5 text-xs font-normal text-[color:var(--mut)]">
                                ({tr("እርስዎ", "you")})
                              </span>
                            )}
                          </div>
                          {r.phone && (
                            <div className="truncate font-mono text-xs tabular-nums text-[color:var(--mut)]">
                              {r.phone}
                            </div>
                          )}
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap">
                      <span className="font-mono text-xs font-medium text-[color:var(--ink)]">
                        {r.username}
                      </span>
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap">
                      <span className="font-mono text-xs text-[color:var(--ink-2)]">
                        {r.email}
                      </span>
                    </td>
                    <td className="hidden px-4 py-3 whitespace-nowrap md:table-cell">
                      <StatusTag tone={rm.tone} icon={<Shield className="h-3 w-3" />}>
                        {rm.label}
                      </StatusTag>
                    </td>
                    <td className="hidden px-4 py-3 text-xs text-[color:var(--ink-2)] lg:table-cell">
                      {r.branchNames
                        ? locale === "am"
                          ? r.branchNames.am ?? r.branchNames.en
                          : r.branchNames.en ?? r.branchCode
                        : "—"}
                    </td>
                    <td className="hidden px-4 py-3 font-mono text-xs tabular-nums text-[color:var(--mut)] xl:table-cell whitespace-nowrap">
                      {r.lastLoginAt
                        ? new Date(r.lastLoginAt).toLocaleString(
                            locale === "am" ? "am-ET" : "en-GB",
                            { dateStyle: "short", timeStyle: "short" },
                          )
                        : tr("አልገባም", "Never")}
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap">
                      {r.isActive ? (
                        <StatusTag
                          tone="success"
                          icon={<CheckCircle2 className="h-3 w-3" />}
                        >
                          {tr("ንቁ", "Active")}
                        </StatusTag>
                      ) : (
                        <StatusTag tone="neutral" icon={<Ban className="h-3 w-3" />}>
                          {tr("ተሰናብቷል", "Inactive")}
                        </StatusTag>
                      )}
                    </td>
                    <td className="px-4 py-3 text-right whitespace-nowrap">
                      <div className="inline-flex items-center justify-end gap-1">
                        <Button
                          variant="icon"
                          size="xs"
                          title={tr("አርትዕ", "Edit")}
                          aria-label={tr("አርትዕ", "Edit")}
                          onClick={() => setEditing(r)}
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </Button>
                        <Button
                          variant="icon"
                          size="xs"
                          title={tr("የይለፍ ቃል ቀይር", "Reset password")}
                          aria-label={tr("የይለፍ ቃል ቀይር", "Reset password")}
                          onClick={() => setResetting(r)}
                        >
                          <KeyRound className="h-3.5 w-3.5" />
                        </Button>
                        <Button
                          variant="icon"
                          size="xs"
                          title={
                            r.isActive
                              ? tr("አቁም", "Deactivate")
                              : tr("አንቃ", "Activate")
                          }
                          aria-label={
                            r.isActive
                              ? tr("አቁም", "Deactivate")
                              : tr("አንቃ", "Activate")
                          }
                          disabled={isMe && r.isActive}
                          onClick={() => toggleActive(r)}
                        >
                          {r.isActive ? (
                            <Power className="h-3.5 w-3.5" />
                          ) : (
                            <Plus className="h-3.5 w-3.5" />
                          )}
                        </Button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <div className="border-t border-[color:var(--line)]">
          <Pagination page={page} pageSize={pageSize} total={total} />
        </div>
      </div>

      <UserFormModal
        open={creating || editing !== null}
        onClose={() => {
          setCreating(false);
          setEditing(null);
        }}
        initial={editing}
        branches={branches}
        locale={locale}
        onSaved={() => {
          setCreating(false);
          setEditing(null);
          router.refresh();
        }}
      />

      <ResetPasswordModal
        user={resetting}
        onClose={() => setResetting(null)}
        locale={locale}
        onSaved={() => {
          setResetting(null);
          router.refresh();
        }}
      />

      <ConfirmDialog
        open={confirmDeactivate !== null}
        onClose={() => setConfirmDeactivate(null)}
        onConfirm={() => confirmDeactivate && doDeactivate(confirmDeactivate)}
        title={tr("ተጠቃሚውን ማቆም?", "Deactivate this user?")}
        confirmLabel={tr("አቁም", "Deactivate")}
        cancelLabel={tr("ሰርዝ", "Cancel")}
        danger
        message={
          confirmDeactivate
            ? tr(
                `${confirmDeactivate.fullName} መግቢያ እንዲከለከል ይደረጋል። ቀደም ሲል የፈጠራቸው ሪፖርቶች አይጠፉም። በኋላ እንደገና ማስጀመር ይችላሉ።`,
                `${confirmDeactivate.fullName} will no longer be able to sign in. Their existing reports are preserved. You can reactivate them later.`,
              )
            : ""
        }
      />
    </>
  );
}

function UserFormModal({
  open,
  onClose,
  initial,
  branches,
  locale,
  onSaved,
}: {
  open: boolean;
  onClose: () => void;
  initial: UserRow | null;
  branches: Branch[];
  locale: string;
  onSaved: () => void;
}) {
  const tr = (am: string, en: string) => (locale === "am" ? am : en);
  const isEdit = initial !== null;

  const [username, setUsername] = useState(initial?.username ?? "");
  const [email, setEmail] = useState(initial?.email ?? "");
  const [fullName, setFullName] = useState(initial?.fullName ?? "");
  const [phone, setPhone] = useState(initial?.phone ?? "");
  const [role, setRole] = useState<UserRow["role"]>(initial?.role ?? "surveyor");
  const [branchId, setBranchId] = useState(
    initial?.branchId ? String(initial.branchId) : String(branches[0]?.id ?? ""),
  );
  const [preferredLang, setPreferredLang] = useState<"en" | "am" | "om">(
    (initial?.preferredLang as "en" | "am" | "om") ?? "am",
  );
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    setUsername(initial?.username ?? "");
    setEmail(initial?.email ?? "");
    setFullName(initial?.fullName ?? "");
    setPhone(initial?.phone ?? "");
    setRole(initial?.role ?? "surveyor");
    setBranchId(
      initial?.branchId
        ? String(initial.branchId)
        : String(branches[0]?.id ?? ""),
    );
    setPreferredLang(
      (initial?.preferredLang as "en" | "am" | "om") ?? "am",
    );
  }, [open, initial, branches]);

  const submit = async () => {
    if (!username.trim()) return toast.error("Username is required");
    if (!fullName.trim()) return toast.error("Name is required");
    if (!email.trim()) return toast.error("Email is required");

    setSaving(true);
    try {
      if (isEdit) {
        await updateUser({
          id: initial!.id,
          username,
          email,
          fullName,
          phone,
          role,
          branchId: Number(branchId),
          preferredLang,
        });
        toast.success("User updated");
      } else {
        await createUser({
          username,
          email,
          fullName,
          phone,
          role,
          branchId: Number(branchId),
          preferredLang,
        });
        toast.success("User created. Default password is Insurance123");
      }
      onSaved();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Save failed");
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={isEdit ? tr("ተጠቃሚ አርትዕ", "Edit user") : tr("አዲስ ተጠቃሚ", "Add user")}
      width="max-w-2xl"
      footer={
        <>
          <Button variant="secondary" size="sm" onClick={onClose}>
            {tr("ሰርዝ", "Cancel")}
          </Button>
          <Button variant="primary" size="sm" onClick={submit} loading={saving}>
            {isEdit
              ? tr("ለውጦችን አስቀምጥ", "Save changes")
              : tr("ተጠቃሚ ፍጠር", "Create user")}
          </Button>
        </>
      }
    >
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <Field label={tr("የተጠቃሚ ስም", "Username")} required>
          <Input
            value={username}
            onChange={(e) => setUsername(e.target.value)}
            placeholder="e.g. firaol.d"
            autoFocus
          />
        </Field>
        <Field label={tr("ሙሉ ስም", "Full name")} required>
          <Input
            value={fullName}
            onChange={(e) => setFullName(e.target.value)}
            placeholder={tr("ለምሳሌ አበበ ከበደ", "e.g. Abebe Kebede")}
          />
        </Field>
        <Field label={tr("ኢሜይል", "Email")} required>
          <Input
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="name@awash.example"
          />
        </Field>
        <Field label={tr("ስልክ", "Phone")} hint={tr("አማራጭ", "Optional")}>
          <Input
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            placeholder="+251 9XX XXX XXX"
          />
        </Field>
        <Field label={tr("ሚና", "Role")} required>
          <Select
            value={role}
            onChange={(e) => setRole(e.target.value as UserRow["role"])}
          >
            <option value="surveyor">{tr("ሰርቬየር", "Surveyor")}</option>
            <option value="supervisor">{tr("ሱፐርቫይዘር", "Supervisor")}</option>
            <option value="admin">{tr("አስተዳዳሪ", "Admin")}</option>
          </Select>
        </Field>
        <Field label={tr("ቅርንጫፍ", "Branch")} required>
          <Select
            value={branchId}
            onChange={(e) => setBranchId(e.target.value)}
          >
            {branches.map((b) => (
              <option key={b.id} value={b.id}>
                {locale === "am"
                  ? b.names.am ?? b.names.en
                  : b.names.en ?? b.code}
              </option>
            ))}
          </Select>
        </Field>
        <Field label={tr("ተመራጭ ቋንቋ", "Preferred language")} required>
          <Select
            value={preferredLang}
            onChange={(e) =>
              setPreferredLang(e.target.value as "en" | "am" | "om")
            }
          >
            <option value="am">አማርኛ</option>
            <option value="en">English</option>
            <option value="om">Afaan Oromoo</option>
          </Select>
        </Field>
      </div>
    </Modal>
  );
}

function ResetPasswordModal({
  user,
  onClose,
  locale,
  onSaved,
}: {
  user: UserRow | null;
  onClose: () => void;
  locale: string;
  onSaved: () => void;
}) {
  const tr = (am: string, en: string) => (locale === "am" ? am : en);
  const [saving, setSaving] = useState(false);

  const submit = async () => {
    if (!user) return;
    setSaving(true);
    try {
      await resetUserPassword(user.id);
      toast.success(
        tr("የይለፍ ቃል ወደ Insurance123 ተቀይሯል", "Password reset to Insurance123"),
      );
      onSaved();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Reset failed");
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      open={user !== null}
      onClose={onClose}
      title={tr("የይለፍ ቃል ቀይር", "Reset password")}
      width="max-w-md"
      footer={
        <>
          <Button variant="secondary" size="sm" onClick={onClose}>
            {tr("ሰርዝ", "Cancel")}
          </Button>
          <Button variant="danger" size="sm" onClick={submit} loading={saving}>
            {tr("ወደ ነባሪ መልስ", "Reset to Default")}
          </Button>
        </>
      }
    >
      {user && (
        <>
          <p className="text-sm text-[color:var(--ink)]">
            {tr(
              `እርግጠኛ ነዎት ${user.fullName} የይለፍ ቃል መቀየር ይፈልጋሉ?`,
              `Are you sure you want to reset the password for ${user.fullName}?`,
            )}
          </p>
          <p className="mt-3 rounded-[var(--r)] border border-[#fde68a] bg-[color:var(--warn-2)] px-3 py-2 text-xs text-[#b45309]">
            {tr(
              "የይለፍ ቃሉ ወደ Insurance123 ይመለሳል። ተጠቃሚው በሚቀጥለው ጊዜ ሲገባ እንዲቀይረው ይጠየቃል።",
              "The password will be reset to Insurance123. The user will be forced to change it on their next login.",
            )}
          </p>
        </>
      )}
    </Modal>
  );
}