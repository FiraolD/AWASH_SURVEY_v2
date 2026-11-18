"use client";
import { LogOut } from "lucide-react";
import { doSignOut } from "@/server/actions/auth";

export function SignOutButton({ label, locale }: { label: string; locale: string }) {
  return (
    <form action={() => doSignOut(locale)}>
      <button
        type="submit"
        className="inline-flex h-9 items-center gap-1.5 rounded-[var(--r)] border border-[color:var(--line)] bg-[color:var(--card)] px-3 text-xs font-medium text-[color:var(--ink-2)] hover:border-[color:var(--rep-line)] hover:bg-[color:var(--rep-2)] hover:text-[color:var(--rep)] whitespace-nowrap shrink-0"
      >
        <LogOut className="h-3.5 w-3.5" />
        <span className="hidden sm:inline">{label}</span>
      </button>
    </form>
  );
}