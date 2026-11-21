"use client";
import { forwardRef, type InputHTMLAttributes, type SelectHTMLAttributes } from "react";
import { ChevronDown } from "lucide-react";

const BASE =
  "h-10 w-full rounded-[var(--r)] border border-[color:var(--line-2)] bg-[color:var(--card)] px-3 text-sm text-[color:var(--ink)] " +
  "placeholder:text-[color:var(--mut)] " +
  "focus:border-[color:var(--acc-ink)] focus:outline-none focus:ring-2 focus:ring-[color:var(--acc-ring)] " +
  "disabled:bg-[color:var(--bg)] disabled:text-[color:var(--mut)] disabled:cursor-not-allowed transition-shadow";

export const Input = forwardRef<HTMLInputElement, InputHTMLAttributes<HTMLInputElement>>(
  function Input({ className = "", ...rest }, ref) {
    return <input ref={ref} className={`${BASE} ${className}`} {...rest} />;
  },
);

export const Select = forwardRef<HTMLSelectElement, SelectHTMLAttributes<HTMLSelectElement>>(
  function Select({ className = "", children, ...rest }, ref) {
    return (
      <div className="relative">
        <select
          ref={ref}
          className={`${BASE} appearance-none pr-9 cursor-pointer ${className}`}
          {...rest}
        >
          {children}
        </select>
        <ChevronDown
          aria-hidden="true"
          className="pointer-events-none absolute right-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[color:var(--mut)]"
        />
      </div>
    );
  },
);

export function Field({
  label,
  hint,
  required,
  error,
  children,
}: {
  label: string;
  hint?: string;
  required?: boolean;
  error?: string;
  children: React.ReactNode;
}) {
  const errorId = error ? `err-${label.replace(/\s+/g, "-")}` : undefined;
  return (
    <label className="block">
      <span className="mb-1.5 block text-xs font-medium text-[color:var(--ink-2)]">
        {label}
        {required && (
          <span className="ml-0.5 text-[color:var(--rep)]" aria-hidden="true">
            *
          </span>
        )}
      </span>
      <div className={error ? "rounded-[var(--r)] ring-2 ring-[color:var(--rep)]/30" : ""}>
        {children}
      </div>
      {error ? (
        <span id={errorId} className="mt-1 block text-xs text-[color:var(--rep)]">
          {error}
        </span>
      ) : hint ? (
        <span className="mt-1 block text-xs text-[color:var(--mut)]">{hint}</span>
      ) : null}
    </label>
  );
}