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
    <aside className="relative hidden overflow-hidden bg-[#233e90] lg:flex lg:h-full lg:flex-col">
      {/* Official Awash Insurance royal blue gradient and architectural grid */}
      <div className="absolute inset-0 bg-gradient-to-br from-[#233e90] via-[#05379a] to-[#003399]" />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -right-24 -top-24 h-80 w-80 rounded-full bg-[#00b5e2]/20 blur-3xl"
      />
      <div
        aria-hidden="true"
        className="absolute inset-0 opacity-[0.07]"
        style={{
          backgroundImage:
            "linear-gradient(to right, rgba(255,255,255,0.45) 1px, transparent 1px), linear-gradient(to bottom, rgba(255,255,255,0.45) 1px, transparent 1px)",
          backgroundSize: "48px 48px",
        }}
      />

      {/* Content */}
      <div className="relative z-10 flex flex-1 flex-col justify-between p-12 text-white">
        <div className="flex items-center gap-4">
          <div className="flex h-20 w-20 shrink-0 items-center justify-center rounded-2xl bg-white p-2 shadow-md">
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
            <div className="mt-1 text-sm text-white/80">
              {messages.app.subtitle}
            </div>
          </div>
        </div>

        <div className="my-14 max-w-md space-y-8">
          <div className="space-y-4">
            <p className="text-sm font-semibold text-[#5cd3f2]">
              Awash Insurance · Motor Survey
            </p>
            <h1 className="text-balance text-4xl font-bold leading-[1.15] tracking-tight text-white">
              {locale === "am"
                ? "የተሽከርካሪ የአካል ጉዳት ምዘና በአንድ ቦታ"
                : "Motor damage surveys, done properly."}
            </h1>
            <p className="text-base leading-relaxed text-white/80">
              {locale === "am"
                ? "ለሰርቬየሮች የተዘጋጀ ፈጣን፣ ትክክለኛ እና በሁለት ቋንቋ የሚሰራ መሳሪያ።"
                : "A fast, accurate, bilingual tool built for surveyors in the field."}
            </p>
          </div>

          <ul className="space-y-3 border-t border-white/15 pt-6">
            {features.map((f, i) => (
              <li
                key={i}
                className="flex items-start gap-3 text-sm text-white/95"
              >
                <span className="mt-0.5 flex h-5 w-5 flex-none items-center justify-center rounded bg-[#00b5e2]/20 text-[#5cd3f2]">
                  <Check className="h-3.5 w-3.5 stroke-[2.5]" />
                </span>
                <span>{f}</span>
              </li>
            ))}
          </ul>
        </div>

        <div className="flex items-center gap-2 text-xs text-white/65">
          <span>© {new Date().getFullYear()} Awash Insurance</span>
          <span aria-hidden="true">·</span>
          <span className="text-white/85">{messages.app.subtitle}</span>
        </div>
      </div>
    </aside>
  );
}