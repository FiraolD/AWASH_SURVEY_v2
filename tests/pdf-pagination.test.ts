import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import test from "node:test";
import type { ReportItem } from "../db/schema";
import {
  REPORT_STAMP_SPEC,
  estimatePrintRowHeightMm,
  formatItemConditionMeta,
  paginatePrintRows,
  pairReportItems,
} from "../src/lib/report-pagination";

function makeItem(
  idx: number,
  action: "replace" | "repair",
  am: string,
  en: string,
  remark = "",
  condition: "new" | "used" | null = action === "replace" ? "new" : null,
  isRecovery = false,
): ReportItem {
  return {
    id: `${action}-${idx}`,
    reportId: "00000000-0000-4000-8000-000000000022",
    action,
    partId: String(idx),
    names: { am, en },
    quantity: 1,
    condition,
    origin: null,
    remark,
    isRecovery,
    position: idx,
    createdAt: new Date("2026-12-04T09:00:00Z"),
  };
}

const WLF_22_REPLACES: ReportItem[] = [
  makeItem(1, "replace", "የሀይት አር መጣርያ", "oil path air cleaner", "", "new", true),
  makeItem(2, "replace", "የሞተር የታችኛው ክሮስ ሜምበር", "Engine lower cross member", "", "new", true),
  makeItem(3, "replace", "የኋላ የቀኝ መብራት", "rr rhs lamp", "", "new", false),
  makeItem(4, "replace", "የፊት ግራና ቀኝ ማብራት አደጋ መከላከያ", "FR RHS and LHS lamp guard", "", "new", true),
  makeItem(5, "replace", "የባትሪ ከቭር", "Battery cover", "missed", "new", false),
  makeItem(6, "replace", "የቀኝ የፊት ጭቃ መከላከያ", "RHS FR mud guard", "", "new", true),
  makeItem(7, "replace", "የቀኝ የፊት በር የተሟላ", "RHS door complete", "glass assy,door panel,handle,molding,trim,regulator ,etc", "used", true),
  makeItem(8, "replace", "የቀኝ ስፖኪዬ ሙሉ", "Rhs View mirror assy", "with support", "new", true),
  makeItem(9, "replace", "የግራ ስፖኪዬ ሙሉ", "Lhs view mirror assy", "with support", "new", true),
  makeItem(10, "replace", "የግራ በር ፊክስድ መስታዎት", "LHS door fixed glass", "no sample", "new", true),
  makeItem(11, "replace", "የቀኝ መወጣጫ", "RHS Foot step", "Fr rhs 1st foot step is previous", "new", true),
  makeItem(12, "replace", "የግንባር መስታወት", "Windshield glass", "no sample", "new", false),
  makeItem(13, "replace", "የግንባር መስታወት ጎሚኒ", "Windshield glass molding", "", "new", true),
  makeItem(14, "replace", "የቀኝ የግንባር መስታወት ቋሚ", "RHS windshield pillar", "", "new", true),
  makeItem(15, "replace", "ስፖኪዮ የፈት", "Fr view mirror", "", "new", false),
  makeItem(16, "replace", "የጣሪያ የፀሀይ መከላከያ", "Roof sun visor", "", "new", true),
  makeItem(17, "replace", "የቀኝ የግንባር መስታወት ቋሚ ሽፋን", "RHS windshield pillar cover", "", "new", true),
  makeItem(18, "replace", "የግራ የግንባር መስታወት ቋሚ ሽፋን", "LHS windshield pillar cover", "", "new", true),
  makeItem(19, "replace", "የግራ ግንባር መስታዊት ቋሚ የውስጥ ከቨር", "Lhs w/s glass pillar inner cover", "", "new", true),
  makeItem(20, "replace", "የግራ የግንባር መስታወት ቋሚ የውስጠኛው ከቨር", "Lhs windshield glass pillar inner cover", "", "new", true),
  makeItem(21, "replace", "የቀኝ በር ማጠፍያ ሽፋን", "RHS Door Hinge Cover", "02 upper and lower", "new", true),
  makeItem(22, "replace", "የቀኝ ጋቢና ቅጥያ", "Rhs cabin extension", "", "new", true),
  makeItem(23, "replace", "የፊት ማስከሪያ ሙሉ", "Front Grill assy", "", "new", true),
  makeItem(24, "replace", "የገቢና የጣራ ዳሽቦርድ", "cabin Roof Dashboard Cover", "with tool and tape cover", "new", true),
  makeItem(25, "replace", "የቀኝ ዳሽ ቦርድ ሽፋን", "Rhs Dashboard cover", "", "new", true),
  makeItem(26, "replace", "የግራ ዝናብ መጥረጊያ አርም", "Fr lhs wipper arm", "and rhs wipper arm (02)", "new", true),
  makeItem(27, "replace", "የጣርያ ኮርኒስ", "roof ceilling", "", "new", true),
];

