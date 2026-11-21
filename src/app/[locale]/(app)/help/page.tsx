import Link from "next/link";
import {
  CheckCircle2,
  ClipboardList,
  FilePlus2,
  Keyboard,
  PhoneCall,
  Printer,
  Wrench,
} from "lucide-react";
import { isLocale, type Locale } from "@/lib/i18n";

export default async function HelpPage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  const currentLocale: Locale = isLocale(locale) ? locale : "am";
  const tr = (am: string, en: string) => (currentLocale === "am" ? am : en);

  const steps = [
    {
      num: "01",
      title: tr("አዲስ ሪፖርት ይፍጠሩ", "Create a draft report"),
      body: tr(
        "ከጎን ማውጫው 'አዲስ ሪፖርት' የሚለውን ይጫኑ እና የሽፋን ዓይነት፣ ቀን፣ ቅርንጫፍ እና የተሽከርካሪ መረጃዎችን ይሙሉ።",
        "Select New report from the sidebar or top bar, then complete the coverage type, branch, date, and vehicle identification fields.",
      ),
      icon: <FilePlus2 className="h-4 w-4 text-[color:var(--acc-ink)]" />,
    },
    {
      num: "02",
      title: tr("እቃዎችን ይፈልጉ እና ይመድቡ", "Add parts to Replace or Repair"),
      body: tr(
        "ከ1,200 በላይ እቃዎችን በእንግሊዝኛ ወይም በአማርኛ ይፈልጉ። የሌሉ እቃዎችን በእጅ መጨመር እና ለመተኪያ እቃዎች አዲስ/ያገለገለ እና የሪከቨሪ ሁኔታን መምረጥ ይቻላል።",
        "Search spare parts in English or Amharic. Press Enter to assign to Replace (with condition/origin/recovery details) or Shift+Enter for Repair.",
      ),
      icon: <Wrench className="h-4 w-4 text-[color:var(--fix-ink)]" />,
    },
    {
      num: "03",
      title: tr("ዝርዝሩን ያጠናቅቁ እና ያትሙ", "Finalize and print A4 PDF"),
      body: tr(
        "ሁሉንም መስኮች ካረጋገጡ በኋላ 'ዝርዝሩን አጠናቅ' የሚለውን ይጫኑ። በቅርንጫፍ የተደራጀ የሪፖርት ቁጥር ይሰጣል እና A4 PDF ማተም ይችላሉ።",
        "Once complete, click Finalize list to generate the official branch-sequenced report number and unlock the bilingual A4 PDF form.",
      ),
      icon: <Printer className="h-4 w-4 text-[color:var(--success)]" />,
    },
  ];

  const shortcuts = [
    {
      keys: "Enter",
      desc: tr(
        "የተመረጠውን እቃ ወደ 'የሚለወጡ' ዝርዝር ይጨምራል",
        "Add highlighted search hit to Replace list",
      ),
    },
    {
      keys: "Shift + Enter",
      desc: tr(
        "የተመረጠውን እቃ ወደ 'የሚስተካከሉ' ዝርዝር ይጨምራል",
        "Add highlighted search hit to Repair list",
      ),
    },
    {
      keys: "↑ / ↓",
      desc: tr(
        "በፍለጋ ውጤቶች መካከል ወደ ላይ እና ወደ ታች ይንቀሳቀሳል",
        "Navigate search results",
      ),
    },
    {
      keys: "Ctrl / ⌘ + Z",
      desc: tr(
        "የመጨረሻውን የእቃ ለውጥ ወደ ኋላ ይመልሳል",
        "Undo the last part list change",
      ),
    },
  ];

  return (
    <section className="space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-4 border-b border-[color:var(--line)] pb-5">
        <div className="space-y-1">
          <h1 className="text-balance text-2xl font-bold tracking-tight text-[color:var(--ink)] sm:text-3xl">
            {tr("የሰርቬየር መመሪያ እና እገዛ", "Surveyor Guide & Support")}
          </h1>
          <p className="text-sm text-[color:var(--mut)]">
            {tr(
              "የተሽከርካሪ ጉዳት ምዘና ሪፖርቶችን ለማዘጋጀት ፈጣን መመሪያ።",
              "Quick reference for completing bilingual motor damage assessment reports.",
            )}
          </p>
        </div>
        <Link
          href={`/${currentLocale}/reports`}
          className="inline-flex h-9 items-center gap-1.5 rounded-[var(--r)] bg-[color:var(--acc)] px-3.5 text-xs font-semibold text-white hover:bg-[color:var(--acc-h)] whitespace-nowrap"
        >
          <ClipboardList className="h-3.5 w-3.5" />
          <span>{tr("ወደ ሪፖርቶች ሂድ", "Go to reports")}</span>
        </Link>
      </header>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
        {steps.map((s) => (
          <div
            key={s.num}
            className="rounded-[var(--r-lg)] border border-[color:var(--line)] bg-[color:var(--card)] p-5 shadow-[var(--shadow-xs)]"
          >
            <div className="mb-3 flex items-center justify-between">
              <span className="flex h-8 w-8 items-center justify-center rounded-md border border-[color:var(--line)] bg-[color:var(--surface-subtle)]">
                {s.icon}
              </span>
              <span className="font-mono text-xs font-semibold text-[color:var(--mut)]">
                {s.num}
              </span>
            </div>
            <h2 className="text-sm font-semibold text-[color:var(--ink)]">
              {s.title}
            </h2>
            <p className="mt-1.5 text-xs leading-relaxed text-[color:var(--mut)]">
              {s.body}
            </p>
          </div>
        ))}
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <section className="rounded-[var(--r-lg)] border border-[color:var(--line)] bg-[color:var(--card)] p-5 shadow-[var(--shadow-xs)]">
          <div className="mb-4 flex items-center gap-2">
            <Keyboard className="h-4 w-4 text-[color:var(--acc-ink)]" />
            <h2 className="text-sm font-semibold text-[color:var(--ink)]">
              {tr("የቁልፍ ሰሌዳ አቋራጮች", "Keyboard shortcuts")}
            </h2>
          </div>
          <div className="divide-y divide-[color:var(--line)]">
            {shortcuts.map((sc) => (
              <div
                key={sc.keys}
                className="flex items-center justify-between gap-4 py-2.5 text-xs"
              >
                <span className="text-[color:var(--ink-2)]">{sc.desc}</span>
                <kbd className="rounded border border-[color:var(--line-2)] bg-[color:var(--surface-subtle)] px-2 py-1 font-mono text-[11px] font-medium text-[color:var(--ink)] whitespace-nowrap">
                  {sc.keys}
                </kbd>
              </div>
            ))}
          </div>
        </section>

        <section className="flex flex-col justify-between rounded-[var(--r-lg)] border border-[color:var(--line)] bg-[color:var(--card)] p-5 shadow-[var(--shadow-xs)]">
          <div>
            <div className="mb-3 flex items-center gap-2">
              <CheckCircle2 className="h-4 w-4 text-[color:var(--success)]" />
              <h2 className="text-sm font-semibold text-[color:var(--ink)]">
                {tr("የሪከቨሪ እና የሕትመት ማስታወሻ", "Recovery & A4 PDF notes")}
              </h2>
            </div>
            <ul className="space-y-2 text-xs leading-relaxed text-[color:var(--ink-2)]">
              <li>
                {tr(
                  "• በተተኩ እቃዎች ላይ 'ሪከቨሪ' (Recovery) ምልክት ከተደረገባቸው ተራ ቁጥራቸው በሚታተመው A4 ቅጽ ግርጌ ላይ በራስ-ሰር ይጠቀሳል።",
                  "• Marking a replacement item as Recovery automatically includes its serial number in Note #4 of the printable A4 form.",
                )}
              </li>
              <li>
                {tr(
                  "• የተጠናቀቁ ሪፖርቶች ሲታተሙ የአዋሽ ኢንሹራንስ ኦፊሴላዊ ማህተም እና በእንግሊዝኛ/አማርኛ ሰንጠረዥ በትክክል ይቀመጣሉ።",
                  "• Finalized reports preserve exact bilingual English/Amharic layout sizing for A4 printing and PDF download.",
                )}
              </li>
            </ul>
          </div>

          <div className="mt-5 flex items-center justify-between rounded-[var(--r)] border border-[color:var(--line)] bg-[color:var(--bg)] px-4 py-3">
            <div className="flex items-center gap-2.5">
              <PhoneCall className="h-4 w-4 text-[color:var(--acc-ink)]" />
              <div className="text-xs">
                <div className="font-semibold text-[color:var(--ink)]">
                  {tr("የቴክኒክ እገዛ ዴስክ", "IT Support Desk")}
                </div>
                <div className="text-[color:var(--mut)]">
                  {tr("ለይለፍ ቃል ወይም ለስርዓት እገዛ ይደውሉ", "Internal extension for account or survey issues")}
                </div>
              </div>
            </div>
            <span className="font-mono text-sm font-semibold tabular-nums text-[color:var(--acc-ink)]">
              Ext. 327 or phone number 0913548797
            </span>
          </div>
        </section>
      </div>
    </section>
  );
}