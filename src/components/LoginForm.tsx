"use client";

import { useActionState, useState } from "react";
import { AlertCircle, ArrowRight, Eye, EyeOff, Loader2, Lock, User } from "lucide-react";
import { ThemeToggle } from "@/components/ThemeToggle";
import type { Messages } from "@/lib/i18n";
import type { LoginFormState } from "@/server/actions/auth";

export type { LoginFormState };

export function LoginForm({
  action,
  locale,
  messages,
  returnTo,
  error = false,
  locked = 0,
  expired = false,
}: {
  action: (prevState: LoginFormState, formData: FormData) => Promise<LoginFormState>;
  locale: string;
  messages: Messages;
  returnTo?: string;
  error?: boolean;
  locked?: number;
  expired?: boolean;
}) {
  const [showPassword, setShowPassword] = useState(false);
  const [state, formAction, isPending] = useActionState(action, {
    invalid: error,
    lockedMinutes: locked,
  });

  const activeLocked = state.lockedMinutes ?? 0;
  const activeError = Boolean(state.invalid) && activeLocked === 0;

  return (
    <div className="w-full max-w-md anim-slide">
      <div className="mb-8 flex items-center justify-center gap-4 lg:hidden">
        <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-xl border border-[color:var(--line)] bg-white p-1.5 shadow-[var(--shadow-sm)] dark:bg-white/95">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/logo.jpg" alt="Awash" className="h-full w-full rounded-md object-contain" />
        </div>
        <div className="leading-tight">
          <div className="text-base font-bold text-[color:var(--ink)]">{messages.app.title}</div>
          <div className="mt-0.5 text-xs text-[color:var(--mut)]">{messages.app.subtitle}</div>
        </div>
      </div>

      <div className="rounded-[var(--r-lg)] border border-[color:var(--line)] bg-[color:var(--card)] p-8 shadow-[var(--shadow)] dark:shadow-[var(--shadow-lg)] sm:p-10">
        <div className="mb-8">
          <h1 className="text-balance text-2xl font-bold tracking-tight text-[color:var(--ink)]">
            {messages.login.title}
          </h1>
          <p className="mt-1.5 text-sm leading-relaxed text-[color:var(--mut)]">
            {locale === "am"
              ? "ወደ መለያዎ ለመግባት ዝርዝሮችዎን ያስገቡ።"
              : "Enter your credentials to access the surveyor workspace."}
          </p>
        </div>

        {activeLocked > 0 && (
          <div className="mb-5 flex items-start gap-2.5 rounded-[var(--r)] border border-[color:var(--rep-line)] bg-[color:var(--rep-2)] px-3.5 py-3 text-sm text-[color:var(--rep)] anim-fade">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>
              {locale === "am"
                ? `ብዙ ያልተሳኩ ሙከራዎች። ከ${activeLocked} ደቂቃ በኋላ እንደገና ይሞክሩ።`
                : `Too many failed attempts. Please try again in ${activeLocked} minute${activeLocked === 1 ? "" : "s"}.`}
            </span>
          </div>
        )}

        {expired && !activeError && activeLocked === 0 && (
          <div className="mb-5 flex items-start gap-2.5 rounded-[var(--r)] border border-[color:var(--warn-line)] bg-[color:var(--warn-2)] px-3.5 py-3 text-sm text-[color:var(--warn)] anim-fade">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>
              {locale === "am"
                ? "ክፍለ ጊዜዎ አብቅቷል። እባክዎ እንደገና ይግቡ።"
                : "Your session expired. Please sign in again."}
            </span>
          </div>
        )}

        {activeError && (
          <div className="mb-5 flex items-start gap-2.5 rounded-[var(--r)] border border-[color:var(--rep-line)] bg-[color:var(--rep-2)] px-3.5 py-3 text-sm text-[color:var(--rep)] anim-fade">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{messages.login.error}</span>
          </div>
        )}

        <form action={formAction} className="space-y-5">
          <input type="hidden" name="locale" value={locale} />
          <input type="hidden" name="returnTo" value={returnTo ?? `/${locale}/reports`} />
          <div>
            <label
              htmlFor="username"
              className="mb-1.5 block text-xs font-medium text-[color:var(--ink-2)]"
            >
              {locale === "am" ? "የተጠቃሚ ስም" : "Username"}
            </label>
            <div className="relative">
              <span className="pointer-events-none absolute inset-y-0 left-0 flex items-center pl-3 text-[color:var(--mut)]">
                <User className="h-4 w-4" />
              </span>
              <input
                id="username"
                name="username"
                type="text"
                required
                maxLength={255}
                autoComplete="username"
                autoFocus
                defaultValue={state.username ?? ""}
                placeholder={locale === "am" ? "ለምሳሌ admin" : "e.g. admin"}
                className="h-10 w-full rounded-[var(--r)] border border-[color:var(--line-2)] bg-[color:var(--card)] pl-10 pr-3 text-sm text-[color:var(--ink)] placeholder:text-[color:var(--mut)] focus:border-[color:var(--acc-ink)] focus:outline-none focus:ring-2 focus:ring-[color:var(--acc-ring)] dark:bg-[#0b1120] transition-shadow"
              />
            </div>
          </div>

          <div>
            <label
              htmlFor="password"
              className="mb-1.5 block text-xs font-medium text-[color:var(--ink-2)]"
            >
              {messages.login.password}
            </label>
            <div className="relative">
              <span className="pointer-events-none absolute inset-y-0 left-0 flex items-center pl-3 text-[color:var(--mut)]">
                <Lock className="h-4 w-4" />
              </span>
              <input
                id="password"
                name="password"
                type={showPassword ? "text" : "password"}
                required
                maxLength={128}
                autoComplete="current-password"
                placeholder="••••••••"
                className="h-10 w-full rounded-[var(--r)] border border-[color:var(--line-2)] bg-[color:var(--card)] pl-10 pr-11 text-sm text-[color:var(--ink)] placeholder:text-[color:var(--mut)] focus:border-[color:var(--acc-ink)] focus:outline-none focus:ring-2 focus:ring-[color:var(--acc-ring)] dark:bg-[#0b1120] transition-shadow"
              />
              <button
                type="button"
                onClick={() => setShowPassword((s) => !s)}
                aria-label={
                  showPassword
                    ? locale === "am"
                      ? "የይለፍ ቃል ደብቅ"
                      : "Hide password"
                    : locale === "am"
                      ? "የይለፍ ቃል አሳይ"
                      : "Show password"
                }
                className="absolute inset-y-0 right-0 flex w-10 items-center justify-center text-[color:var(--mut)] hover:text-[color:var(--ink)] transition-colors"
              >
                {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
          </div>

          <div className="pt-1">
            <button
              type="submit"
              disabled={isPending}
              className="group inline-flex h-11 w-full items-center justify-center gap-2 rounded-[var(--r)] bg-[color:var(--acc)] px-5 text-sm font-semibold text-white shadow-[var(--shadow-xs)] transition-all hover:bg-[color:var(--acc-h)] disabled:cursor-not-allowed disabled:opacity-70 whitespace-nowrap"
            >
              {isPending ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  <span>{locale === "am" ? "በመግባት ላይ…" : "Signing in…"}</span>
                </>
              ) : (
                <>
                  <span>{messages.login.submit}</span>
                  <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
                </>
              )}
            </button>
          </div>
        </form>

        <div className="mt-7 flex flex-wrap items-center justify-between gap-3 border-t border-[color:var(--line)] pt-5 text-xs">
          <ThemeToggle locale={locale} />
          <div className="inline-flex items-center rounded-[var(--r)] border border-[color:var(--line)] bg-[color:var(--surface-subtle)] p-0.5">
            <a
              href="/en/login"
              className={
                "rounded-[6px] px-3 py-1 font-medium whitespace-nowrap transition-colors " +
                (locale === "en"
                  ? "bg-[color:var(--card)] text-[color:var(--ink)] shadow-[var(--shadow-xs)]"
                  : "text-[color:var(--mut)] hover:text-[color:var(--ink)]")
              }
            >
              English
            </a>
            <a
              href="/am/login"
              className={
                "rounded-[6px] px-3 py-1 font-medium whitespace-nowrap transition-colors " +
                (locale === "am"
                  ? "bg-[color:var(--card)] text-[color:var(--ink)] shadow-[var(--shadow-xs)]"
                  : "text-[color:var(--mut)] hover:text-[color:var(--ink)]")
              }
            >
              አማርኛ
            </a>
          </div>
        </div>
      </div>

      
    </div>
  );
}