const WLF_22_REPAIRS: ReportItem[] = [
  makeItem(1, "repair", "የፈት ፓራውልት", "Front bumper", "with support"),
  makeItem(2, "repair", "የቀኝ የኋላ ፈረፈንጎ", "RHS RR fender", "rr rhs metal mudguard"),
  makeItem(3, "repair", "የቀኝ የፊት ጭቃ መከላከያ ማሰርያ መደብ", "RHS FR mud guard mounting support"),
  makeItem(4, "repair", "የኋላ ፓራውልት", "RR bumper"),
  makeItem(5, "repair", "የኋላ የቀኝ መብራት ሰፖርቶ", "RR RHS lamp support"),
  makeItem(6, "repair", "የቀኝ ኢስፖንዳ ከነ ቋሚና ሎንግሪኖ", "Rhs cargo board with pillar and rail"),
  makeItem(7, "repair", "የኋላ አስፖንዳ ከነ ማጣፍያ", "RR cargo board with hinges"),
  makeItem(8, "repair", "የፊት አስፖንዳ ከነ ማራዘምያ", "FR Cargo board with extension"),
  makeItem(9, "repair", "ሶቶኮፓ", "Engine Oil sump"),
  makeItem(10, "repair", "የባትሪ መያዝያ ማሰርያ መደብ", "Battery box with mounting"),
  makeItem(11, "repair", "የአስፖንዳ መወጣጫ መሰላል የተጎዳዉን በመቀየር", "cargo board ladder by changing damaged area"),
  makeItem(12, "repair", "የእጅ ዋጋ ለመግጠም", "Labor cost to fix"),
  makeItem(13, "repair", "ቀለም ለተሰራ ሥራ", "Paint"),
  makeItem(14, "repair", "የጋቢና ቦዲ", "Cabine body", "roof,sides,front,rear"),
  makeItem(15, "repair", "የግራ በር ከነማረፊያው", "Lhs door panel with landing and trim"),
  makeItem(16, "repair", "የዳሽቦርድ አድጄስትመንት", "Dashboard adjustment"),
];

test("Stamp specification enforces exact 45mm x 45mm size from approved report", () => {
  assert.equal(REPORT_STAMP_SPEC.widthMm, 45);
  assert.equal(REPORT_STAMP_SPEC.heightMm, 45);
  assert.equal(REPORT_STAMP_SPEC.bottomMm, 25);
  assert.equal(REPORT_STAMP_SPEC.rightMm, 15);
  assert.equal(REPORT_STAMP_SPEC.rotateDeg, -12);
  assert.equal(REPORT_STAMP_SPEC.opacity, 0.85);
});

test("pairReportItems produces deterministic 1-based rows and recovery list", () => {
  const empty = pairReportItems([]);
  assert.equal(empty.rows.length, 1);
  assert.equal(empty.rows[0]?.serial, 1);
  assert.equal(empty.recoveryNumbers, "");

  const paired = pairReportItems([...WLF_22_REPLACES, ...WLF_22_REPAIRS]);
  assert.equal(paired.rows.length, 27);
  assert.equal(paired.rows[0]?.serial, 1);
  assert.equal(paired.rows[26]?.serial, 27);
  assert.equal(paired.rows[26]?.repair, undefined);
  assert.ok(paired.recoveryNumbers.startsWith("1, 2, 4, 6, 7"));
  assert.equal(formatItemConditionMeta(WLF_22_REPLACES[6]), "ያገለገለ / Used");
});

