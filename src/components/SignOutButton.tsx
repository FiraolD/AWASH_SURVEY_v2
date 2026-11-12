"use client";
import { LogOut } from "lucide-react";
import { doSignOut } from "@/server/actions/auth";

export function SignOutButton({ label, locale }: { label: string; locale: string }) {
  return (
    <form action={() => doSignOut(locale)}>
      <button
        type="submit"
        className="inline-flex h-8 items-center gap-1.5 rounded-md border border-[color:var(--line)] bg-white px-2.5 text-xs font-medium text-[color:var(--ink-2)] hover:border-[#fecaca] hover:bg-[color:var(--rep-2)] hover:text-[color:var(--rep)] whitespace-nowrap"
      >
        <LogOut className="h-3.5 w-3.5" />
        <span>{label}</span>
      </button>
    </form>
  );
}