"use client";

import { useState } from "react";
import { useFormStatus } from "react-dom";
import { AlertCircle, ArrowRight, Eye, EyeOff, Loader2, Lock, User } from "lucide-react";
import type { Messages } from "@/lib/i18n";

export function LoginForm({
  action,
  locale,
  messages,
  error,
}: {
  action: (formData: FormData) => void | Promise<void>;
  locale: string;
  messages: Messages;
  error: boolean;
}) {
  const [showPassword, setShowPassword] = useState(false);

  return (
    <div className="w-full max-w-md anim-slide">
      <div className="mb-8 flex items-center justify-center gap-3 lg:hidden">
        <div className="flex h-11 w-11 items-center justify-center rounded-lg border border-[color:var(--line)] bg-white p-1 shadow-[var(--shadow-xs)]">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src="/logo.jpg"
            alt="Awash Insurance"
            className="h-full w-full rounded object-contain"
          />
        </div>
        <div className="leading-tight">
          <div className="text-sm font-semibold text-[color:var(--ink)]">
            {messages.app.title}
          </div>
          <div className="text-xs text-[color:var(--mut)]">
            {messages.app.subtitle}
          </div>
        </div>
      </div>

      <div className="rounded-[var(--r-lg)] border border-[color:var(--line)] bg-white p-8 shadow-[var(--shadow-sm)] sm:p-10">
        <div className="mb-7">
          <h1 className="text-balance text-2xl font-semibold tracking-tight text-[color:var(--ink)]">
            {messages.login.title}
          </h1>
          <p className="mt-1.5 text-sm text-[color:var(--mut)]">
            {locale === "am"
              ? "ወደ መለያዎ ለመግባት ዝርዝሮችዎን ያስገቡ።"
              : "Enter your credentials to access the surveyor workspace."}
          </p>
        </div>

        {error && (
          <div
            role="alert"
            className="mb-5 flex items-start gap-2.5 rounded-[var(--r)] border border-[#fecaca] bg-[color:var(--rep-2)] px-3.5 py-3 text-sm text-[color:var(--rep)] anim-fade"
          >
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{messages.login.error}</span>
          </div>
        )}

        <form action={action} className="space-y-4">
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
                autoComplete="username"
                autoFocus
<<<<<<< HEAD
                placeholder={locale === "am" ? "ለምሳሌ firaol.d" : "e.g. firaol.d"}
                className="w-full rounded-[var(--r)] border border-[color:var(--line-2)] bg-white py-2.5 pl-10 pr-3 text-sm placeholder:text-[color:var(--mut)] focus:border-[color:var(--acc)] focus:outline-none focus:ring-2 focus:ring-[color:var(--acc-ring)] transition-shadow"
=======
                placeholder="e.g. admin"
                className="h-10 w-full rounded-[var(--r)] border border-[color:var(--line-2)] bg-white pl-10 pr-3 text-sm text-[color:var(--ink)] placeholder:text-[color:var(--mut)] focus:border-[color:var(--acc)] focus:outline-none focus:ring-2 focus:ring-[color:var(--acc-ring)] transition-shadow"
>>>>>>> fc59006e169cab5f3045cc0925af9670426a96d2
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
                autoComplete="current-password"
                placeholder="••••••••"
                className="h-10 w-full rounded-[var(--r)] border border-[color:var(--line-2)] bg-white pl-10 pr-11 text-sm text-[color:var(--ink)] placeholder:text-[color:var(--mut)] focus:border-[color:var(--acc)] focus:outline-none focus:ring-2 focus:ring-[color:var(--acc-ring)] transition-shadow"
              />
              <button
                type="button"
                onClick={() => setShowPassword((s) => !s)}
<<<<<<< HEAD
                aria-label={showPassword ? (locale === "am" ? "የይለፍ ቃል ደብቅ" : "Hide password") : (locale === "am" ? "የይለፍ ቃል አሳይ" : "Show password")}
                className="absolute inset-y-0 right-0 flex items-center pr-3 text-[color:var(--mut)] hover:text-ink transition-colors"
=======
                aria-label={showPassword ? "Hide password" : "Show password"}
                className="absolute inset-y-0 right-0 flex w-10 items-center justify-center text-[color:var(--mut)] hover:text-[color:var(--ink)] transition-colors"
>>>>>>> fc59006e169cab5f3045cc0925af9670426a96d2
              >
                {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
          </div>

<<<<<<< HEAD
          <SubmitButton label={messages.login.submit} pendingLabel={locale === "am" ? "በመግባት ላይ…" : "Signing in…"} />
=======
          <div className="pt-1">
            <SubmitButton
              label={messages.login.submit}
              loadingLabel={locale === "am" ? "በመግባት ላይ…" : "Signing in…"}
            />
          </div>
>>>>>>> fc59006e169cab5f3045cc0925af9670426a96d2
        </form>

        <div className="mt-6 flex items-center justify-between border-t border-[color:var(--line)] pt-5 text-xs">
          <span className="text-[color:var(--mut)]">
            {locale === "am" ? "ቋንቋ" : "Language"}
          </span>
          <div className="inline-flex rounded-[var(--r)] border border-[color:var(--line)] bg-[color:var(--surface-subtle)] p-0.5">
            <a
              href="/en/login"
              className={
                "rounded-[6px] px-3 py-1 text-xs font-medium transition-all " +
                (locale === "en"
                  ? "bg-white text-[color:var(--ink)] shadow-[var(--shadow-xs)]"
                  : "text-[color:var(--mut)] hover:text-[color:var(--ink)]")
              }
            >
              English
            </a>
            <a
              href="/am/login"
              className={
                "rounded-[6px] px-3 py-1 text-xs font-medium transition-all " +
                (locale === "am"
                  ? "bg-white text-[color:var(--ink)] shadow-[var(--shadow-xs)]"
                  : "text-[color:var(--mut)] hover:text-[color:var(--ink)]")
              }
            >
              አማርኛ
            </a>
          </div>
        </div>
      </div>

      <p className="mt-6 text-center text-xs text-[color:var(--mut)]">
        {locale === "am"
          ? "ችግር ካለ የቢሮ አስተዳዳሪዎን ያነጋግሩ።"
          : "Need access? Contact your branch administrator."}
      </p>
    </div>
  );
}

<<<<<<< HEAD
function SubmitButton({ label, pendingLabel }: { label: string; pendingLabel: string }) {
=======
function SubmitButton({
  label,
  loadingLabel,
}: {
  label: string;
  loadingLabel: string;
}) {
>>>>>>> fc59006e169cab5f3045cc0925af9670426a96d2
  const { pending } = useFormStatus();
  return (
    <button
      type="submit"
      disabled={pending}
      className="group inline-flex h-10 w-full items-center justify-center gap-2 rounded-[var(--r)] bg-[color:var(--acc)] px-5 text-sm font-semibold text-white shadow-[var(--shadow-xs)] transition-all hover:bg-[color:var(--acc-h)] disabled:cursor-not-allowed disabled:opacity-65"
    >
      {pending ? (
        <>
<<<<<<< HEAD
          <svg className="h-4 w-4 animate-spin" viewBox="0 0 24 24" fill="none">
            <circle cx="12" cy="12" r="10" stroke="currentColor" strokeOpacity=".25" strokeWidth="3" />
            <path d="M22 12a10 10 0 0 0-10-10" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
          </svg>
          <span>{pendingLabel}</span>
=======
          <Loader2 className="h-4 w-4 animate-spin" />
          <span>{loadingLabel}</span>
>>>>>>> fc59006e169cab5f3045cc0925af9670426a96d2
        </>
      ) : (
        <>
          <span>{label}</span>
          <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
        </>
      )}
    </button>
  );
}