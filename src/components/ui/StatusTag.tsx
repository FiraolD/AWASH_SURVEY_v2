import type { ReactNode } from "react";

export type StatusTone = "neutral" | "accent" | "success" | "warn" | "danger" | "info";

const TONE_MAP: Record<StatusTone, string> = {
  neutral:
    "border-[color:var(--line)] bg-[color:var(--surface-subtle)] text-[color:var(--ink-2)]",
  accent:
    "border-[#bfdbfe] bg-[color:var(--acc-2)] text-[color:var(--acc)]",
  success:
    "border-[#bbf7d0] bg-[color:var(--success-2)] text-[#15803d]",
  warn:
    "border-[#fde68a] bg-[color:var(--warn-2)] text-[#b45309]",
  danger:
    "border-[#fecaca] bg-[color:var(--rep-2)] text-[color:var(--rep)]",
  info:
    "border-[#bfdbfe] bg-[color:var(--fix-2)] text-[color:var(--fix)]",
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