test("paginatePrintRows splits tall 27-item report cleanly into 2 pages without 22-row clipping", () => {
  const { rows } = pairReportItems([...WLF_22_REPLACES, ...WLF_22_REPAIRS]);
  const slices = paginatePrintRows(rows, { hasVerification: true });

  assert.equal(slices.length, 2);
  assert.equal(slices[0]?.isFirst, true);
  assert.equal(slices[0]?.isLast, false);
  assert.equal(slices[1]?.isFirst, false);
  assert.equal(slices[1]?.isLast, true);
  // Page 1 breaks around row 16 (not hardcoded row 22), preserving all 27 rows across 2 pages.
  assert.ok((slices[0]?.rows.length ?? 0) < 22);
  assert.equal(
    slices.reduce((sum, s) => sum + s.rows.length, 0),
    27,
  );
  assert.equal(slices[0]?.rows[0]?.serial, 1);
  assert.equal(slices[1]?.rows[slices[1].rows.length - 1]?.serial, 27);
});

test("paginatePrintRows pushes trailing rows to page 2 when Notes + QR would overflow page 1", () => {
  // 14 tall wrapped rows (~12mm each = ~168mm) fit inside Page 1 body (~198mm),
  // but adding Notes + QR (~62mm) pushes total over Page 1 budget -> spills cleanly to Page 2.
  const tallItems = WLF_22_REPLACES.slice(0, 14);
  const { rows } = pairReportItems(tallItems);
  assert.ok(estimatePrintRowHeightMm(rows[6]!) > 10);

  const slices = paginatePrintRows(rows, { hasVerification: true });
  assert.equal(slices.length, 2);
  assert.ok((slices[1]?.rows.length ?? 0) >= 1);
  assert.equal(
    slices.reduce((sum, s) => sum + s.rows.length, 0),
    14,
  );
});

test("paginatePrintRows keeps short reports on 1 page and handles 55-item multi-page reports", () => {
  const shortRows = pairReportItems(WLF_22_REPLACES.slice(0, 8)).rows;
  const shortSlices = paginatePrintRows(shortRows, { hasVerification: true });
  assert.equal(shortSlices.length, 1);
  assert.equal(shortSlices[0]?.isFirst, true);
  assert.equal(shortSlices[0]?.isLast, true);

  const bigItems = Array.from({ length: 55 }, (_, i) => ({
    ...WLF_22_REPLACES[i % WLF_22_REPLACES.length]!,
    id: `big-${i}`,
    position: i + 1,
  }));
  const bigRows = pairReportItems(bigItems).rows;
  const bigSlices = paginatePrintRows(bigRows, { hasVerification: true });
  assert.ok(bigSlices.length >= 3);
  assert.equal(
    bigSlices.reduce((sum, s) => sum + s.rows.length, 0),
    55,
  );
});

test("SurveyReportPdf & PrintSheet remove fixed ROWS=22 slicing and enforce fixed per-page stamp", () => {
  const pdfSrc = readFileSync(
    join(process.cwd(), "src", "pdf", "SurveyReportPdf.tsx"),
    "utf8",
  );
  const printSrc = readFileSync(
    join(process.cwd(), "src", "components", "PrintSheet.tsx"),
    "utf8",
  );

  assert.equal(pdfSrc.includes("ROWS = 22"), false);
  assert.equal(printSrc.includes("ROWS = 22"), false);
  assert.ok(pdfSrc.includes("REPORT_STAMP_SPEC"));
  assert.ok(printSrc.includes("REPORT_STAMP_SPEC"));
  assert.ok(pdfSrc.includes("<Page size=\"A4\" style={S.page} wrap>"));
  assert.ok(pdfSrc.includes("<View style={S.thead} fixed>"));
  assert.ok(pdfSrc.includes("<View style={S.stampWrap} fixed>"));
});

