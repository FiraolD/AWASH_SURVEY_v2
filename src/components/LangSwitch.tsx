"use client";
import { usePathname, useRouter } from "next/navigation";
import { Globe2 } from "lucide-react";
import { LOCALES, type Locale } from "@/lib/zod";

export function LangSwitch({ current }: { current: Locale }) {
  const router = useRouter();
  const path = usePathname();
  return (
    <div
      role="group"
      aria-label="Language"
      className="inline-flex h-10 shrink-0 items-center rounded-full border border-[color:var(--line)] bg-[color:var(--surface-subtle)] p-1 shadow-[var(--shadow-xs)]"
    >
      <Globe2
        aria-hidden="true"
        className="ml-1 mr-0.5 h-4 w-4 shrink-0 text-[color:var(--mut)]"
      />
      {LOCALES.filter((l) => l !== "om").map((l) => {
        const active = current === l;
        return (
          <button
            key={l}
            type="button"
            onClick={() => {
              document.cookie = `locale=${l}; path=/; max-age=31536000`;
              const parts = path.split("/").filter(Boolean);
              parts[0] = l;
              router.push("/" + parts.join("/"));
            }}
            aria-label={l === "en" ? "English" : "አማርኛ"}
            aria-pressed={active}
            className={
              "h-8 min-w-9 rounded-full px-2.5 text-xs font-semibold whitespace-nowrap " +
              (active
                ? "bg-[color:var(--card)] text-[color:var(--acc-ink)] shadow-[var(--shadow-xs)]"
                : "text-[color:var(--mut)] hover:bg-[color:var(--card)]/70 hover:text-[color:var(--ink)]")
            }
          >
            {l === "en" ? "EN" : "አማ"}
          </button>
        );
      })}
    </div>
  );
}