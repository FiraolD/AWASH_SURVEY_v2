"use client";
import { forwardRef, type ButtonHTMLAttributes } from "react";
import { Loader2 } from "lucide-react";

type Variant =
  | "primary"
  | "secondary"
  | "danger"
  | "success"
  | "ghost"
  | "outline-danger"
  | "icon";
type Size = "xs" | "sm" | "md" | "lg";

const VARIANTS: Record<Variant, string> = {
  primary:
    "bg-[color:var(--acc)] text-white border border-transparent shadow-[var(--shadow-xs)] hover:bg-[color:var(--acc-h)] disabled:opacity-50",
  secondary:
    "bg-[color:var(--card)] text-[color:var(--ink)] border border-[color:var(--line-2)] shadow-[var(--shadow-xs)] hover:bg-[color:var(--surface-subtle)] disabled:opacity-50",
  danger:
    "bg-[color:var(--rep)] text-white border border-transparent shadow-[var(--shadow-xs)] hover:bg-[color:var(--rep-h)] disabled:opacity-50",
  success:
    "bg-[color:var(--success)] text-white border border-transparent shadow-[var(--shadow-xs)] hover:opacity-90 disabled:opacity-50",
  ghost:
    "text-[color:var(--ink-2)] border border-transparent hover:bg-[color:var(--surface-subtle)] hover:text-[color:var(--ink)] disabled:opacity-40",
  "outline-danger":
    "bg-[color:var(--card)] border border-[color:var(--rep-line)] text-[color:var(--rep)] hover:bg-[color:var(--rep-2)] disabled:opacity-50",
  icon:
    "text-[color:var(--mut)] border border-transparent hover:bg-[color:var(--surface-subtle)] hover:text-[color:var(--ink)] disabled:opacity-35",
};

const SIZES: Record<Size, string> = {
  xs: "h-7 px-2.5 text-xs gap-1.5",
  sm: "h-9 px-3.5 text-xs font-medium gap-1.5",
  md: "h-10 px-4 text-sm gap-2",
  lg: "h-11 px-5 text-sm gap-2",
};

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: Variant;
  size?: Size;
  loading?: boolean;
  icon?: React.ReactNode;
}

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  {
    variant = "secondary",
    size = "md",
    loading,
    icon,
    className = "",
    children,
    disabled,
    type = "button",
    ...rest
  },
  ref,
) {
  const iconOnlyPadding = variant === "icon" ? "!px-0 w-8" : "";

  return (
    <button
      ref={ref}
      type={type}
      disabled={disabled || loading}
      className={[
        "inline-flex items-center justify-center rounded-[var(--r)] font-medium shrink-0",
        "disabled:cursor-not-allowed whitespace-nowrap select-none",
        VARIANTS[variant],
        SIZES[size],
        iconOnlyPadding,
        className,
      ].join(" ")}
      {...rest}
    >
      {loading ? <Loader2 className="h-4 w-4 animate-spin shrink-0" /> : icon}
      {children}
    </button>
  );
});