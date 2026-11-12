"use client";

import { useEffect, useState, type ReactNode } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { AnimatePresence, motion } from "motion/react";
import {
  Building2,
  ChevronRight,
  ClipboardList,
  Database,
  FilePlus2,
  FileText,
  HelpCircle,
  KeyRound,
  Menu,
  PackagePlus,
  Users,
  Wrench,
  X,
} from "lucide-react";
import { LangSwitch } from "@/components/LangSwitch";
import { SignOutButton } from "@/components/SignOutButton";
import type { Locale } from "@/lib/zod";

type NavItem = {
  href: string;
  label: string;
  icon: ReactNode;
  matchExact?: boolean;
};

export type AppShellProps = {
  locale: Locale;
  canSeeParts: boolean;
  canSeeUsers: boolean;
  canSeeAudit: boolean;
  canSeeBranches: boolean;
  canSeeCustomParts: boolean;
  canSeeSql: boolean;
  user: {
    name: string;
    role: string;
    initials: string;
  };
  labels: {
    brand: string;
    workspace: string;
    administration: string;
    reports: string;
    newReport: string;
    help: string;
    parts: string;
    customParts: string;
    branches: string;
    users: string;
    audit: string;
    sql: string;
    logout: string;
  };
  children: ReactNode;
};

