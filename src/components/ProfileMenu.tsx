"use client";

import { useEffect, useId, useRef, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { useTheme } from "next-themes";
import {
  Check,
  ChevronDown,
  Globe2,
  LogOut,
  Moon,
  Sun,
} from "lucide-react";
import { doSignOut } from "@/server/actions/auth";
import type { Locale } from "@/lib/i18n";
import { LOCALES } from "@/lib/zod";

export function ProfileMenu({
  locale,
  userName,
  initials,
  roleLabel,
  signOutLabel,
}: {
  locale: Locale;
  userName: string;
  initials: string;
  roleLabel: string;
  signOutLabel: string;
}) {
  const [open, setOpen] = useState(false);
  const [mounted, setMounted] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const menuId = useId();
  const router = useRouter();
  const pathname = usePathname() ?? "";
  const { resolvedTheme, setTheme } = useTheme();

  const tr = (am: string, en: string) => (locale === "am" ? am : en);
  const currentTheme = mounted ? resolvedTheme : "light";
  const isDark = currentTheme === "dark";

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    setOpen(false);
  }, [pathname]);

  useEffect(() => {
    if (!open) return;

    const onPointerDown = (e: MouseEvent | TouchEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(e.target as Node)
      ) {
        setOpen(false);
      }
    };

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setOpen(false);
        triggerRef.current?.focus();
      }
    };

    document.addEventListener("mousedown", onPointerDown);
    document.addEventListener("touchstart", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      document.removeEventListener("touchstart", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  const handleLanguageChange = (nextLocale: Locale) => {
    if (nextLocale === locale) {
      setOpen(false);
      return;
    }
    document.cookie = `locale=${nextLocale}; path=/; max-age=31536000`;
    const parts = pathname.split("/").filter(Boolean);
    if (parts.length > 0) {
      parts[0] = nextLocale;
    } else {
      parts.push(nextLocale);
    }
    setOpen(false);
    router.push("/" + parts.join("/"));
  };

  const languages = LOCALES.filter((l) => l !== "om");

  return (
    <div ref={containerRef} className="relative">
      <button
        ref={triggerRef}
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={menuId}
        aria-label={`${userName}, ${roleLabel}`}
        className={
          "inline-flex h-10 items-center gap-2 rounded-full border py-1 pl-1 pr-2.5 text-left shadow-[var(--shadow-xs)] transition-colors sm:pr-3 " +
          (open
            ? "border-[color:var(--acc-line)] bg-[color:var(--acc-2)]"
            : "border-[color:var(--line)] bg-[color:var(--surface-subtle)] hover:border-[color:var(--acc-line)] hover:bg-[color:var(--card)]")
        }
      >
        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[color:var(--acc-2)] text-xs font-bold text-[color:var(--acc-ink)] ring-2 ring-[color:var(--card)]">
          {initials}
        </span>
        <span className="hidden min-w-0 leading-tight sm:block">
          <span className="block max-w-[160px] truncate text-xs font-semibold text-[color:var(--ink)]">
            {userName}
          </span>
          <span className="block max-w-[160px] truncate text-[11px] text-[color:var(--mut)]">
            {roleLabel}
          </span>
        </span>
        <ChevronDown
          aria-hidden="true"
          className={
            "h-4 w-4 shrink-0 text-[color:var(--mut)] transition-transform duration-150 " +
            (open ? "rotate-180 text-[color:var(--acc-ink)]" : "")
          }
        />
      </button>

      {open && (
        <div
          id={menuId}
          role="menu"
          aria-label={tr("የተጠቃሚ ምናሌ", "Account menu")}
          className="anim-pop absolute right-0 top-full z-30 mt-2 w-64 origin-top-right overflow-hidden rounded-[var(--r-lg)] border border-[color:var(--line)] bg-[color:var(--card)] shadow-[var(--shadow-lg)]"
        >
          {/* User identity summary */}
          <div className="flex items-center gap-2.5 border-b border-[color:var(--line)] bg-[color:var(--surface-subtle)]/60 px-3.5 py-3">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[color:var(--acc-2)] text-xs font-bold text-[color:var(--acc-ink)] ring-2 ring-[color:var(--card)]">
              {initials}
            </span>
            <div className="min-w-0 leading-tight">
              <div className="truncate text-sm font-semibold text-[color:var(--ink)]">
                {userName}
              </div>
              <div className="truncate text-xs text-[color:var(--mut)]">
                {roleLabel}
              </div>
            </div>
          </div>

          <div className="space-y-3 p-3">
            {/* Theme selector */}
            <div role="group" aria-label={tr("ገጽታ", "Theme")}>
              <div className="mb-1.5 flex items-center gap-1.5 px-0.5 text-[11px] font-semibold uppercase tracking-wide text-[color:var(--mut)]">
                {isDark ? (
                  <Moon aria-hidden="true" className="h-3.5 w-3.5" />
                ) : (
                  <Sun aria-hidden="true" className="h-3.5 w-3.5" />
                )}
                <span>{tr("ገጽታ", "Theme")}</span>
              </div>
              <div className="grid grid-cols-2 gap-1 rounded-[var(--r)] border border-[color:var(--line)] bg-[color:var(--surface-subtle)] p-1">
                <button
                  type="button"
                  role="menuitemradio"
                  aria-checked={!isDark}
                  onClick={() => setTheme("light")}
                  className={
                    "flex h-8 items-center justify-center gap-1.5 rounded-[var(--r-sm)] text-xs font-semibold transition-colors " +
                    (!isDark
                      ? "bg-[color:var(--card)] text-[color:var(--acc-ink)] shadow-[var(--shadow-xs)]"
                      : "text-[color:var(--mut)] hover:text-[color:var(--ink)]")
                  }
                >
                  <Sun aria-hidden="true" className="h-3.5 w-3.5" />
                  <span>{tr("ብሩህ", "Light")}</span>
                </button>
                <button
                  type="button"
                  role="menuitemradio"
                  aria-checked={isDark}
                  onClick={() => setTheme("dark")}
                  className={
                    "flex h-8 items-center justify-center gap-1.5 rounded-[var(--r-sm)] text-xs font-semibold transition-colors " +
                    (isDark
                      ? "bg-[color:var(--card)] text-[color:var(--acc-ink)] shadow-[var(--shadow-xs)]"
                      : "text-[color:var(--mut)] hover:text-[color:var(--ink)]")
                  }
                >
                  <Moon aria-hidden="true" className="h-3.5 w-3.5" />
                  <span>{tr("ጨለማ", "Dark")}</span>
                </button>
              </div>
            </div>

            {/* Language selector */}
            <div role="group" aria-label={tr("ቋንቋ", "Language")}>
              <div className="mb-1.5 flex items-center gap-1.5 px-0.5 text-[11px] font-semibold uppercase tracking-wide text-[color:var(--mut)]">
                <Globe2 aria-hidden="true" className="h-3.5 w-3.5" />
                <span>{tr("ቋንቋ", "Language")}</span>
              </div>
              <div className="space-y-1">
                {languages.map((l) => {
                  const active = locale === l;
                  const label = l === "en" ? "English" : "አማርኛ";
                  return (
                    <button
                      key={l}
                      type="button"
                      role="menuitemradio"
                      aria-checked={active}
                      onClick={() => handleLanguageChange(l)}
                      className={
                        "flex h-9 w-full items-center justify-between rounded-[var(--r)] px-2.5 text-sm transition-colors " +
                        (active
                          ? "bg-[color:var(--acc-2)] font-semibold text-[color:var(--acc-ink)]"
                          : "font-medium text-[color:var(--ink-2)] hover:bg-[color:var(--surface-subtle)] hover:text-[color:var(--ink)]")
                      }
                    >
                      <span>{label}</span>
                      {active && (
                        <Check aria-hidden="true" className="h-4 w-4 shrink-0" />
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Sign out */}
          <div className="border-t border-[color:var(--line)] p-1.5">
            <form action={() => doSignOut(locale)}>
              <button
                type="submit"
                role="menuitem"
                className="flex h-9 w-full items-center gap-2 rounded-[var(--r)] px-2.5 text-sm font-medium text-[color:var(--ink-2)] transition-colors hover:bg-[color:var(--rep-2)] hover:text-[color:var(--rep)]"
              >
                <LogOut aria-hidden="true" className="h-4 w-4 shrink-0" />
                <span>{signOutLabel}</span>
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
