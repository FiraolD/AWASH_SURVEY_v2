"use client";

import { useParams } from "next/navigation";
import { signOut } from "next-auth/react";
import { useState } from "react";
import { Button } from "@/components/ui/Button";
import { Field, Input } from "@/components/ui/Input";
import { toast } from "@/components/ui/Toast";
import { unwrap } from "@/lib/action-result";
import { changePassword } from "@/server/actions/auth";

const DEFAULT_PASSWORD = "Insurance123";

function strengthOf(pw: string): number {
  const points = [
    pw.length >= 8,
    pw.length >= 12,
    /[a-z]/.test(pw) && /[A-Z]/.test(pw),
    /\d/.test(pw),
    /[^A-Za-z0-9]/.test(pw),
  ].filter(Boolean).length;
  return pw.length === 0 ? 0 : Math.min(4, Math.max(1, points));
}

export default function ChangePasswordPage() {
  const { locale } = useParams<{ locale: string }>();
  const tr = (am: string, en: string) => (locale === "am" ? am : en);

  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [show, setShow] = useState(false);
  const [saving, setSaving] = useState(false);

  const score = strengthOf(newPassword);
  const labels = [
    "",
    tr("ደካማ", "Weak"),
    tr("መካከለኛ", "Fair"),
    tr("ጥሩ", "Good"),
    tr("ጠንካራ", "Strong"),
  ];
  const colors = ["", "bg-red-500", "bg-amber-500", "bg-sky-500", "bg-emerald-500"];

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (newPassword.length < 8) return toast.error(tr("የይለፍ ቃል ቢያንስ 8 ቁምፊ መሆን አለበት", "Password must be at least 8 characters"));
    if (newPassword === DEFAULT_PASSWORD) return toast.error(tr("ከነባሪው የተለየ የይለፍ ቃል ይምረጡ", "Please choose a password different from the default one"));
    if (newPassword !== confirmPassword) return toast.error(tr("የይለፍ ቃሎቹ አይመሳሰሉም", "Passwords do not match"));

    setSaving(true);
    try {
      unwrap(await changePassword(newPassword));
      toast.success(tr("የይለፍ ቃል ተቀይሯል!", "Password changed successfully!"));
      // sign out so the session token is refreshed with the new state
      await signOut({ callbackUrl: `/${locale}/login` });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : tr("የይለፍ ቃል መቀየር አልተቻለም", "Failed to change password"));
      setSaving(false);
    }
  };

  return (
    <div className="flex min-h-[80vh] items-center justify-center p-4">
      <div className="w-full max-w-md rounded-xl border border-[color:var(--line)] bg-[color:var(--card)] p-6 shadow-lg sm:p-8">
        <h1 className="mb-2 text-2xl font-semibold text-[color:var(--ink)]">{tr("የይለፍ ቃል ቀይር", "Change password")}</h1>
        <p className="mb-6 text-sm text-[color:var(--mut)]">
          {tr(
            "ለደህንነት ሲባል ከመቀጠልዎ በፊት ነባሪውን የይለፍ ቃል መቀየር አለብዎት።",
            "For security reasons, you must change your default password before continuing.",
          )}
        </p>
        <form onSubmit={submit} className="space-y-4">
          <Field label={tr("አዲስ የይለፍ ቃል", "New password")} required hint={tr("ቢያንስ 8 ቁምፊ", "At least 8 characters")}>
            <Input
              type={show ? "text" : "password"}
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              placeholder="••••••••"
              autoComplete="new-password"
              autoFocus
            />
          </Field>
          {newPassword && (
            <div aria-live="polite">
              <div className="flex gap-1">
                {[1, 2, 3, 4].map((i) => (
                  <span key={i} className={"h-1.5 flex-1 rounded-full " + (i <= score ? colors[score] : "bg-[color:var(--line)]")} />
                ))}
              </div>
              <p className="mt-1 text-xs text-[color:var(--mut)]">{labels[score]}</p>
            </div>
          )}
          <Field label={tr("የይለፍ ቃል አረጋግጥ", "Confirm password")} required>
            <Input
              type={show ? "text" : "password"}
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              placeholder="••••••••"
              autoComplete="new-password"
            />
          </Field>
          <label className="flex cursor-pointer items-center gap-2 text-sm text-[color:var(--ink-2)]">
            <input type="checkbox" checked={show} onChange={(e) => setShow(e.target.checked)} className="h-4 w-4" />
            {tr("የይለፍ ቃሎችን አሳይ", "Show passwords")}
          </label>
          <Button type="submit" variant="primary" className="w-full" loading={saving}>
            {tr("የይለፍ ቃል አዘምን", "Update password")}
          </Button>
        </form>
      </div>
    </div>
  );
}