export function AppShell({
  locale,
  canSeeParts,
  canSeeUsers,
  canSeeAudit,
  canSeeBranches,
  canSeeCustomParts,
  canSeeSql,
  user,
  labels,
  children,
}: AppShellProps) {
  const pathname = usePathname() ?? "";
  const [mobileOpen, setMobileOpen] = useState(false);

  // Close mobile drawer on route change
  useEffect(() => {
    setMobileOpen(false);
  }, [pathname]);

  // Close mobile drawer on Escape
  useEffect(() => {
    if (!mobileOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setMobileOpen(false);
    };
    document.addEventListener("keydown", onKey);
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = prevOverflow;
    };
  }, [mobileOpen]);

  const workspaceItems: NavItem[] = [
    {
      href: `/${locale}/reports`,
      label: labels.reports,
      icon: <FileText className="h-4 w-4 shrink-0" />,
    },
    {
      href: `/${locale}/reports/new`,
      label: labels.newReport,
      icon: <FilePlus2 className="h-4 w-4 shrink-0" />,
      matchExact: true,
    },
    {
      href: `/${locale}/help`,
      label: labels.help,
      icon: <HelpCircle className="h-4 w-4 shrink-0" />,
    },
  ];

  const adminItems: NavItem[] = [];
  if (canSeeParts) {
    adminItems.push({
      href: `/${locale}/admin/parts`,
      label: labels.parts,
      icon: <Wrench className="h-4 w-4 shrink-0" />,
    });
  }
  if (canSeeCustomParts) {
    adminItems.push({
      href: `/${locale}/admin/custom-parts`,
      label: labels.customParts,
      icon: <PackagePlus className="h-4 w-4 shrink-0" />,
    });
  }
  if (canSeeBranches) {
    adminItems.push({
      href: `/${locale}/admin/branches`,
      label: labels.branches,
      icon: <Building2 className="h-4 w-4 shrink-0" />,
    });
  }
  if (canSeeUsers) {
    adminItems.push({
      href: `/${locale}/admin/users`,
      label: labels.users,
      icon: <Users className="h-4 w-4 shrink-0" />,
    });
  }
  if (canSeeAudit) {
    adminItems.push({
      href: `/${locale}/admin/audit`,
      label: labels.audit,
      icon: <ClipboardList className="h-4 w-4 shrink-0" />,
    });
  }
  if (canSeeSql) {
    adminItems.push({
      href: `/${locale}/admin/sql`,
      label: labels.sql,
      icon: <Database className="h-4 w-4 shrink-0" />,
    });
  }

  const isActive = (item: NavItem) => {
    if (item.matchExact) return pathname === item.href;
    if (item.href.endsWith("/reports")) {
      return (
        pathname === item.href ||
        (pathname.startsWith(item.href + "/") && pathname !== `/${locale}/reports/new`)
      );
    }
    return pathname === item.href || pathname.startsWith(item.href + "/");
  };

  // Compute clean contextual breadcrumb trail
  const segments = pathname.split("/").filter(Boolean).slice(1); // skip locale
  const crumbs: { label: string; href?: string }[] = [{ label: labels.brand, href: `/${locale}/reports` }];
  if (segments[0] === "reports") {
    crumbs.push({ label: labels.reports, href: segments.length > 1 ? `/${locale}/reports` : undefined });
    if (segments[1] === "new") {
      crumbs.push({ label: labels.newReport });
    } else if (segments[1]) {
      crumbs.push({
        label: locale === "am" ? "የሪፖርት ዝርዝር" : "Report Detail",
        href: segments[2] === "preview" ? `/${locale}/reports/${segments[1]}` : undefined,
      });
      if (segments[2] === "preview") {
        crumbs.push({ label: locale === "am" ? "ቅድመ እይታ" : "Print Preview" });
      }
    }
  } else if (segments[0] === "admin") {
    crumbs.push({ label: labels.administration });
    if (segments[1] === "parts") crumbs.push({ label: labels.parts });
    else if (segments[1] === "custom-parts" || segments[2] === "custom-parts")
      crumbs.push({ label: labels.customParts });
    else if (segments[1] === "branches") crumbs.push({ label: labels.branches });
    else if (segments[1] === "users") crumbs.push({ label: labels.users });
    else if (segments[1] === "audit") crumbs.push({ label: labels.audit });
    else if (segments[1] === "sql") crumbs.push({ label: labels.sql });
  } else if (segments[0] === "help") {
    crumbs.push({ label: labels.help });
  } else if (segments[0] === "change-password") {
    crumbs.push({ label: locale === "am" ? "የይለፍ ቃል ቀይር" : "Security" });
  }

  const sidebarContent = (
    <div className="flex h-full flex-col bg-white">
      {/* Sidebar brand header */}
      <div className="flex h-14 items-center justify-between border-b border-[color:var(--line)] px-4">
        <Link
          href={`/${locale}/reports`}
          className="flex items-center gap-2.5 text-[color:var(--ink)] hover:opacity-90"
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src="/logo.jpg"
            alt="Awash Insurance"
            className="h-8 w-8 rounded-md border border-[color:var(--line)] object-contain bg-white"
          />
          <span className="text-[15px] font-semibold tracking-tight whitespace-nowrap">
            {labels.brand}
          </span>
        </Link>
        <button
          type="button"
          onClick={() => setMobileOpen(false)}
          aria-label="Close navigation"
          className="inline-flex h-8 w-8 items-center justify-center rounded-md text-[color:var(--mut)] hover:bg-[color:var(--surface-subtle)] hover:text-[color:var(--ink)] lg:hidden"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {/* Navigation lists */}
      <nav aria-label="Primary" className="flex-1 overflow-y-auto px-3 py-4 space-y-6">
        <div>
          <div className="mb-1.5 px-3 text-[11px] font-semibold tracking-wide text-[color:var(--mut)]">
            {labels.workspace}
          </div>
          <ul className="space-y-1">
            {workspaceItems.map((it) => {
              const active = isActive(it);
              return (
                <li key={it.href}>
                  <Link
                    href={it.href}
                    className={
                      "flex items-center gap-2.5 rounded-[var(--r)] px-3 py-2 text-sm font-medium whitespace-nowrap transition-colors " +
                      (active
                        ? "bg-[color:var(--acc-2)] text-[color:var(--acc)] font-semibold"
                        : "text-[color:var(--ink-2)] hover:bg-[color:var(--surface-subtle)] hover:text-[color:var(--ink)]")
                    }
                  >
                    <span className={active ? "text-[color:var(--acc)]" : "text-[color:var(--mut)]"}>
                      {it.icon}
                    </span>
                    <span className="truncate">{it.label}</span>
                  </Link>
                </li>
              );
            })}
          </ul>
        </div>

        {adminItems.length > 0 && (
          <div>
            <div className="mb-1.5 px-3 text-[11px] font-semibold tracking-wide text-[color:var(--mut)]">
              {labels.administration}
            </div>
            <ul className="space-y-1">
              {adminItems.map((it) => {
                const active = isActive(it);
                return (
                  <li key={it.href}>
                    <Link
                      href={it.href}
                      className={
                        "flex items-center gap-2.5 rounded-[var(--r)] px-3 py-2 text-sm font-medium whitespace-nowrap transition-colors " +
                        (active
                          ? "bg-[color:var(--acc-2)] text-[color:var(--acc)] font-semibold"
                          : "text-[color:var(--ink-2)] hover:bg-[color:var(--surface-subtle)] hover:text-[color:var(--ink)]")
                      }
                    >
                      <span className={active ? "text-[color:var(--acc)]" : "text-[color:var(--mut)]"}>
                        {it.icon}
                      </span>
                      <span className="truncate">{it.label}</span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          </div>
        )}
      </nav>

      {/* Account footer */}
      <div className="border-t border-[color:var(--line)] p-3 space-y-2.5">
        <div className="flex items-center gap-2.5 px-1">
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md border border-[#bfdbfe] bg-[color:var(--acc-2)] text-xs font-semibold text-[color:var(--acc)]">
            {user.initials}
          </span>
          <div className="min-w-0 flex-1">
            <div className="truncate text-sm font-medium text-[color:var(--ink)]">
              {user.name}
            </div>
            <div className="truncate text-xs text-[color:var(--mut)] capitalize">
              {user.role}
            </div>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <Link
            href={`/${locale}/change-password`}
            title={locale === "am" ? "የይለፍ ቃል ቀይር" : "Change password"}
            className="inline-flex h-8 items-center justify-center gap-1.5 rounded-md border border-[color:var(--line)] bg-white px-2.5 text-xs font-medium text-[color:var(--ink-2)] hover:bg-[color:var(--bg)] hover:text-[color:var(--ink)] whitespace-nowrap"
          >
            <KeyRound className="h-3.5 w-3.5 text-[color:var(--mut)]" />
            <span>{locale === "am" ? "ፓስወርድ" : "Password"}</span>
          </Link>
          <div className="ml-auto">
            <SignOutButton label={labels.logout} locale={locale} />
          </div>
        </div>
      </div>
    </div>
  );

  return (
    <div className="flex min-h-screen bg-[color:var(--bg)]">
      {/* Desktop persistent sidebar */}
      <aside className="no-print hidden w-60 shrink-0 border-r border-[color:var(--line)] bg-white lg:sticky lg:top-0 lg:block lg:h-screen">
        {sidebarContent}
      </aside>

      {/* Mobile slide-over drawer */}
      <AnimatePresence>
        {mobileOpen && (
          <div className="no-print fixed inset-0 z-50 flex lg:hidden">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.16 }}
              onClick={() => setMobileOpen(false)}
              className="fixed inset-0 bg-slate-900/40 backdrop-blur-[1px]"
            />
            <motion.aside
              initial={{ x: -256 }}
              animate={{ x: 0 }}
              exit={{ x: -256 }}
              transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
              className="relative z-10 h-full w-64 border-r border-[color:var(--line)] bg-white shadow-[var(--shadow-lg)]"
            >
              {sidebarContent}
            </motion.aside>
          </div>
        )}
      </AnimatePresence>

      {/* Main workspace column */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="no-print sticky top-0 z-20 flex h-14 items-center justify-between gap-4 border-b border-[color:var(--line)] bg-white/95 px-4 backdrop-blur-sm sm:px-6 lg:px-8">
          {/* Left: mobile menu button + breadcrumbs */}
          <div className="flex min-w-0 items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              aria-label="Open menu"
              className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-md border border-[color:var(--line)] bg-white text-[color:var(--ink-2)] hover:bg-[color:var(--bg)] lg:hidden"
            >
              <Menu className="h-4 w-4" />
            </button>

            <nav aria-label="Breadcrumb" className="flex min-w-0 items-center gap-1.5 text-sm">
              {crumbs.map((c, idx) => {
                const isLast = idx === crumbs.length - 1;
                return (
                  <span key={`${c.label}-${idx}`} className="flex min-w-0 items-center gap-1.5">
                    {idx > 0 && (
                      <ChevronRight
                        aria-hidden="true"
                        className="h-3.5 w-3.5 shrink-0 text-[color:var(--mut)]"
                      />
                    )}
                    {c.href && !isLast ? (
                      <Link
                        href={c.href}
                        className="hidden truncate font-medium text-[color:var(--mut)] hover:text-[color:var(--ink)] sm:inline whitespace-nowrap"
                      >
                        {c.label}
                      </Link>
                    ) : (
                      <span
                        className={
                          isLast
                            ? "truncate font-semibold text-[color:var(--ink)]"
                            : "hidden truncate text-[color:var(--mut)] sm:inline"
                        }
                      >
                        {c.label}
                      </span>
                    )}
                  </span>
                );
              })}
            </nav>
          </div>

          {/* Right: language switcher + primary CTA */}
          <div className="flex shrink-0 items-center gap-2.5">
            <LangSwitch current={locale} />
            {!pathname.endsWith("/reports/new") && (
              <Link
                href={`/${locale}/reports/new`}
                className="inline-flex h-9 items-center gap-1.5 rounded-[var(--r)] bg-[color:var(--acc)] px-3.5 text-xs font-semibold text-white shadow-[var(--shadow-xs)] hover:bg-[color:var(--acc-h)] whitespace-nowrap shrink-0"
              >
                <FilePlus2 className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">{labels.newReport}</span>
                <span className="sm:hidden">{locale === "am" ? "አዲስ" : "New"}</span>
              </Link>
            )}
          </div>
        </header>

        <main className="mx-auto w-full max-w-[1360px] flex-1 px-4 py-6 sm:px-6 lg:px-8">
          {children}
        </main>
      </div>
    </div>
  );
}

// Keep legacy export name in case anything references AppNav
export const AppNav = AppShell;