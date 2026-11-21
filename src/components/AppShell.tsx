"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Activity,
  Building2,
  FileSpreadsheet,
  FileText,
  HelpCircle,
  Menu,
  PanelLeftClose,
  PanelLeftOpen,
  ScrollText,
  Users,
  Wrench,
  X,
} from "lucide-react";
import { LangSwitch } from "@/components/LangSwitch";
import { SignOutButton } from "@/components/SignOutButton";
import { ThemeToggle } from "@/components/ThemeToggle";
import type { Locale } from "@/lib/i18n";

type NavItem = {
  href: string;
  label: string;
  icon: React.ReactNode;
  match: (pathname: string) => boolean;
};

const STORAGE_KEY = "awash.sidebar.collapsed";

export function AppShell({
  locale,
  appTitle,
  userName,
  initials,
  roleLabel,
  signOutLabel,
  canSeeParts,
  canSeeUsers,
  canSeeBranches,
  canSeeAudit,
  canSeeSystem = false,
  labels,
  children,
}: {
  locale: Locale;
  appTitle: string;
  userName: string;
  initials: string;
  roleLabel: string;
  signOutLabel: string;
  canSeeParts: boolean;
  canSeeUsers: boolean;
  canSeeBranches: boolean;
  canSeeAudit: boolean;
  canSeeSystem?: boolean;
  labels: {
    reports: string;
    exportReports: string;
    parts: string;
    users: string;
    branches: string;
    audit: string;
    system?: string;
    help: string;
    adminGroup: string;
    workspaceGroup: string;
  };
  children: React.ReactNode;
}) {
  const pathname = usePathname() ?? "";
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);

  const tr = (am: string, en: string) => (locale === "am" ? am : en);

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(STORAGE_KEY);
      if (saved === "1") setCollapsed(true);
    } catch {
      // ignore storage access issues
    }
  }, []);

  useEffect(() => {
    setMobileOpen(false);
  }, [pathname]);

  useEffect(() => {
    if (!mobileOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setMobileOpen(false);
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [mobileOpen]);

  const toggleCollapsed = () => {
    setCollapsed((prev) => {
      const next = !prev;
      try {
        window.localStorage.setItem(STORAGE_KEY, next ? "1" : "0");
      } catch {
        // ignore storage errors
      }
      return next;
    });
  };

  const primaryItems: NavItem[] = [
    {
      href: `/${locale}/reports`,
      label: labels.reports,
      icon: <FileText className="h-4 w-4 shrink-0" />,
      match: (p) =>
        p === `/${locale}/reports` ||
        (p.startsWith(`/${locale}/reports/`) &&
          !p.startsWith(`/${locale}/reports/export`)),
    },
    {
      href: `/${locale}/reports/export`,
      label: labels.exportReports,
      icon: <FileSpreadsheet className="h-4 w-4 shrink-0" />,
      match: (p) => p.startsWith(`/${locale}/reports/export`),
    },
  ];

  const adminItems: NavItem[] = [];
  if (canSeeParts) {
    adminItems.push({
      href: `/${locale}/admin/parts`,
      label: labels.parts,
      icon: <Wrench className="h-4 w-4 shrink-0" />,
      match: (p) =>
        p.startsWith(`/${locale}/admin/parts`) ||
        p.startsWith(`/${locale}/admin/custom-parts`),
    });
  }
  if (canSeeUsers) {
    adminItems.push({
      href: `/${locale}/admin/users`,
      label: labels.users,
      icon: <Users className="h-4 w-4 shrink-0" />,
      match: (p) => p.startsWith(`/${locale}/admin/users`),
    });
  }
  if (canSeeBranches) {
    adminItems.push({
      href: `/${locale}/admin/branches`,
      label: labels.branches,
      icon: <Building2 className="h-4 w-4 shrink-0" />,
      match: (p) => p.startsWith(`/${locale}/admin/branches`),
    });
  }
  if (canSeeAudit) {
    adminItems.push({
      href: `/${locale}/admin/audit`,
      label: labels.audit,
      icon: <ScrollText className="h-4 w-4 shrink-0" />,
      match: (p) => p.startsWith(`/${locale}/admin/audit`),
    });
  }
  if (canSeeSystem) {
    adminItems.push({
      href: `/${locale}/admin/system`,
      label: labels.system ?? tr("ስርዓት እና ምትኬ", "System & Backup"),
      icon: <Activity className="h-4 w-4 shrink-0" />,
      match: (p) => p.startsWith(`/${locale}/admin/system`),
    });
  }

  const supportItem: NavItem = {
    href: `/${locale}/help`,
    label: labels.help,
    icon: <HelpCircle className="h-4 w-4 shrink-0" />,
    match: (p) => p.startsWith(`/${locale}/help`),
  };

  const allItems = [...primaryItems, ...adminItems, supportItem];
  const currentSection =
    allItems.find((it) => it.match(pathname))?.label ?? appTitle;

  const renderNavLink = (it: NavItem, isCollapsed: boolean) => {
    const active = it.match(pathname);
    return (
      <Link
        key={it.href}
        href={it.href}
        title={isCollapsed ? it.label : undefined}
        aria-current={active ? "page" : undefined}
        className={
          "group relative flex h-10 items-center rounded-[var(--r)] text-sm font-medium whitespace-nowrap transition-colors " +
          (isCollapsed ? "justify-center px-0" : "gap-2.5 px-3") +
          " " +
          (active
            ? "bg-[color:var(--acc-2)] text-[color:var(--acc-ink)] font-semibold"
            : "text-[color:var(--ink-2)] hover:bg-[color:var(--surface-subtle)] hover:text-[color:var(--ink)]")
        }
      >
        <span
          className={
            active
              ? "text-[color:var(--acc-ink)]"
              : "text-[color:var(--mut)] group-hover:text-[color:var(--ink)]"
          }
        >
          {it.icon}
        </span>
        {!isCollapsed && <span className="truncate">{it.label}</span>}
      </Link>
    );
  };

  return (
    <div className="flex min-h-screen bg-[color:var(--bg)] text-[color:var(--ink)]">
      {/* Desktop collapsible sidebar */}
      <aside
        aria-label={tr("ዋና ማውጫ", "Sidebar navigation")}
        className={
          "no-print hidden md:flex sticky top-0 h-screen shrink-0 flex-col border-r border-[color:var(--line)] bg-[color:var(--card)] transition-[width] duration-200 ease-out " +
          (collapsed ? "w-[70px]" : "w-64")
        }
      >
        {/* Brand header */}
        <div
          className={
            "flex h-16 shrink-0 items-center border-b border-[color:var(--line)] " +
            (collapsed ? "justify-center px-2" : "justify-between gap-2 px-4")
          }
        >
          <Link
            href={`/${locale}/reports`}
            title={collapsed ? appTitle : undefined}
            className="flex min-w-0 items-center gap-2.5 transition-opacity hover:opacity-90"
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/logo.jpg"
              alt="Awash Survey"
              className="h-8 w-8 shrink-0 rounded-[var(--r-sm)] object-contain"
            />
            {!collapsed && (
              <span className="truncate text-sm font-bold tracking-tight text-[color:var(--ink)]">
                {appTitle}
              </span>
            )}
          </Link>
        </div>

        {/* Navigation links */}
        <nav
          aria-label="Primary"
          className="flex-1 space-y-5 overflow-y-auto px-3 py-4"
        >
          <div className="space-y-1">
            {!collapsed && (
              <div className="px-3 pb-1 text-[10px] font-semibold uppercase tracking-wider text-[color:var(--mut)]">
                {labels.workspaceGroup}
              </div>
            )}
            {primaryItems.map((it) => renderNavLink(it, collapsed))}
          </div>

          {adminItems.length > 0 && (
            <div className="space-y-1 border-t border-[color:var(--line)] pt-4">
              {!collapsed && (
                <div className="px-3 pb-1 text-[10px] font-semibold uppercase tracking-wider text-[color:var(--mut)]">
                  {labels.adminGroup}
                </div>
              )}
              {adminItems.map((it) => renderNavLink(it, collapsed))}
            </div>
          )}

          <div className="space-y-1 border-t border-[color:var(--line)] pt-4">
            {renderNavLink(supportItem, collapsed)}
          </div>
        </nav>

        {/* Collapse / expand trigger */}
        <div className="shrink-0 border-t border-[color:var(--line)] p-3">
          <button
            type="button"
            onClick={toggleCollapsed}
            aria-expanded={!collapsed}
            aria-label={
              collapsed
                ? tr("ማውጫውን ዘርጋ", "Expand sidebar")
                : tr("ማውጫውን ሰብስብ", "Collapse sidebar")
            }
            title={
              collapsed
                ? tr("ማውጫውን ዘርጋ", "Expand sidebar")
                : tr("ማውጫውን ሰብስብ", "Collapse sidebar")
            }
            className={
              "flex h-9 w-full items-center rounded-[var(--r)] border border-[color:var(--line)] bg-[color:var(--surface-subtle)] text-xs font-medium text-[color:var(--ink-2)] hover:text-[color:var(--ink)] " +
              (collapsed ? "justify-center px-0" : "justify-between px-3")
            }
          >
            {!collapsed && (
              <span className="truncate">
                {tr("ጎን አሳንስ", "Collapse menu")}
              </span>
            )}
            {collapsed ? (
              <PanelLeftOpen className="h-4 w-4 shrink-0 text-[color:var(--mut)]" />
            ) : (
              <PanelLeftClose className="h-4 w-4 shrink-0 text-[color:var(--mut)]" />
            )}
          </button>
        </div>
      </aside>

      {/* Mobile slide-over drawer */}
      {mobileOpen && (
        <div
          className="no-print fixed inset-0 z-50 flex md:hidden"
          role="dialog"
          aria-modal="true"
          aria-label={tr("ዋና ማውጫ", "Navigation menu")}
        >
          <div
            className="fixed inset-0 bg-slate-950/50 backdrop-blur-[1px]"
            onClick={() => setMobileOpen(false)}
          />
          <aside className="relative z-10 flex h-full w-72 max-w-[85vw] flex-col border-r border-[color:var(--line)] bg-[color:var(--card)] shadow-[var(--shadow-lg)] anim-fade">
            <div className="flex h-16 items-center justify-between border-b border-[color:var(--line)] px-4">
              <Link
                href={`/${locale}/reports`}
                onClick={() => setMobileOpen(false)}
                className="flex items-center gap-2.5"
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src="/logo.jpg"
                  alt="Awash Survey"
                  className="h-8 w-8 rounded-[var(--r-sm)] object-contain"
                />
                <span className="text-sm font-bold tracking-tight text-[color:var(--ink)]">
                  {appTitle}
                </span>
              </Link>
              <button
                type="button"
                onClick={() => setMobileOpen(false)}
                aria-label={tr("ዝጋ", "Close menu")}
                className="flex h-8 w-8 items-center justify-center rounded-[var(--r)] text-[color:var(--mut)] hover:bg-[color:var(--surface-subtle)] hover:text-[color:var(--ink)]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <nav
              aria-label="Mobile Primary"
              className="flex-1 space-y-5 overflow-y-auto px-3 py-4"
            >
              <div className="space-y-1">
                <div className="px-3 pb-1 text-[10px] font-semibold uppercase tracking-wider text-[color:var(--mut)]">
                  {labels.workspaceGroup}
                </div>
                {primaryItems.map((it) => renderNavLink(it, false))}
              </div>

              {adminItems.length > 0 && (
                <div className="space-y-1 border-t border-[color:var(--line)] pt-4">
                  <div className="px-3 pb-1 text-[10px] font-semibold uppercase tracking-wider text-[color:var(--mut)]">
                    {labels.adminGroup}
                  </div>
                  {adminItems.map((it) => renderNavLink(it, false))}
                </div>
              )}

              <div className="space-y-1 border-t border-[color:var(--line)] pt-4">
                {renderNavLink(supportItem, false)}
              </div>
            </nav>

            <div className="border-t border-[color:var(--line)] px-4 py-3 text-xs">
              <div className="font-medium text-[color:var(--ink)] truncate">
                {userName}
              </div>
              <div className="text-[color:var(--mut)]">{roleLabel}</div>
            </div>
          </aside>
        </div>
      )}

      {/* Right column: Top header + workspace main */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="no-print sticky top-0 z-20 border-b border-[color:var(--line)] bg-[color:var(--card)]/90 shadow-[var(--shadow-xs)] backdrop-blur-xl">
          <div className="flex h-16 items-center justify-between gap-2 px-3 sm:h-[72px] sm:gap-3 sm:px-6 lg:px-8">
            <div className="flex min-w-0 items-center gap-2.5">
              {/* Mobile drawer trigger */}
              <button
                type="button"
                onClick={() => setMobileOpen(true)}
                aria-label={tr("ማውጫ ክፈት", "Open menu")}
                className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-[color:var(--line)] bg-[color:var(--card)] text-[color:var(--ink-2)] shadow-[var(--shadow-xs)] hover:border-[color:var(--acc-line)] hover:bg-[color:var(--acc-2)] hover:text-[color:var(--acc-ink)] md:hidden"
              >
                <Menu className="h-4 w-4" />
              </button>

              {/* Desktop quick sidebar toggle */}
              <button
                type="button"
                onClick={toggleCollapsed}
                aria-label={
                  collapsed
                    ? tr("ማውጫውን ዘርጋ", "Expand sidebar")
                    : tr("ማውጫውን ሰብስብ", "Collapse sidebar")
                }
                title={
                  collapsed
                    ? tr("ማውጫውን ዘርጋ", "Expand sidebar")
                    : tr("ማውጫውን ሰብስብ", "Collapse sidebar")
                }
                className="hidden h-10 w-10 items-center justify-center rounded-xl border border-[color:var(--line)] bg-[color:var(--card)] text-[color:var(--mut)] shadow-[var(--shadow-xs)] hover:border-[color:var(--acc-line)] hover:bg-[color:var(--acc-2)] hover:text-[color:var(--acc-ink)] md:inline-flex"
              >
                {collapsed ? (
                  <PanelLeftOpen className="h-4 w-4" />
                ) : (
                  <PanelLeftClose className="h-4 w-4" />
                )}
              </button>

              {/* Mobile brand / current page breadcrumb */}
              <div className="flex min-w-0 items-center gap-2">
                <Link
                  href={`/${locale}/reports`}
                  className="flex items-center gap-2 md:hidden"
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src="/logo.jpg"
                    alt="Awash Survey"
                    className="h-8 w-8 rounded-lg object-contain"
                  />
                </Link>
                <span className="truncate text-sm font-semibold tracking-tight text-[color:var(--ink)] sm:text-base">
                  {currentSection}
                </span>
              </div>
            </div>

            <div className="flex shrink-0 items-center gap-1.5 sm:gap-2.5">
              <ThemeToggle locale={locale} />
              <LangSwitch current={locale} />

              <span
                aria-hidden="true"
                className="hidden h-7 w-px bg-[color:var(--line)] sm:block"
              />

              <div
                role="group"
                aria-label={`${userName}, ${roleLabel}`}
                className="hidden items-center gap-2 rounded-full border border-[color:var(--line)] bg-[color:var(--surface-subtle)] py-1 pl-1 pr-3 sm:flex"
              >
                <span className="flex h-8 w-8 items-center justify-center rounded-full bg-[color:var(--acc-2)] text-xs font-bold text-[color:var(--acc-ink)] ring-2 ring-[color:var(--card)]">
                  {initials}
                </span>
                <div className="hidden leading-tight xl:block">
                  <div className="max-w-[150px] truncate text-xs font-semibold text-[color:var(--ink)]">
                    {userName}
                  </div>
                  <div className="text-[11px] text-[color:var(--mut)]">
                    {roleLabel}
                  </div>
                </div>
              </div>

              <SignOutButton label={signOutLabel} locale={locale} />
            </div>
          </div>
        </header>

        <main className="mx-auto w-full max-w-[1400px] flex-1 px-4 py-6 sm:px-6 lg:px-8 print:max-w-none print:p-0">
          {children}
        </main>
      </div>
    </div>
  );
}
