import type { ReactNode } from "react";

export type StatusTone = "neutral" | "accent" | "success" | "warn" | "danger" | "info";

const TONE_MAP: Record<StatusTone, string> = {
  neutral:
    "border-[color:var(--line)] bg-[color:var(--surface-subtle)] text-[color:var(--ink-2)]",
  accent:
    "border-[color:var(--acc-line)] bg-[color:var(--acc-2)] text-[color:var(--acc-ink)]",
  success:
    "border-[color:var(--success-line)] bg-[color:var(--success-2)] text-[color:var(--success)]",
  warn:
    "border-[color:var(--warn-line)] bg-[color:var(--warn-2)] text-[color:var(--warn)]",
  danger:
    "border-[color:var(--rep-line)] bg-[color:var(--rep-2)] text-[color:var(--rep)]",
  info:
    "border-[color:var(--fix-line)] bg-[color:var(--fix-2)] text-[color:var(--fix-ink)]",
};

export function StatusTag({
  tone = "neutral",
  icon,
  children,
  className = "",
}: {
  tone?: StatusTone;
  icon?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-md border px-2 py-0.5 text-xs font-medium whitespace-nowrap shrink-0 ${TONE_MAP[tone]} ${className}`}
    >
      {icon}
      <span>{children}</span>
    </span>
  );
}
