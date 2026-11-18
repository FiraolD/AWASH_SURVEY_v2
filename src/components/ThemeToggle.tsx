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

  return (
    <div
      role="group"
      aria-label={isAm ? "ገጽታ" : "Theme"}
      className="inline-flex h-9 items-center rounded-[var(--r)] border border-[color:var(--line)] bg-[color:var(--surface-subtle)] p-0.5 text-xs"
    >
      <button
        type="button"
        onClick={() => setTheme("light")}
        aria-pressed={current === "light"}
        title={isAm ? "ብሩህ ገጽታ" : "Light mode"}
        className={
          "inline-flex h-7 items-center gap-1 rounded-[6px] px-2 text-xs font-medium whitespace-nowrap transition-all " +
          (current === "light"
            ? "bg-[color:var(--card)] text-[color:var(--ink)] shadow-[var(--shadow-xs)]"
            : "text-[color:var(--mut)] hover:text-[color:var(--ink)]")
        }
      >
        <Sun className="h-3.5 w-3.5" />
        <span className="hidden sm:inline">{isAm ? "ብሩህ" : "Light"}</span>
      </button>
      <button
        type="button"
        onClick={() => setTheme("dark")}
        aria-pressed={current === "dark"}
        title={isAm ? "ጨለማ ገጽታ" : "Dark mode"}
        className={
          "inline-flex h-7 items-center gap-1 rounded-[6px] px-2 text-xs font-medium whitespace-nowrap transition-all " +
          (current === "dark"
            ? "bg-[color:var(--card)] text-[color:var(--ink)] shadow-[var(--shadow-xs)]"
            : "text-[color:var(--mut)] hover:text-[color:var(--ink)]")
        }
      >
        <Moon className="h-3.5 w-3.5" />
        <span className="hidden sm:inline">{isAm ? "ጨለማ" : "Dark"}</span>
      </button>
    </div>
  );
}
