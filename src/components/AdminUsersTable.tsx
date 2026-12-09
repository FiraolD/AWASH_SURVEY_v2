"use client";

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
import { unwrap } from "@/lib/action-result";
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
          unwrap(await setUserActive(row.id, true));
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
        unwrap(await setUserActive(row.id, false));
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
      <div className="rounded-[var(--r-lg)] border border-[color:var(--line)] bg-[color:var(--card)] p-4 shadow-[var(--shadow-xs)]">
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

      <div className="overflow-hidden rounded-[var(--r-lg)] border border-[color:var(--line)] bg-[color:var(--card)] shadow-[var(--shadow-xs)]">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="border-b border-[color:var(--line)] bg-[color:var(--bg)] text-left text-[11px] font-semibold uppercase tracking-wider text-[color:var(--mut)]">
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
                      <p className="text-sm font-medium text-[color:var(--ink)]">
                        {tr("ምንም ተጠቃሚ አልተገኘም", "No users match these filters")}
                      </p>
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
                        <span className="flex h-8 w-8 flex-none items-center justify-center rounded-md border border-[color:var(--acc-line)] bg-[color:var(--acc-2)] text-xs font-semibold text-[color:var(--acc-ink)]">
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
                      <div>
                        {r.branchNames
                          ? locale === "am"
                            ? r.branchNames.am ?? r.branchNames.en
                            : r.branchNames.en ?? r.branchCode
                          : "—"}
                      </div>
                      {r.role === "supervisor" && r.branchScope === "branch" && (
                        <span className="mt-0.5 inline-block rounded bg-[color:var(--surface-subtle)] px-1.5 py-0.5 text-[10px] font-medium text-[color:var(--mut)]">
                          {tr("የራሱ ቅርንጫፍ ብቻ", "Own branch only")}
                        </span>
                      )}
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
  const [branchScope, setBranchScope] = useState<"all" | "branch">(
    initial?.branchScope ?? "all",
  );
  const [preferredLang, setPreferredLang] = useState<"en" | "am" | "om">(
    (initial?.preferredLang as "en" | "am" | "om") ?? "am",
  );
  const [temporaryPassword, setTemporaryPassword] = useState("");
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
    setBranchScope(initial?.branchScope ?? "all");
    setPreferredLang(
      (initial?.preferredLang as "en" | "am" | "om") ?? "am",
    );
    setTemporaryPassword("");
  }, [open, initial, branches]);

  const submit = async () => {
    if (!username.trim()) return toast.error("Username is required");
    if (!fullName.trim()) return toast.error("Name is required");
    if (!email.trim()) return toast.error("Email is required");
    if (!isEdit && temporaryPassword.length < 16) {
      return toast.error(
        tr("ጊዜያዊ የይለፍ ቃሉ ቢያንስ 16 ቁምፊ መሆን አለበት", "Temporary password must be at least 16 characters"),
      );
    }

    setSaving(true);
    try {
      if (isEdit) {
        unwrap(await updateUser({
          id: initial!.id,
          username,
          email,
          fullName,
          phone,
          role,
          branchId: Number(branchId),
          branchScope: role === "supervisor" ? branchScope : "all",
          preferredLang,
        }));
        toast.success("User updated");
      } else {
        unwrap(await createUser({
          username,
          email,
          fullName,
          phone,
          role,
          branchId: Number(branchId),
          branchScope: role === "supervisor" ? branchScope : "all",
          preferredLang,
        }, temporaryPassword));
        toast.success(
          tr(
            "ተጠቃሚው ተፈጥሯል። ጊዜያዊ የይለፍ ቃሉን በደህንነት ያካፍሉ።",
            "User created. Share the temporary password securely.",
          ),
        );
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
        {!isEdit && (
          <Field
            label={tr("ጊዜያዊ የይለፍ ቃል", "Temporary password")}
            required
            hint={tr("ቢያንስ 16 ቁምፊ፤ በደህንነት ያካፍሉ", "At least 16 characters; share it securely")}
          >
            <Input
              type="password"
              value={temporaryPassword}
              onChange={(e) => setTemporaryPassword(e.target.value)}
              autoComplete="new-password"
              minLength={16}
              maxLength={128}
            />
          </Field>
        )}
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
        {role === "supervisor" && (
          <Field
            label={tr("የሱፐርቫይዘር ወሰን", "Supervisor visibility")}
            hint={tr(
              "የራሱን ቅርንጫፍ ብቻ ወይም ሁሉንም ቅርንጫፎች እንዲያይ ይወስኑ",
              "Restrict to assigned branch or allow all branches",
            )}
          >
            <Select
              value={branchScope}
              onChange={(e) =>
                setBranchScope(e.target.value as "all" | "branch")
              }
            >
              <option value="all">
                {tr("ሁሉም ቅርንጫፎች", "All branches")}
              </option>
              <option value="branch">
                {tr("የተመደበው ቅርንጫፍ ብቻ", "Assigned branch only")}
              </option>
            </Select>
          </Field>
        )}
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
  const [temporaryPassword, setTemporaryPassword] = useState("");

  useEffect(() => {
    if (!user) setTemporaryPassword("");
  }, [user]);

  const submit = async () => {
    if (!user) return;
    if (temporaryPassword.length < 16) {
      return toast.error(
        tr("ጊዜያዊ የይለፍ ቃሉ ቢያንስ 16 ቁምፊ መሆን አለበት", "Temporary password must be at least 16 characters"),
      );
    }
    setSaving(true);
    try {
      unwrap(await resetUserPassword(user.id, temporaryPassword));
      setTemporaryPassword("");
      toast.success(
        tr(
          "የይለፍ ቃሉ ተቀይሯል። በደህንነት ያካፍሉ።",
          "Password reset. Share the temporary password securely.",
        ),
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
            {tr("የይለፍ ቃል አስቀምጥ", "Set temporary password")}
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
          <p className="mt-3 rounded-[var(--r)] border border-[color:var(--warn-line)] bg-[color:var(--warn-2)] px-3 py-2 text-xs text-[color:var(--warn)]">
            {tr(
              "ቢያንስ 16 ቁምፊ ያለው ጊዜያዊ የይለፍ ቃል ያዘጋጁ። ተጠቃሚው በሚቀጥለው መግቢያ ላይ ይቀይረዋል።",
              "Set a temporary password of at least 16 characters. The user must change it at next sign-in.",
            )}
          </p>
          <Field label={tr("ጊዜያዊ የይለፍ ቃል", "Temporary password")} required>
            <Input
              type="password"
              value={temporaryPassword}
              onChange={(e) => setTemporaryPassword(e.target.value)}
              autoComplete="new-password"
              minLength={16}
              maxLength={128}
            />
          </Field>
        </>
      )}
    </Modal>
  );
}