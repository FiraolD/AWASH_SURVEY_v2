"use client";
import { usePathname, useRouter } from "next/navigation";
import { LOCALES, type Locale } from "@/lib/zod";

export function LangSwitch({ current }: { current: Locale }) {
  const router = useRouter();
  const path = usePathname();
  return (
    <div
      role="group"
      aria-label="Language"
      className="inline-flex h-9 items-center rounded-[var(--r)] border border-[color:var(--line)] bg-[color:var(--surface-subtle)] p-0.5 text-xs"
    >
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
            className={
              "h-7 rounded-[6px] px-2.5 text-xs font-medium whitespace-nowrap transition-all " +
              (active
                ? "bg-[color:var(--card)] text-[color:var(--ink)] shadow-[var(--shadow-xs)]"
                : "text-[color:var(--mut)] hover:text-[color:var(--ink)]")
            }
          >
            {l === "en" ? "EN" : "አማ"}
          </button>
        );
      })}
    </div>
  );
}