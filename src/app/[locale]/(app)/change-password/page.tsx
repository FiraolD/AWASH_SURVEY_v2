"use client";

import { use, useState } from "react";
import { KeyRound } from "lucide-react";
import { changePassword } from "@/server/actions/auth";
import { signOut } from "next-auth/react";
import { Button } from "@/components/ui/Button";
import { Input, Field } from "@/components/ui/Input";
import { toast } from "@/components/ui/Toast";

export default function ChangePasswordPage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = use(params);
  const tr = (am: string, en: string) => (locale === "am" ? am : en);

  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [saving, setSaving] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (newPassword.length < 6) {
      return toast.error(
        tr(
          "የይለፍ ቃል ቢያንስ 6 ፊደላት መሆን አለበት",
          "Password must be at least 6 characters",
        ),
      );
    }
    if (newPassword !== confirmPassword) {
      return toast.error(
        tr("የይለፍ ቃሎቹ አይዛመዱም", "Passwords do not match"),
      );
    }

    setSaving(true);
    try {
      await changePassword(newPassword);
      toast.success(
        tr("የይለፍ ቃል በተሳካ ሁኔታ ተቀይሯል!", "Password changed successfully!"),
      );
      await signOut({ callbackUrl: `/${locale}/login` });
    } catch {
      toast.error(tr("የይለፍ ቃል መቀየር አልተሳካም", "Failed to change password"));
      setSaving(false);
    }
  };

  return (
    <div className="flex min-h-[70vh] items-center justify-center p-4">
      <div className="w-full max-w-md rounded-[var(--r-lg)] border border-[color:var(--line)] bg-white p-8 shadow-[var(--shadow-sm)]">
        <div className="mb-6 flex items-start gap-3.5">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-[#bfdbfe] bg-[color:var(--acc-2)] text-[color:var(--acc)]">
            <KeyRound className="h-5 w-5" />
          </div>
          <div>
            <h1 className="text-xl font-semibold tracking-tight text-[color:var(--ink)]">
              {tr("የይለፍ ቃል ቀይር", "Change Password")}
            </h1>
            <p className="mt-1 text-xs leading-relaxed text-[color:var(--mut)]">
              {tr(
                "ለደህንነት ሲባል አዲስ የይለፍ ቃል ያዘጋጁ። ከተቀየረ በኋላ እንደገና መግባት ያስፈልጋል።",
                "Set a strong password of at least 6 characters. You will sign back in once updated.",
              )}
            </p>
          </div>
        </div>

        <form onSubmit={submit} className="space-y-4">
          <Field label={tr("አዲስ የይለፍ ቃል", "New Password")} required>
            <Input
              type="password"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              placeholder="••••••••"
              autoFocus
            />
          </Field>
          <Field label={tr("የይለፍ ቃሉን ያረጋግጡ", "Confirm Password")} required>
            <Input
              type="password"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              placeholder="••••••••"
            />
          </Field>
          <div className="pt-1">
            <Button
              type="submit"
              variant="primary"
              className="w-full"
              loading={saving}
            >
              {tr("የይለፍ ቃል አዘምን", "Update Password")}
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
}