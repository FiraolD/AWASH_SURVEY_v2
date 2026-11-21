"use client";

import { useEffect, useState } from "react";
import { useTheme } from "next-themes";
import { Moon, Sun } from "lucide-react";

export function ThemeToggle({ locale = "en" }: { locale?: string }) {
  const { resolvedTheme, setTheme } = useTheme();
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  const isAm = locale === "am";
  const current = mounted ? resolvedTheme : "light";
  const isDark = current === "dark";
  const nextTheme = isDark ? "light" : "dark";
  const label = isAm
    ? isDark
      ? "ብሩህ ገጽታ ቀይር"
      : "ጨለማ ገጽታ ቀይር"
    : isDark
      ? "Switch to light mode"
      : "Switch to dark mode";

  return (
    <button
      type="button"
      onClick={() => setTheme(nextTheme)}
      aria-label={label}
      aria-pressed={isDark}
      title={label}
      className={
        "inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-[color:var(--line)] bg-[color:var(--card)] text-[color:var(--ink-2)] shadow-[var(--shadow-xs)] hover:border-[color:var(--acc-line)] hover:bg-[color:var(--acc-2)] hover:text-[color:var(--acc-ink)] " +
        (isDark
          ? "border-[color:var(--acc-line)] bg-[color:var(--acc-2)] text-[color:var(--acc-ink)]"
          : "")
      }
    >
      {isDark ? (
        <Sun aria-hidden="true" className="h-[18px] w-[18px]" />
      ) : (
        <Moon aria-hidden="true" className="h-[18px] w-[18px]" />
      )}
    </button>
  );
}