test("SurveyReportPdf renders WLF-2026-00022 into 2 pages (not 3) with stamp on every page", () => {
  const script = `
    import React from "react";
    globalThis.React = React;
    import { renderToBuffer } from "@react-pdf/renderer";
    import { inflateSync } from "node:zlib";
    import { SurveyReportPdf } from "./src/pdf/SurveyReportPdf";
    import { getMessages } from "./src/lib/i18n";

    const report = {
      id: "00000000-0000-4000-8000-000000000022",
      reportNo: "WLF-2026-00022",
      branchId: 1,
      surveyorId: "u1",
      coverage: "comprehensive",
      vehicleType: "SINO TIPPER",
      plateNo: "3-59872 OR",
      manufactureYear: 2017,
      reportDate: "2026-12-04",
      engineNo: "",
      chassisNo: "LZZ5ELND2HN215849",
      model: "ZZ3257N3447A",
      printLang: "am",
      status: "finalized",
      revisionNo: 0,
      finalizedAt: new Date("2026-12-04T10:00:00Z"),
      finalizedBy: "u1",
      createdAt: new Date("2026-12-04T09:00:00Z"),
      updatedAt: new Date("2026-12-04T10:00:00Z"),
    };

    const mk = (i, action, am, en, remark = "", cond = "new", rec = false) => ({
      id: action + "-" + i,
      reportId: report.id,
      action,
      partId: i,
      names: { am, en },
      quantity: 1,
      condition: cond,
      origin: null,
      remark,
      isRecovery: rec,
      sortOrder: i,
      createdAt: new Date(),
    });

    const replaces = ${JSON.stringify(WLF_22_REPLACES.map((r) => ({ ...r, createdAt: undefined })))}.map((r) => ({ ...r, createdAt: new Date() }));
    const repairs = ${JSON.stringify(WLF_22_REPAIRS.map((r) => ({ ...r, createdAt: undefined })))}.map((r) => ({ ...r, createdAt: new Date() }));

    function inspect(buf) {
      const str = buf.toString("latin1");
      const count = Number(str.match(/\\/Count\\s+(\\d+)/)?.[1] ?? 0);
      const pages = [];
      for (const m of str.matchAll(/stream\\r?\\n([\\s\\S]*?)\\r?\\nendstream/g)) {
        let decoded = "";
        try { decoded = inflateSync(Buffer.from(m[1], "latin1")).toString("utf8"); } catch { continue; }
        if (decoded.includes(" Do") || (decoded.includes("BT") && decoded.length < 500000)) {
          const images = [...decoded.matchAll(/\\/(I\\d+)\\s+Do/g)].map((x) => x[1]);
          pages.push(images);
        }
      }
      return { count, pages };
    }

    const messages = getMessages("am");
    const r27 = inspect(await renderToBuffer(SurveyReportPdf({
      locale: "am", messages, report, branchName: "Wallo Sefer Branch",
      items: [...replaces, ...repairs],
    })));
    const big = Array.from({ length: 55 }, (_, i) => ({ ...replaces[i % replaces.length], id: "b-" + i, position: i + 1 }));
    const r55 = inspect(await renderToBuffer(SurveyReportPdf({
      locale: "am", messages, report, branchName: "Wallo Sefer Branch",
      items: big,
    })));
    console.log(JSON.stringify({ r27, r55 }));
  `;

  const out = execFileSync(
    process.execPath,
    ["--import", "tsx", "--input-type=module", "-e", script],
    { cwd: process.cwd(), encoding: "utf8" },
  );
  const parsed = JSON.parse(out.trim()) as {
    r27: { count: number; pages: string[][] };
    r55: { count: number; pages: string[][] };
  };

  // WLF-2026-00022 (27 items) must fit cleanly on 2 pages (no orphan 3rd page)
  assert.equal(parsed.r27.count, 2);
  assert.equal(parsed.r27.pages.length, 2);
  // Stamp XObject I1 must appear on every page
  for (const imgs of parsed.r27.pages) {
    assert.ok(imgs.length >= 1, "Expected stamp image on every page of 2-page PDF");
  }

  // 55-item report must also stamp every single physical page
  assert.ok(parsed.r55.count >= 3);
  assert.equal(parsed.r55.pages.length, parsed.r55.count);
  for (const imgs of parsed.r55.pages) {
    assert.ok(imgs.length >= 1, "Expected stamp image on every page of multi-page PDF");
  }
});
