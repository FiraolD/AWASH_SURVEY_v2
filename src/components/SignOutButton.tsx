"use client";
import { LogOut } from "lucide-react";
import { doSignOut } from "@/server/actions/auth";

export function SignOutButton({ label, locale }: { label: string; locale: string }) {
  return (
    <form action={() => doSignOut(locale)}>
      <button
        type="submit"
        aria-label={label}
        title={label}
        className="inline-flex h-10 shrink-0 items-center justify-center gap-2 rounded-full border border-[color:var(--line)] bg-[color:var(--card)] px-3 text-xs font-semibold text-[color:var(--ink-2)] shadow-[var(--shadow-xs)] hover:border-[color:var(--rep-line)] hover:bg-[color:var(--rep-2)] hover:text-[color:var(--rep)] sm:px-3.5"
      >
        <LogOut aria-hidden="true" className="h-4 w-4" />
        <span className="hidden sm:inline">{label}</span>
      </button>
    </form>
  );
}