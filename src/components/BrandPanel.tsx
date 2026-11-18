import { Check } from "lucide-react";
import type { Messages } from "@/lib/i18n";

export function BrandPanel({
  locale,
  messages,
}: {
  locale: string;
  messages: Messages;
}) {
  const features =
    locale === "am"
      ? [
          "የተሽከርካሪ የአካል ጉዳት ምዘና",
          "የእቃዎች ፍለጋ ከ1,200 በላይ",
          "ራስ-ሰር የሪፖርት ቁጥር አሰጣጥ",
          "በአማርኛ እና በእንግሊዝኛ የሚታተም ፎርም",
        ]
      : [
          "Motor damage assessment in minutes",
          "Search 1,200+ spare parts instantly",
          "Automatic report numbering per branch",
          "Printable bilingual A4 forms",
        ];

  return (
    <aside className="relative hidden overflow-hidden bg-[#004687] dark:border-r dark:border-[color:var(--line)] dark:bg-[#070d1a] lg:flex lg:h-full lg:flex-col">
      {/* Subtle architectural gradient and structural grid */}
      <div className="absolute inset-0 bg-gradient-to-br from-[#005baa] via-[#00417e] to-[#002851] dark:from-[#0f1d36] dark:via-[#0b1324] dark:to-[#070b14]" />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 hidden dark:block bg-[radial-gradient(circle_at_18%_18%,rgba(59,130,246,0.16),transparent_52%)]"
      />
      <div
        aria-hidden="true"
        className="absolute inset-0 opacity-[0.07] dark:opacity-[0.05]"
        style={{
          backgroundImage:
            "linear-gradient(to right, rgba(255,255,255,0.45) 1px, transparent 1px), linear-gradient(to bottom, rgba(255,255,255,0.45) 1px, transparent 1px)",
          backgroundSize: "48px 48px",
        }}
      />

      {/* Content */}
      <div className="relative z-10 flex flex-1 flex-col justify-between p-12 text-white">
        <div className="flex items-center gap-4">
          <div className="flex h-20 w-20 shrink-0 items-center justify-center rounded-2xl bg-white p-2 shadow-md dark:bg-white/95 dark:ring-1 dark:ring-white/20">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/logo.jpg"
              alt="Awash Insurance"
              className="h-full w-full rounded-lg object-contain"
            />
          </div>
          <div className="leading-tight">
            <div className="text-xl font-bold tracking-tight text-white">
              {messages.app.title}
            </div>
            <div className="mt-1 text-sm text-white/80 dark:text-slate-300/85">
              {messages.app.subtitle}
            </div>
          </div>
        </div>

        <div className="my-14 max-w-md space-y-8">
          <div className="space-y-4">
            <p className="text-sm font-medium text-[#93d5f2] dark:text-[#60a5fa]">
              Awash Insurance · Motor Survey
            </p>
            <h1 className="text-balance text-4xl font-bold leading-[1.15] tracking-tight text-white">
              {locale === "am"
                ? "የተሽከርካሪ የአካል ጉዳት ምዘና በአንድ ቦታ"
                : "Motor damage surveys, done properly."}
            </h1>
            <p className="text-base leading-relaxed text-white/80 dark:text-slate-300">
              {locale === "am"
                ? "ለሰርቬየሮች የተዘጋጀ ፈጣን፣ ትክክለኛ እና በሁለት ቋንቋ የሚሰራ መሳሪያ።"
                : "A fast, accurate, bilingual tool built for surveyors in the field."}
            </p>
          </div>

          <ul className="space-y-3 border-t border-white/15 pt-6 dark:border-slate-800/90">
            {features.map((f, i) => (
              <li
                key={i}
                className="flex items-start gap-3 text-sm text-white/95 dark:text-slate-200"
              >
                <span className="mt-0.5 flex h-5 w-5 flex-none items-center justify-center rounded bg-white/15 text-[#93d5f2] dark:bg-blue-500/15 dark:text-[#60a5fa] dark:ring-1 dark:ring-blue-400/20">
                  <Check className="h-3.5 w-3.5 stroke-[2.5]" />
                </span>
                <span>{f}</span>
              </li>
            ))}
          </ul>
        </div>

        <div className="flex items-center gap-2 text-xs text-white/65 dark:text-slate-400">
          <span>© {new Date().getFullYear()} Awash Insurance</span>
          <span aria-hidden="true">·</span>
          <span className="text-white/85 dark:text-slate-300">{messages.app.subtitle}</span>
        </div>
      </div>
    </aside>
  );
}