"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Building2, FileText, ScrollText, Users, Wrench } from "lucide-react";

type NavItem = { href: string; label: string; icon: React.ReactNode };

export function AppNav({
  locale,
  canSeeParts,
  canSeeUsers,
  canSeeAudit,
  canSeeBranches = false,
  labels,
}: {
  locale: string;
  canSeeParts: boolean;
  canSeeUsers: boolean;
  canSeeAudit: boolean;
  canSeeBranches?: boolean;
  labels: {
    reports: string;
    parts: string;
    users?: string;
    audit?: string;
    branches?: string;
  };
}) {
  const pathname = usePathname();

  const items: NavItem[] = [
    {
      href: `/${locale}/reports`,
      label: labels.reports,
      icon: <FileText className="h-4 w-4" />,
    },
  ];

  if (canSeeParts) {
    items.push({
      href: `/${locale}/admin/parts`,
      label: labels.parts,
      icon: <Wrench className="h-4 w-4" />,
    });
  }

  if (canSeeUsers && labels.users) {
    items.push({
      href: `/${locale}/admin/users`,
      label: labels.users,
      icon: <Users className="h-4 w-4" />,
    });
  }

  if (canSeeBranches && labels.branches) {
    items.push({
      href: `/${locale}/admin/branches`,
      label: labels.branches,
      icon: <Building2 className="h-4 w-4" />,
    });
  }

  if (canSeeAudit && labels.audit) {
    items.push({
      href: `/${locale}/admin/audit`,
      label: labels.audit,
      icon: <ScrollText className="h-4 w-4" />,
    });
  }

  const isActive = (href: string) =>
    pathname === href || pathname.startsWith(href + "/");

  // the report editor has its own bottom action bar, so hide the tab bar there
  const hideMobileBar = /\/reports\/[^/]+/.test(pathname);

  return (
    <>
      <nav aria-label="Primary" className="hidden items-center gap-1 md:flex">
        {items.map((it) => {
          const active = isActive(it.href);
          return (
            <Link
              key={it.href}
              href={it.href}
              aria-current={active ? "page" : undefined}
              className={
                "relative inline-flex h-10 items-center gap-2 rounded-[var(--r)] px-3 text-sm font-medium whitespace-nowrap shrink-0 transition-colors " +
                (active
                  ? "bg-[color:var(--acc-2)]/70 text-[color:var(--acc)]"
                  : "text-[color:var(--ink-2)] hover:bg-[color:var(--surface-subtle)] hover:text-[color:var(--ink)]")
              }
            >
              <span
                className={
                  active
                    ? "text-[color:var(--acc)]"
                    : "text-[color:var(--mut)]"
                }
              >
                {it.icon}
              </span>
              <span>{it.label}</span>
              {active && (
                <span
                  aria-hidden="true"
                  className="absolute inset-x-3 -bottom-[11px] h-0.5 bg-[color:var(--acc)]"
                />
              )}
            </Link>
          );
        })}
      </nav>

      {!hideMobileBar && (
        <nav
          aria-label="Main"
          className="fixed inset-x-0 bottom-0 z-30 border-t border-[color:var(--line)] bg-white/95 backdrop-blur md:hidden"
          style={{ paddingBottom: "env(safe-area-inset-bottom)" }}
        >
          <ul className="mx-auto flex max-w-[1400px]">
            {items.map((it) => {
              const active = isActive(it.href);
              return (
                <li key={it.href} className="flex-1 min-w-0">
                  <Link
                    href={it.href}
                    aria-current={active ? "page" : undefined}
                    className={
                      "flex flex-col items-center gap-0.5 py-2 text-[11px] font-medium " +
                      (active ? "text-[color:var(--acc)]" : "text-[color:var(--mut)]")
                    }
                  >
                    <span className="[&>svg]:h-4 [&>svg]:w-4">{it.icon}</span>
                    <span className="max-w-full truncate px-1">{it.label}</span>
                  </Link>
                </li>
              );
            })}
          </ul>
        </nav>
      )}
    </>
  );
}