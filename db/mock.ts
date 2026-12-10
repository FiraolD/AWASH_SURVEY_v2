import { getTableName, type SQL } from "drizzle-orm";
import { PgDialect } from "drizzle-orm/pg-core";
import type { NodePgDatabase } from "drizzle-orm/node-postgres";
import bcrypt from "bcryptjs";
import { randomUUID } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import * as XLSX from "xlsx";
import * as schema from "./schema";
import { BRANCHES } from "./seed/branches.data";
import { SAMPLE_PARTS } from "./seed/parts.sample";

type Row = Record<string, any>;

interface MockStore {
  languages: Row[];
  branches: Row[];
  users: Row[];
  parts: Row[];
  part_translations: Row[];
  report_counters: Row[];
  survey_reports: Row[];
  report_items: Row[];
  report_revisions: Row[];
  report_photos: Row[];
  audit_log: Row[];
  app_settings: Row[];
  seq: {
    branchId: number;
    translationId: number;
    auditId: number;
  };
}

const dialect = new PgDialect();

const TABLE_MAP: Record<string, any> = {
  languages: schema.languages,
  branches: schema.branches,
  users: schema.users,
  parts: schema.parts,
  part_translations: schema.partTranslations,
  report_counters: schema.reportCounters,
  survey_reports: schema.surveyReports,
  report_items: schema.reportItems,
  report_revisions: schema.reportRevisions,
  report_photos: schema.reportPhotos,
  audit_log: schema.auditLog,
  app_settings: schema.appSettings,
};

const COL_TO_JS: Record<string, Record<string, string>> = {};
for (const [tableName, tableObj] of Object.entries(TABLE_MAP)) {
  COL_TO_JS[tableName] = {};
  for (const [jsKey, val] of Object.entries(tableObj)) {
    if (val && typeof (val as any).name === "string") {
      COL_TO_JS[tableName][(val as any).name] = jsKey;
    }
  }
}

function resolveTableName(table: any): string {
  try {
    return getTableName(table);
  } catch {
    return "";
  }
}

function isTableObj(val: unknown): boolean {
  if (!val || typeof val !== "object") return false;
  return Boolean((val as any)[Symbol.for("drizzle:Name")] || resolveTableName(val as any));
}

function isColumnObj(val: unknown): boolean {
  return Boolean(val && typeof val === "object" && typeof (val as any).name === "string" && (val as any).table);
}

function loadInitialParts(): Array<{ en: string; am: string }> {
  const candidates = [
    join(process.cwd(), "db", "seed", "Parts.xlsx"),
    join(process.cwd(), "db", "seed", "parts.xlsx"),
  ];
  for (const filePath of candidates) {
    if (!existsSync(filePath)) continue;
    try {
      const wb = XLSX.read(readFileSync(filePath));
      const ws = wb.Sheets[wb.SheetNames[0]];
      const raw = XLSX.utils.sheet_to_json<unknown[]>(ws, {
        header: 1,
        blankrows: false,
      });
      const rows: Array<{ en: string; am: string }> = [];
      const seen = new Set<string>();
      for (const r of raw) {
        if (!Array.isArray(r)) continue;
        const en = String(r[0] ?? "").trim();
        const am = String(r[1] ?? "").trim();
        if (!en && !am) continue;
        if (/to be repaired/i.test(en)) continue;
        const key = `${en.toLowerCase()}::${am}`;
        if (seen.has(key)) continue;
        seen.add(key);
        rows.push({ en, am });
      }
      if (rows.length > 0) return rows;
    } catch {
      // Fall back to sample parts if spreadsheet parsing fails
    }
  }
  return SAMPLE_PARTS;
}

function createInitialStore(): MockStore {
  const now = new Date();
  const today = now.toISOString().slice(0, 10);

  const branches: Row[] = [
    {
      id: 1,
      code: "HQ",
      names: { en: "Awash Head Office", am: "አዋሽ ዋና መሥሪያ ቤት" },
      isActive: true,
      createdAt: now,
    },
    ...BRANCHES.map((b, idx) => ({
      id: idx + 2,
      code: b.code,
      names: { en: b.en, am: b.am },
      isActive: true,
      createdAt: now,
    })),
  ];

  const adminId = "00000000-0000-4000-8000-000000000001";
  const passwordHash = bcrypt.hashSync("Insurance123", 10);

  const users: Row[] = [
    {
      id: adminId,
      username: "admin",
      email: "admin@awash.example",
      passwordHash,
      fullName: "System Admin",
      phone: null,
      role: "admin",
      branchId: 1,
      branchScope: "all",
      preferredLang: "am",
      isActive: true,
      mustChangePassword: false,
      tokenVersion: 0,
      lastLoginAt: null,
      createdAt: now,
    },
  ];

  const seedParts = loadInitialParts();
  const parts: Row[] = [];
  const part_translations: Row[] = [];
  let translationId = 1;

  for (const p of seedParts) {
    const partId = randomUUID();
    parts.push({
      id: partId,
      code: null,
      source: "excel_import",
      isActive: true,
      usageCount: 0,
      searchText: `${p.en} ${p.am}`.trim().toLowerCase(),
      createdBy: adminId,
      createdAt: now,
      updatedAt: now,
    });
    if (p.en) {
      part_translations.push({
        id: translationId++,
        partId,
        lang: "en",
        name: p.en,
        nameNorm: p.en.toLowerCase(),
      });
    }
    if (p.am) {
      part_translations.push({
        id: translationId++,
        partId,
        lang: "am",
        name: p.am,
        nameNorm: p.am.toLowerCase(),
      });
    }
  }

  // Seed one sample finalized report so list, preview, PDF, and audit log have initial data
  const sampleReportId = "10000000-0000-4000-8000-000000000001";
  const year = now.getFullYear();
  const p1 = parts[0];
  const p2 = parts[4] ?? parts[0];
  if (p1) p1.usageCount = 1;
  if (p2) p2.usageCount = 1;

  const p1Names = {
    en: part_translations.find((t) => t.partId === p1?.id && t.lang === "en")?.name ?? "Front bumper",
    am: part_translations.find((t) => t.partId === p1?.id && t.lang === "am")?.name ?? "የፊት ፓራውልት",
  };
  const p2Names = {
    en: part_translations.find((t) => t.partId === p2?.id && t.lang === "en")?.name ?? "Hood",
    am: part_translations.find((t) => t.partId === p2?.id && t.lang === "am")?.name ?? "ኮፈን",
  };

  const survey_reports: Row[] = [
    {
      id: sampleReportId,
      reportNo: `HQ-${year}-0001`,
      claimRef: "CLM-2026-0142",
      status: "finalized",
      branchId: 1,
      surveyorId: adminId,
      coverage: "comprehensive",
      reportDate: today,
      vehicleType: "Automobile",
      plateNo: "AA-2-B12345",
      manufactureYear: 2021,
      engineNo: "2TR-849201",
      chassisNo: "JTMHV05J804123456",
      model: "Toyota Corolla",
      printLang: "am",
      remarks: null,
      revisionOf: null,
      revisionNo: 0,
      version: 1,
      finalizedAt: now,
      finalizedBy: adminId,
      voidReason: null,
      createdAt: now,
      updatedAt: now,
    },
    {
      id: "10000000-0000-4000-8000-000000000002",
      reportNo: `BL-${year}-0002`,
      claimRef: "CLM-2026-0188",
      status: "finalized",
      branchId: 2,
      surveyorId: adminId,
      coverage: "comprehensive",
      reportDate: today,
      vehicleType: "Pickup Truck",
      plateNo: "AA-3-C45812",
      manufactureYear: 2022,
      engineNo: "1GD-741258",
      chassisNo: "AHTBA3CD901234567",
      model: "Toyota Hilux",
      printLang: "am",
      remarks: null,
      revisionOf: null,
      revisionNo: 0,
      version: 1,
      finalizedAt: now,
      finalizedBy: adminId,
      voidReason: null,
      createdAt: now,
      updatedAt: now,
    },
    {
      id: "10000000-0000-4000-8000-000000000003",
      reportNo: `MK-${year}-0003`,
      claimRef: "CLM-2026-0205",
      status: "finalized",
      branchId: 3,
      surveyorId: adminId,
      coverage: "third_party",
      reportDate: today,
      vehicleType: "Sedan",
      plateNo: "AA-2-A98765",
      manufactureYear: 2020,
      engineNo: "G4FA-391204",
      chassisNo: "KMHCT41EB12345678",
      model: "Hyundai Elantra",
      printLang: "am",
      remarks: null,
      revisionOf: null,
      revisionNo: 0,
      version: 1,
      finalizedAt: now,
      finalizedBy: adminId,
      voidReason: null,
      createdAt: now,
      updatedAt: now,
    },
    {
      id: "10000000-0000-4000-8000-000000000004",
      reportNo: `HQ-${year}-0004`,
      claimRef: "CLM-2026-0211",
      status: "draft",
      branchId: 1,
      surveyorId: adminId,
      coverage: "comprehensive",
      reportDate: today,
      vehicleType: "SUV",
      plateNo: "ET-2-D65432",
      manufactureYear: 2023,
      engineNo: "V6-981240",
      chassisNo: "SALWR2V4512345678",
      model: "Land Cruiser Prado",
      printLang: "am",
      remarks: null,
      revisionOf: null,
      revisionNo: 0,
      version: 1,
      finalizedAt: null,
      finalizedBy: null,
      voidReason: null,
      createdAt: now,
      updatedAt: now,
    },
    {
      id: "10000000-0000-4000-8000-000000000005",
      reportNo: `AD-${year}-0005`,
      claimRef: "CLM-2026-0240",
      status: "finalized",
      branchId: 4,
      surveyorId: adminId,
      coverage: "comprehensive",
      reportDate: today,
      vehicleType: "Minibus",
      plateNo: "AA-1-M11223",
      manufactureYear: 2019,
      engineNo: "5L-5544332",
      chassisNo: "JT111JA1009876543",
      model: "Toyota HiAce",
      printLang: "am",
      remarks: null,
      revisionOf: null,
      revisionNo: 0,
      version: 1,
      finalizedAt: now,
      finalizedBy: adminId,
      voidReason: null,
      createdAt: now,
      updatedAt: now,
    },
  ];

  const report_items: Row[] = [
    {
      id: randomUUID(),
      reportId: sampleReportId,
      action: "replace",
      position: 1,
      partId: p1?.id ?? null,
      names: p1Names,
      isRecovery: true,
      condition: "new",
      origin: "genuine",
      quantity: 1,
      remark: null,
      createdAt: now,
    },
    {
      id: randomUUID(),
      reportId: sampleReportId,
      action: "repair",
      position: 1,
      partId: p2?.id ?? null,
      names: p2Names,
      isRecovery: false,
      condition: null,
      origin: null,
      quantity: 1,
      remark: null,
      createdAt: now,
    },
  ];

  const audit_log: Row[] = [
    {
      id: 1,
      at: now,
      actorId: adminId,
      actorEmail: "admin@awash.example",
      entity: "survey_reports",
      entityId: sampleReportId,
      action: "INSERT",
      changes: { ...survey_reports[0] },
      diff: null,
      rowPk: { id: sampleReportId },
      requestId: null,
    },
  ];

  return {
    languages: [
      { code: "am", name: "Amharic", nativeName: "አማርኛ", isActive: true, sortOrder: 0 },
      { code: "en", name: "English", nativeName: "English", isActive: true, sortOrder: 1 },
      { code: "om", name: "Afaan Oromoo", nativeName: "Afaan Oromoo", isActive: true, sortOrder: 2 },
    ],
    branches,
    users,
    parts,
    part_translations,
    report_counters: [{ branchId: 1, year, lastNo: 1 }],
    survey_reports,
    report_items,
    report_revisions: [],
    report_photos: [],
    audit_log,
    app_settings: [
      {
        key: "parts_auto_promote",
        value: { enabled: false, threshold: 3 },
        updatedBy: adminId,
        updatedAt: now,
      },
    ],
    seq: {
      branchId: branches.length + 1,
      translationId,
      auditId: 2,
    },
  };
}

function getStore(): MockStore {
  const g = globalThis as unknown as { __awashMockStore?: MockStore };
  if (!g.__awashMockStore) {
    g.__awashMockStore = createInitialStore();
  }
  return g.__awashMockStore;
}

function getRowsForTable(store: MockStore, tableName: string): Row[] {
  if (!Array.isArray((store as any)[tableName])) {
    (store as any)[tableName] = [];
  }
  return (store as any)[tableName];
}

function getColValue(ctx: Record<string, Row | null>, tableName: string, colName: string): any {
  const row = ctx[tableName];
  if (!row) return undefined;
  const jsKey = COL_TO_JS[tableName]?.[colName] ?? colName;
  return row[jsKey];
}

function splitTopLevel(expr: string, keyword: "and" | "or"): string[] {
  const parts: string[] = [];
  let depth = 0;
  let inSingle = false;
  let inDouble = false;
  let start = 0;
  const target = ` ${keyword} `;

  for (let i = 0; i < expr.length; i++) {
    const ch = expr[i];
    if (ch === "'" && !inDouble) inSingle = !inSingle;
    else if (ch === '"' && !inSingle) inDouble = !inDouble;
    else if (!inSingle && !inDouble) {
      if (ch === "(") depth++;
      else if (ch === ")") depth--;
      else if (
        depth === 0 &&
        expr.slice(i, i + target.length).toLowerCase() === target
      ) {
        parts.push(expr.slice(start, i).trim());
        start = i + target.length;
        i += target.length - 1;
      }
    }
  }
  parts.push(expr.slice(start).trim());
  return parts;
}

function stripOuterParens(expr: string): string {
  let s = expr.trim();
  while (s.startsWith("(") && s.endsWith(")")) {
    let depth = 0;
    let wrapsAll = true;
    let inSingle = false;
    let inDouble = false;
    for (let i = 0; i < s.length; i++) {
      const ch = s[i];
      if (ch === "'" && !inDouble) inSingle = !inSingle;
      else if (ch === '"' && !inSingle) inDouble = !inDouble;
      else if (!inSingle && !inDouble) {
        if (ch === "(") depth++;
        else if (ch === ")") depth--;
        if (depth === 0 && i < s.length - 1) {
          wrapsAll = false;
          break;
        }
      }
    }
    if (wrapsAll) s = s.slice(1, -1).trim();
    else break;
  }
  return s;
}

function evalPredicate(
  rawSql: string,
  params: unknown[],
  ctx: Record<string, Row | null>,
): boolean {
  const expr = stripOuterParens(rawSql);
  if (!expr || expr === "true") return true;
  if (expr === "false" || expr === "1 = 0") return false;

  const orParts = splitTopLevel(expr, "or");
  if (orParts.length > 1) {
    return orParts.some((p) => evalPredicate(p, params, ctx));
  }

  const andParts = splitTopLevel(expr, "and");
  if (andParts.length > 1) {
    return andParts.every((p) => evalPredicate(p, params, ctx));
  }

  // "table"."col" = "other_table"."other_col"
  const joinMatch = expr.match(/^"([^"]+)"\."([^"]+)"\s*=\s*"([^"]+)"\."([^"]+)"$/);
  if (joinMatch) {
    const [, t1, c1, t2, c2] = joinMatch;
    return getColValue(ctx, t1, c1) === getColValue(ctx, t2, c2);
  }

  // "table"."col" = $1
  const eqParamMatch = expr.match(/^"([^"]+)"\."([^"]+)"\s*=\s*\$(\d+)$/);
  if (eqParamMatch) {
    const [, t, c, idx] = eqParamMatch;
    return getColValue(ctx, t, c) === params[Number(idx) - 1];
  }

  // "table"."col" = true / false / 'lit' / num
  const eqLitMatch = expr.match(/^"([^"]+)"\."([^"]+)"\s*=\s*(true|false|'[^']*'|-?\d+)$/i);
  if (eqLitMatch) {
    const [, t, c, rawVal] = eqLitMatch;
    let val: any = rawVal;
    if (rawVal.toLowerCase() === "true") val = true;
    else if (rawVal.toLowerCase() === "false") val = false;
    else if (rawVal.startsWith("'")) val = rawVal.slice(1, -1);
    else val = Number(rawVal);
    return getColValue(ctx, t, c) === val;
  }

  // "table"."col" is null / is not null
  const nullMatch = expr.match(/^"([^"]+)"\."([^"]+)"\s+is\s+(not\s+)?null$/i);
  if (nullMatch) {
    const [, t, c, notKw] = nullMatch;
    const v = getColValue(ctx, t, c);
    return notKw ? v != null : v == null;
  }

  // "table"."col" in ($1, $2, ...)
  const inMatch = expr.match(/^"([^"]+)"\."([^"]+)"\s+in\s*\(([^)]+)\)$/i);
  if (inMatch) {
    const [, t, c, listStr] = inMatch;
    const cur = getColValue(ctx, t, c);
    const vals = listStr.split(",").map((tok) => {
      const m = tok.trim().match(/^\$(\d+)$/);
      if (m) return params[Number(m[1]) - 1];
      const s = tok.trim();
      return s.startsWith("'") ? s.slice(1, -1) : s;
    });
    return vals.includes(cur);
  }

  const compareMatch = expr.match(
    /^"([^"]+)"\."([^"]+)"\s*(>=|<=|>|<)\s*\$(\d+)$/i,
  );
  if (compareMatch) {
    const [, table, column, operator, index] = compareMatch;
    let current = getColValue(ctx, table, column);
    let expected = params[Number(index) - 1];
    if (current instanceof Date && typeof expected === "string") {
      current = current.toISOString().slice(0, 10);
    }
    if (typeof current === "number") expected = Number(expected);
    if (current == null || expected == null) return false;
    if (operator === ">=") return current >= expected;
    if (operator === "<=") return current <= expected;
    if (operator === ">") return current > expected;
    return current < expected;
  }

  const ilikeMatch = expr.match(
    /^"([^"]+)"\."([^"]+)"\s+ilike\s+\$(\d+)$/i,
  );
  if (ilikeMatch) {
    const [, table, column, index] = ilikeMatch;
    const pattern = String(params[Number(index) - 1] ?? "");
    let regex = "^";
    for (let i = 0; i < pattern.length; i++) {
      const char = pattern[i];
      if (char === "\\" && i + 1 < pattern.length) {
        regex += pattern[++i].replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      } else if (char === "%") {
        regex += ".*";
      } else if (char === "_") {
        regex += ".";
      } else {
        regex += char.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      }
    }
    return new RegExp(`${regex}$`, "i").test(
      String(getColValue(ctx, table, column) ?? ""),
    );
  }

  return true;
}

function compareValues(a: any, b: any, descOrder: boolean): number {
  if (a === b) return 0;
  if (a == null) return descOrder ? 1 : -1;
  if (b == null) return descOrder ? -1 : 1;
  const av = a instanceof Date ? a.getTime() : a;
  const bv = b instanceof Date ? b.getTime() : b;
  const cmp = av < bv ? -1 : av > bv ? 1 : 0;
  return descOrder ? -cmp : cmp;
}

interface ActorContext {
  id: string | null;
  email: string | null;
}

function recordAudit(
  store: MockStore,
  actor: ActorContext,
  entity: string,
  entityId: string,
  action: "INSERT" | "UPDATE" | "DELETE",
  oldRow: Row | null,
  newRow: Row | null,
) {
  const tracked = ["parts", "part_translations", "survey_reports", "report_items", "users", "branches", "app_settings"];
  if (!tracked.includes(entity)) return;

  const sanitize = (r: Row | null) => {
    if (!r) return null;
    const copy = { ...r };
    if (entity === "users") delete copy.passwordHash;
    delete copy.updatedAt;
    delete copy.searchText;
    return copy;
  };

  const sOld = sanitize(oldRow);
  const sNew = sanitize(newRow);

  let diff: Record<string, { from: unknown; to: unknown }> | null = null;
  if (action === "UPDATE" && sOld && sNew) {
    diff = {};
    for (const k of new Set([...Object.keys(sOld), ...Object.keys(sNew)])) {
      const a = JSON.stringify(sOld[k] ?? null);
      const b = JSON.stringify(sNew[k] ?? null);
      if (a !== b) {
        diff[k] = { from: sOld[k] ?? null, to: sNew[k] ?? null };
      }
    }
    if (Object.keys(diff).length === 0) return;
  }

  store.audit_log.push({
    id: store.seq.auditId++,
    at: new Date(),
    actorId: actor.id,
    actorEmail: actor.email,
    entity,
    entityId,
    action,
    changes: action === "UPDATE" ? { old: sOld, new: sNew } : (sNew ?? sOld),
    diff,
    rowPk: { id: entityId },
    requestId: null,
  });
}

function createDbInstance(store: MockStore, actor: ActorContext) {
  const api: any = {
    select(fields?: Record<string, any>) {
      const state: {
        fromTable?: any;
        joins: Array<{ table: any; on: any }>;
        whereExpr?: any;
        groupByCols: any[];
        orderByExprs: any[];
        limitNum?: number;
      } = { joins: [], groupByCols: [], orderByExprs: [] };

      const builder: any = {
        from(table: any) {
          state.fromTable = table;
          return builder;
        },
        leftJoin(table: any, on: any) {
          state.joins.push({ table, on });
          return builder;
        },
        innerJoin(table: any, on: any) {
          state.joins.push({ table, on });
          return builder;
        },
        where(expr: any) {
          state.whereExpr = expr;
          return builder;
        },
        groupBy(...cols: any[]) {
          state.groupByCols.push(...cols);
          return builder;
        },
        orderBy(...exprs: any[]) {
          state.orderByExprs.push(...exprs);
          return builder;
        },
        limit(n: number) {
          state.limitNum = n;
          return builder;
        },
        async execute() {
          const primaryName = resolveTableName(state.fromTable);
          const primaryRows = getRowsForTable(store, primaryName);

          // Build contexts with joins
          let contexts: Array<Record<string, Row | null>> = primaryRows.map((r) => ({
            [primaryName]: r,
          }));

          for (const j of state.joins) {
            const jName = resolveTableName(j.table);
            const jRows = getRowsForTable(store, jName);
            const onQuery = j.on ? dialect.sqlToQuery(j.on.getSQL ? j.on.getSQL() : j.on) : null;
            const expanded: Array<Record<string, Row | null>> = [];

            for (const ctx of contexts) {
              const matches = jRows.filter((jr) => {
                if (!onQuery) return true;
                return evalPredicate(onQuery.sql, onQuery.params, { ...ctx, [jName]: jr });
              });
              if (matches.length === 0) {
                expanded.push({ ...ctx, [jName]: null });
              } else {
                for (const m of matches) {
                  expanded.push({ ...ctx, [jName]: m });
                }
              }
            }
            contexts = expanded;
          }

          if (state.whereExpr) {
            const wq = dialect.sqlToQuery(
              state.whereExpr.getSQL ? state.whereExpr.getSQL() : state.whereExpr,
            );
            contexts = contexts.filter((ctx) => evalPredicate(wq.sql, wq.params, ctx));
          }

          // Special aggregate: nextPos (coalesce(max(position), 0) + 1)
          if (fields && "nextPos" in fields && state.groupByCols.length === 0) {
            let maxPos = 0;
            for (const ctx of contexts) {
              const pos = Number(ctx[primaryName]?.position ?? 0);
              if (pos > maxPos) maxPos = pos;
            }
            return [{ nextPos: maxPos + 1 }];
          }

          // Special aggregate: listPartsAdmin with groupBy(parts.id)
          if (state.groupByCols.length > 0 && primaryName === "parts") {
            const grouped = new Map<string, { part: Row; translations: Row[] }>();
            for (const ctx of contexts) {
              const p = ctx.parts;
              if (!p) continue;
              let entry = grouped.get(p.id);
              if (!entry) {
                entry = { part: p, translations: [] };
                grouped.set(p.id, entry);
              }
              if (ctx.part_translations) entry.translations.push(ctx.part_translations);
            }
            let out = Array.from(grouped.values()).map(({ part, translations }) => ({
              id: part.id,
              usageCount: part.usageCount,
              source: part.source,
              en: translations.find((t) => t.lang === "en")?.name ?? null,
              am: translations.find((t) => t.lang === "am")?.name ?? null,
            }));
            out.sort((a, b) => b.usageCount - a.usageCount);
            if (typeof state.limitNum === "number") out = out.slice(0, state.limitNum);
            return out;
          }

          // Order contexts
          if (state.orderByExprs.length > 0) {
            const specs = state.orderByExprs.map((ex) => {
              const q = dialect.sqlToQuery(ex.getSQL ? ex.getSQL() : ex);
              const descOrder = /\bdesc$/i.test(q.sql.trim());
              const m = q.sql.match(/"([^"]+)"\."([^"]+)"/);
              return {
                tableName: m?.[1] ?? primaryName,
                colName: m?.[2] ?? "",
                descOrder,
              };
            });

            contexts.sort((ca, cb) => {
              for (const s of specs) {
                const va = getColValue(ca, s.tableName, s.colName);
                const vb = getColValue(cb, s.tableName, s.colName);
                const c = compareValues(va, vb, s.descOrder);
                if (c !== 0) return c;
              }
              return 0;
            });
          }

          if (typeof state.limitNum === "number") {
            contexts = contexts.slice(0, state.limitNum);
          }

          // Project fields
          return contexts.map((ctx) => {
            if (!fields) return { ...(ctx[primaryName] ?? {}) };
            const out: Row = {};
            for (const [alias, sel] of Object.entries(fields)) {
              if (isTableObj(sel)) {
                const tName = resolveTableName(sel);
                out[alias] = ctx[tName] ? { ...ctx[tName] } : null;
              } else if (isColumnObj(sel)) {
                const tName = resolveTableName((sel as any).table);
                out[alias] = getColValue(ctx, tName, (sel as any).name) ?? null;
              }
            }
            return out;
          });
        },
        then(resolve: any, reject: any) {
          return builder.execute().then(resolve, reject);
        },
      };

      return builder;
    },

    insert(table: any) {
      const tableName = resolveTableName(table);
      let rowsToInsert: Row[] = [];
      let conflictOpts: { target?: any; set?: Record<string, any> } | null = null;
      let doNothing = false;
      let returningFields: Record<string, any> | true | null = null;

      const builder: any = {
        values(vals: Row | Row[]) {
          rowsToInsert = Array.isArray(vals) ? vals : [vals];
          return builder;
        },
        onConflictDoNothing() {
          doNothing = true;
          return builder;
        },
        onConflictDoUpdate(opts: { target?: any; set?: Record<string, any> }) {
          conflictOpts = opts;
          return builder;
        },
        returning(fields?: Record<string, any>) {
          returningFields = fields ?? true;
          return builder;
        },
        async execute() {
          const tableRows = getRowsForTable(store, tableName);
          const now = new Date();
          const insertedOrUpdated: Row[] = [];

          for (const raw of rowsToInsert) {
            const row = { ...raw };

            // Check conflicts
            let conflictRow: Row | undefined;
            if (tableName === "part_translations" && row.partId && row.lang) {
              conflictRow = tableRows.find(
                (r) => r.partId === row.partId && r.lang === row.lang,
              );
            } else if (tableName === "branches" && row.code) {
              conflictRow = tableRows.find((r) => r.code === row.code);
            } else if (tableName === "languages" && row.code) {
              conflictRow = tableRows.find((r) => r.code === row.code);
            } else if (tableName === "users" && (row.username || row.email)) {
              conflictRow = tableRows.find(
                (r) => r.username === row.username || r.email === row.email,
              );
            } else if (tableName === "app_settings" && row.key) {
              conflictRow = tableRows.find((r) => r.key === row.key);
            }

            if (conflictRow) {
              if (doNothing) continue;
              if (conflictOpts?.set) {
                const oldCopy = { ...conflictRow };
                for (const [k, v] of Object.entries(conflictOpts.set)) {
                  if (v && typeof v === "object" && "queryChunks" in v) {
                    conflictRow[k] = row[k] ?? conflictRow[k];
                  } else {
                    conflictRow[k] = v;
                  }
                }
                if (tableName === "part_translations" && conflictRow.name) {
                  conflictRow.nameNorm = String(conflictRow.name).toLowerCase();
                }
                if ("updatedAt" in conflictRow) {
                  conflictRow.updatedAt = now;
                }
                recordAudit(
                  store,
                  actor,
                  tableName,
                  String(conflictRow.id ?? conflictRow.key ?? conflictRow.code ?? ""),
                  "UPDATE",
                  oldCopy,
                  conflictRow,
                );
                insertedOrUpdated.push(conflictRow);
                continue;
              }
            }

            // Defaults per table
            if (tableName === "branches") {
              row.id = row.id ?? store.seq.branchId++;
              row.isActive = row.isActive ?? true;
              row.createdAt = row.createdAt ?? now;
            } else if (tableName === "part_translations") {
              row.id = row.id ?? store.seq.translationId++;
              row.nameNorm = String(row.name ?? "").toLowerCase();
            } else if (tableName === "audit_log") {
              row.id = row.id ?? store.seq.auditId++;
              row.at = row.at ?? now;
              row.actorId = row.actorId ?? actor.id;
              row.actorEmail = row.actorEmail ?? actor.email;
            } else if (tableName === "parts") {
              row.id = row.id ?? randomUUID();
              row.source = row.source ?? "admin";
              row.isActive = row.isActive ?? true;
              row.usageCount = row.usageCount ?? 0;
              row.searchText = row.searchText ?? "";
              row.createdAt = row.createdAt ?? now;
              row.updatedAt = row.updatedAt ?? now;
            } else if (tableName === "survey_reports") {
              row.id = row.id ?? randomUUID();
              row.status = row.status ?? "draft";
              row.reportNo = row.reportNo ?? null;
              row.claimRef = row.claimRef ?? null;
              row.coverage = row.coverage ?? null;
              row.reportDate = row.reportDate ?? now.toISOString().slice(0, 10);
              row.vehicleType = row.vehicleType ?? null;
              row.plateNo = row.plateNo ?? null;
              row.manufactureYear = row.manufactureYear ?? null;
              row.engineNo = row.engineNo ?? null;
              row.chassisNo = row.chassisNo ?? null;
              row.model = row.model ?? null;
              row.printLang = row.printLang ?? "am";
              row.remarks = row.remarks ?? null;
              row.revisionOf = row.revisionOf ?? null;
              row.revisionNo = row.revisionNo ?? 0;
              row.version = row.version ?? 1;
              row.finalizedAt = row.finalizedAt ?? null;
              row.finalizedBy = row.finalizedBy ?? null;
              row.voidReason = row.voidReason ?? null;
              row.createdAt = row.createdAt ?? now;
              row.updatedAt = row.updatedAt ?? now;
            } else if (tableName === "report_items") {
              row.id = row.id ?? randomUUID();
              row.partId = row.partId ?? null;
              row.isRecovery = row.isRecovery ?? false;
              row.condition = row.condition ?? null;
              row.origin = row.origin ?? null;
              row.quantity = row.quantity ?? 1;
              row.remark = row.remark ?? null;
              row.createdAt = row.createdAt ?? now;
            } else if (tableName === "report_revisions") {
              row.id = row.id ?? randomUUID();
              row.reopenedAt = row.reopenedAt ?? now;
            } else if (tableName === "report_photos") {
              row.id = row.id ?? randomUUID();
              row.category = row.category ?? "damage";
              row.caption = row.caption ?? null;
              row.createdAt = row.createdAt ?? now;
            } else if (tableName === "users") {
              row.id = row.id ?? randomUUID();
              row.phone = row.phone ?? null;
              row.role = row.role ?? "surveyor";
              row.branchScope = row.branchScope ?? "all";
              row.preferredLang = row.preferredLang ?? "am";
              row.isActive = row.isActive ?? true;
              row.mustChangePassword = row.mustChangePassword ?? false;
              row.tokenVersion = row.tokenVersion ?? 0;
              row.lastLoginAt = row.lastLoginAt ?? null;
              row.createdAt = row.createdAt ?? now;
            } else if (tableName === "app_settings") {
              row.updatedAt = row.updatedAt ?? now;
            }

            tableRows.push(row);
            recordAudit(
              store,
              actor,
              tableName,
              String(row.id ?? row.key ?? row.code ?? ""),
              "INSERT",
              null,
              row,
            );
            insertedOrUpdated.push(row);
          }

          if (!returningFields) return [];
          if (returningFields === true) return insertedOrUpdated.map((r) => ({ ...r }));
          return insertedOrUpdated.map((r) => {
            const proj: Row = {};
            for (const [alias, col] of Object.entries(returningFields as Record<string, any>)) {
              const colName = col?.name;
              const jsKey = COL_TO_JS[tableName]?.[colName] ?? colName ?? alias;
              proj[alias] = r[jsKey];
            }
            return proj;
          });
        },
        then(resolve: any, reject: any) {
          return builder.execute().then(resolve, reject);
        },
      };

      return builder;
    },

    update(table: any) {
      const tableName = resolveTableName(table);
      let patch: Record<string, any> = {};
      let whereExpr: any = null;
      let returningFields: Record<string, any> | true | null = null;

      const builder: any = {
        set(vals: Record<string, any>) {
          patch = vals;
          return builder;
        },
        where(expr: any) {
          whereExpr = expr;
          return builder;
        },
        returning(fields?: Record<string, any>) {
          returningFields = fields ?? true;
          return builder;
        },
        async execute() {
          const tableRows = getRowsForTable(store, tableName);
          const wq = whereExpr
            ? dialect.sqlToQuery(whereExpr.getSQL ? whereExpr.getSQL() : whereExpr)
            : null;
          const now = new Date();
          const updatedRows: Row[] = [];

          for (const row of tableRows) {
            if (wq && !evalPredicate(wq.sql, wq.params, { [tableName]: row })) continue;
            const oldCopy = { ...row };
            for (const [k, v] of Object.entries(patch)) {
              if (v !== undefined) row[k] = v;
            }
            if ("updatedAt" in row) row.updatedAt = now;
            recordAudit(
              store,
              actor,
              tableName,
              String(row.id ?? row.code ?? ""),
              "UPDATE",
              oldCopy,
              row,
            );
            updatedRows.push(row);
          }

          if (!returningFields) return [];
          if (returningFields === true) return updatedRows.map((r) => ({ ...r }));
          return updatedRows.map((r) => {
            const proj: Row = {};
            for (const [alias, col] of Object.entries(returningFields as Record<string, any>)) {
              const colName = col?.name;
              const jsKey = COL_TO_JS[tableName]?.[colName] ?? colName ?? alias;
              proj[alias] = r[jsKey];
            }
            return proj;
          });
        },
        then(resolve: any, reject: any) {
          return builder.execute().then(resolve, reject);
        },
      };

      return builder;
    },

    delete(table: any) {
      const tableName = resolveTableName(table);
      let whereExpr: any = null;

      const builder: any = {
        where(expr: any) {
          whereExpr = expr;
          return builder;
        },
        async execute() {
          const tableRows = getRowsForTable(store, tableName);
          const wq = whereExpr
            ? dialect.sqlToQuery(whereExpr.getSQL ? whereExpr.getSQL() : whereExpr)
            : null;

          const kept: Row[] = [];
          for (const row of tableRows) {
            const match = !wq || evalPredicate(wq.sql, wq.params, { [tableName]: row });
            if (match) {
              recordAudit(
                store,
                actor,
                tableName,
                String(row.id ?? row.code ?? ""),
                "DELETE",
                row,
                null,
              );
            } else {
              kept.push(row);
            }
          }
          (store as any)[tableName] = kept;
          return [];
        },
        then(resolve: any, reject: any) {
          return builder.execute().then(resolve, reject);
        },
      };

      return builder;
    },

    async transaction<T>(fn: (tx: any) => Promise<T>): Promise<T> {
      const txActor: ActorContext = { id: actor.id, email: actor.email };
      const tx = createDbInstance(store, txActor);
      return fn(tx);
    },

    async execute(sqlExpr: SQL) {
      const { sql: rawSql, params } = dialect.sqlToQuery(sqlExpr);
      const qLower = rawSql.trim().toLowerCase();

      // 1. Audit context set_config
      if (qLower.includes("set_config('app.user_id'")) {
        actor.id = params[0] ? String(params[0]) : null;
        return { rows: [] };
      }
      if (qLower.includes("set_config('app.user_email'")) {
        actor.email = params[0] ? String(params[0]) : null;
        return { rows: [] };
      }

      // 2. Finalize report stored procedure
      if (qLower.includes("finalize_report(")) {
        const reportId = String(params[0]);
        const userId = String(params[1]);
        const report = store.survey_reports.find((r) => r.id === reportId);
        if (!report) throw new Error("Report not found");
        if (report.status !== "draft") throw new Error("Report is not draft");

        const now = new Date();
        if (!report.reportNo) {
          const year = now.getFullYear();
          const branch = store.branches.find((b) => b.id === report.branchId);
          const branchCode = branch?.code ?? "HQ";
          let counter = store.report_counters.find(
            (c) => c.branchId === report.branchId && c.year === year,
          );
          if (!counter) {
            counter = { branchId: report.branchId, year, lastNo: 0 };
            store.report_counters.push(counter);
          }
          counter.lastNo += 1;
          report.reportNo = `${branchCode}-${year}-${String(counter.lastNo).padStart(4, "0")}`;
        }

        const oldCopy = { ...report };
        report.status = "finalized";
        report.finalizedAt = now;
        report.finalizedBy = userId;
        report.updatedAt = now;
        recordAudit(store, actor, "survey_reports", report.id, "UPDATE", oldCopy, report);

        // Increment usage count for referenced parts
        const usedPartIds = new Set(
          store.report_items
            .filter((it) => it.reportId === reportId && it.partId)
            .map((it) => it.partId as string),
        );
        for (const pid of usedPartIds) {
          const p = store.parts.find((x) => x.id === pid);
          if (p) p.usageCount += 1;
        }
        return { rows: [] };
      }

      // 3. search_parts(q, limit)
      if (qLower.includes("from search_parts(")) {
        const query = String(params[0] ?? "").trim().toLowerCase();
        const limit = Math.min(100, Number(params[1] ?? 40));
        if (!query) return { rows: [] };

        const tokens = query.split(/\s+/).filter(Boolean);
        const matches: Array<{ part_id: string; names: Record<string, string>; usage_count: number; score: number }> = [];

        for (const p of store.parts) {
          if (!p.isActive) continue;
          const trs = store.part_translations.filter((t) => t.partId === p.id);
          const en = trs.find((t) => t.lang === "en")?.name ?? "";
          const am = trs.find((t) => t.lang === "am")?.name ?? "";
          const hay = `${en} ${am} ${p.code ?? ""}`.toLowerCase();
          if (!tokens.every((tok) => hay.includes(tok))) continue;

          const starts = en.toLowerCase().startsWith(query) || am.toLowerCase().startsWith(query) ? 100 : 0;
          matches.push({
            part_id: p.id,
            names: { ...(en ? { en } : {}), ...(am ? { am } : {}) },
            usage_count: p.usageCount,
            score: starts + p.usageCount,
          });
        }

        matches.sort((a, b) => b.score - a.score);
        return {
          rows: matches.slice(0, limit).map(({ part_id, names, usage_count }) => ({
            part_id,
            names,
            usage_count,
          })),
        };
      }

      // 4. v_custom_items_unmatched
      if (qLower.includes("v_custom_items_unmatched")) {
        const knownNames = new Set(
          store.part_translations
            .map((pt) => String(pt.nameNorm ?? pt.name ?? "").trim().toLowerCase())
            .filter(Boolean),
        );
        const reportById = new Map(store.survey_reports.map((r) => [r.id, r]));
        const userById = new Map(store.users.map((u) => [u.id, u]));
        const grouped = new Map<
          string,
          {
            en: string | null;
            am: string | null;
            times_used: number;
            date_added: string | null;
            last_used: string | null;
            surveyor_name: string | null;
          }
        >();
        for (const it of store.report_items) {
          if (it.partId) continue;
          const en = it.names?.en ? String(it.names.en).trim() || null : null;
          const am = it.names?.am ? String(it.names.am).trim() || null : null;
          if (!en && !am) continue;
          const lookupName = (en || am || "").toLowerCase();
          if (knownNames.has(lookupName)) continue;

          const report = reportById.get(it.reportId);
          const surveyor = report ? userById.get(report.surveyorId) : undefined;
          const surveyorName = surveyor?.fullName ? String(surveyor.fullName) : null;
          const key = `${en ?? ""}::${am ?? ""}`;
          const prev = grouped.get(key);
          const ts = it.createdAt instanceof Date ? it.createdAt.toISOString() : String(it.createdAt ?? "");
          if (!prev) {
            grouped.set(key, {
              en,
              am,
              times_used: 1,
              date_added: ts || null,
              last_used: ts || null,
              surveyor_name: surveyorName,
            });
          } else {
            prev.times_used += 1;
            if (ts && (!prev.date_added || ts < prev.date_added)) {
              prev.date_added = ts;
              if (surveyorName) prev.surveyor_name = surveyorName;
            }
            if (ts && (!prev.last_used || ts > prev.last_used)) {
              prev.last_used = ts;
            }
            if (!prev.surveyor_name && surveyorName) {
              prev.surveyor_name = surveyorName;
            }
          }
        }
        const sorted = Array.from(grouped.values()).sort(
          (a, b) => b.times_used - a.times_used || (b.last_used ?? "").localeCompare(a.last_used ?? ""),
        );
        return { rows: sorted.slice(0, 500) };
      }

      // 50. monthly_branch_report_stats (single GROUP BY aggregate query)
      if (qLower.includes("monthly_branch_report_stats")) {
        const fromDate = String(params[0] ?? "").slice(0, 10);
        const toDate = String(params[1] ?? "").slice(0, 10);
        const grouped = new Map<
          string,
          { branch_id: number; status: string; all_count: number; month_count: number }
        >();
        for (const r of store.survey_reports) {
          const status = String(r.status ?? "draft");
          const key = `${r.branchId}::${status}`;
          let entry = grouped.get(key);
          if (!entry) {
            entry = {
              branch_id: Number(r.branchId),
              status,
              all_count: 0,
              month_count: 0,
            };
            grouped.set(key, entry);
          }
          entry.all_count += 1;
          const rDate =
            r.reportDate instanceof Date
              ? r.reportDate.toISOString().slice(0, 10)
              : String(r.reportDate ?? "").slice(0, 10);
          if ((!fromDate || rDate >= fromDate) && (!toDate || rDate <= toDate)) {
            entry.month_count += 1;
          }
        }
        return { rows: Array.from(grouped.values()) };
      }

      // 5a. getBranchReportsCountThisMonth (aggregate)
      if (qLower.includes("group by b.id, b.code, b.names")) {
        const fromDate = String(params[0] ?? "");
        const toDate = String(params[1] ?? "");
        const counts = new Map<number, { draft: number; finalized: number; void: number }>();
        for (const r of store.survey_reports) {
          const rDate =
            r.reportDate instanceof Date
              ? r.reportDate.toISOString().slice(0, 10)
              : String(r.reportDate ?? "").slice(0, 10);
          if (fromDate && rDate < fromDate) continue;
          if (toDate && rDate > toDate) continue;
          const entry = counts.get(r.branchId) ?? { draft: 0, finalized: 0, void: 0 };
          if (r.status === "finalized") entry.finalized++;
          else if (r.status === "draft") entry.draft++;
          else if (r.status === "void") entry.void++;
          counts.set(r.branchId, entry);
        }
        const rows = store.branches
          .filter((b) => b.isActive || (counts.get(b.id)?.draft ?? 0) + (counts.get(b.id)?.finalized ?? 0) + (counts.get(b.id)?.void ?? 0) > 0)
          .map((b) => {
            const c = counts.get(b.id) ?? { draft: 0, finalized: 0, void: 0 };
            const total = c.draft + c.finalized + c.void;
            return {
              branch_id: b.id,
              branch_code: b.code,
              branch_names: b.names,
              is_active: Boolean(b.isActive),
              total_reports: total,
              draft_count: c.draft,
              finalized_count: c.finalized,
              void_count: c.void,
            };
          })
          .sort((a, b) => b.total_reports - a.total_reports || a.branch_code.localeCompare(b.branch_code));
        return { rows };
      }

      // 4a. listBranchesAdmin SQL aggregation
      if (qLower.includes("branches_admin_counts")) {
        const userCounts = new Map<number, number>();
        for (const u of store.users) {
          if (u.branchId != null) {
            userCounts.set(u.branchId, (userCounts.get(u.branchId) ?? 0) + 1);
          }
        }
        const reportCounts = new Map<number, number>();
        for (const r of store.survey_reports) {
          if (r.branchId != null) {
            reportCounts.set(r.branchId, (reportCounts.get(r.branchId) ?? 0) + 1);
          }
        }
        const rows = [...store.branches]
          .sort((a, b) => String(a.code).localeCompare(String(b.code)))
          .map((b) => ({
            id: b.id,
            code: b.code,
            names: b.names,
            is_active: Boolean(b.isActive),
            user_count: userCounts.get(b.id) ?? 0,
            report_count: reportCounts.get(b.id) ?? 0,
          }));
        return { rows };
      }

      // 4b. duplicate_vehicle_check
      if (qLower.includes("duplicate_vehicle_check")) {
        const excludeId = String(params[0] ?? "");
        const plate = String(params[1] ?? "").trim().toUpperCase();
        const chassis = String(params[2] ?? "").trim().toUpperCase();
        const claim = String(params[3] ?? "").trim().toUpperCase();
        const cutoff = Date.now() - 90 * 24 * 60 * 60 * 1000;

        const matches = store.survey_reports
          .filter((r) => {
            if (r.id === excludeId || r.status === "void") return false;
            const createdMs = new Date(r.createdAt).getTime();
            if (Number.isFinite(createdMs) && createdMs < cutoff) return false;
            const pMatch = plate && (r.plateNo ?? "").trim().toUpperCase() === plate;
            const cMatch = chassis && (r.chassisNo ?? "").trim().toUpperCase() === chassis;
            const clMatch = claim && (r.claimRef ?? "").trim().toUpperCase() === claim;
            return Boolean(pMatch || cMatch || clMatch);
          })
          .sort((a, b) => compareValues(a.createdAt, b.createdAt, true))
          .slice(0, 5)
          .map((r) => {
            const b = store.branches.find((x) => x.id === r.branchId);
            return {
              id: r.id,
              report_no: r.reportNo,
              status: r.status,
              report_date: r.reportDate,
              plate_no: r.plateNo,
              chassis_no: r.chassisNo,
              claim_ref: r.claimRef,
              branch_code: b?.code ?? "HQ",
            };
          });
        return { rows: matches };
      }

      // 4c. survey_sla_stats
      if (qLower.includes("survey_sla_stats")) {
        const finalized = store.survey_reports.filter((r) => r.status === "finalized" && r.finalizedAt);
        let totalHours = 0;
        let reopenedCount = 0;
        for (const r of finalized) {
          const diffMs = Math.max(0, new Date(r.finalizedAt).getTime() - new Date(r.createdAt).getTime());
          totalHours += diffMs / 3_600_000;
          if (Number(r.revisionNo ?? 0) > 0) reopenedCount++;
        }
        const totalReports = store.survey_reports.length;
        const avgTurnaroundHours = finalized.length > 0 ? Number((totalHours / finalized.length).toFixed(1)) : 0;
        const reopenRatePct = finalized.length > 0 ? Number(((reopenedCount / finalized.length) * 100).toFixed(1)) : 0;

        const partCounts = new Map<string, { nameEn: string; nameAm: string; count: number }>();
        for (const it of store.report_items) {
          if (it.action !== "replace") continue;
          const en = it.names?.en ? String(it.names.en) : "";
          const am = it.names?.am ? String(it.names.am) : "";
          const key = (en || am).toLowerCase();
          if (!key) continue;
          const cur = partCounts.get(key) ?? { nameEn: en || am, nameAm: am || en, count: 0 };
          cur.count += Number(it.quantity ?? 1);
          partCounts.set(key, cur);
        }
        const topParts = Array.from(partCounts.values())
          .sort((a, b) => b.count - a.count)
          .slice(0, 5);

        return {
          rows: [
            {
              total_reports: totalReports,
              finalized_count: finalized.length,
              avg_turnaround_hours: avgTurnaroundHours,
              reopened_count: reopenedCount,
              reopen_rate_pct: reopenRatePct,
              top_parts: topParts,
            },
          ],
        };
      }

      // 4d. merge_custom_part
      if (qLower.includes("merge_custom_part")) {
        const targetPartId = String(params[0] ?? "");
        const en = String(params[1] ?? "").trim();
        const am = String(params[2] ?? "").trim();
        let linked = 0;
        for (const it of store.report_items) {
          if (it.partId) continue;
          const itEn = it.names?.en ? String(it.names.en).trim() : "";
          const itAm = it.names?.am ? String(it.names.am).trim() : "";
          const enMatches = !en || itEn.toLowerCase() === en.toLowerCase();
          const amMatches = !am || itAm.toLowerCase() === am.toLowerCase();
          if (enMatches && amMatches && (itEn || itAm)) {
            it.partId = targetPartId;
            linked++;
          }
        }
        if (linked > 0) {
          const targetPart = store.parts.find((p) => p.id === targetPartId);
          if (targetPart) {
            targetPart.usageCount = Number(targetPart.usageCount ?? 0) + linked;
          }
        }
        return { rows: [{ linked }] };
      }

      // 4e. find_part_by_norm
      if (qLower.includes("find_part_by_norm")) {
        const cleanEn = String(params[0] ?? "").trim().toLowerCase();
        const cleanAm = String(params[2] ?? "").trim().toLowerCase();
        const onlyActive = qLower.includes("p.is_active = true");
        const activeIds = onlyActive
          ? new Set(store.parts.filter((p) => p.isActive === true).map((p) => p.id))
          : null;
        const match = store.part_translations.find((t) => {
          if (activeIds && !activeIds.has(t.partId)) return false;
          const norm = String(t.nameNorm ?? t.name ?? "").trim().toLowerCase();
          return (cleanEn && norm === cleanEn) || (cleanAm && norm === cleanAm);
        });
        return { rows: match ? [{ part_id: match.partId }] : [] };
      }

      // 4f. link_custom_part_items
      if (qLower.includes("link_custom_part_items")) {
        const partId = String(params[0] ?? "");
        const cleanEn = String(params[1] ?? "").trim();
        const cleanAm = String(params[2] ?? "").trim();
        let linked = 0;
        for (const it of store.report_items) {
          if (it.partId) continue;
          const itEn = it.names?.en ? String(it.names.en).trim() : "";
          const itAm = it.names?.am ? String(it.names.am).trim() : "";
          if (itEn === cleanEn && itAm === cleanAm) {
            const oldCopy = { ...it };
            it.partId = partId;
            recordAudit(store, actor, "report_items", String(it.id), "UPDATE", oldCopy, it);
            linked++;
          }
        }
        if (linked > 0) {
          const p = store.parts.find((x) => x.id === partId);
          if (p) {
            p.usageCount = Number(p.usageCount ?? 0) + linked;
            p.updatedAt = new Date();
          }
        }
        return { rows: [{ linked }] };
      }

      // 4g. count_custom_part_uses
      if (qLower.includes("count_custom_part_uses")) {
        const cleanEn = String(params[0] ?? "").trim();
        const cleanAm = String(params[1] ?? "").trim();
        let cnt = 0;
        for (const it of store.report_items) {
          if (it.partId) continue;
          const itEn = it.names?.en ? String(it.names.en).trim() : "";
          const itAm = it.names?.am ? String(it.names.am).trim() : "";
          if (itEn === cleanEn && itAm === cleanAm) cnt++;
        }
        return { rows: [{ cnt }] };
      }

      // 4h. qualifying_custom_parts
      if (qLower.includes("qualifying_custom_parts")) {
        const threshold = Math.max(1, Number(params[0] ?? 3));
        const grouped = new Map<string, { en: string | null; am: string | null; times_used: number }>();
        for (const it of store.report_items) {
          if (it.partId) continue;
          const en = it.names?.en ? String(it.names.en).trim() || null : null;
          const am = it.names?.am ? String(it.names.am).trim() || null : null;
          if (!en && !am) continue;
          const key = `${en ?? ""}::${am ?? ""}`;
          const prev = grouped.get(key);
          if (!prev) grouped.set(key, { en, am, times_used: 1 });
          else prev.times_used += 1;
        }
        const rows = Array.from(grouped.values())
          .filter((g) => g.times_used >= threshold)
          .sort((a, b) => b.times_used - a.times_used);
        return { rows };
      }

      // 5. listReportsPaged (rows or count)
      if (qLower.includes("from survey_reports r")) {
        let filtered = [...store.survey_reports];
        let pIdx = 0;

        if (qLower.includes("upper(r.plate_no) like")) {
          const needle = String(params[pIdx++] ?? "").replace(/%/g, "").toUpperCase();
          filtered = filtered.filter((r) => (r.plateNo ?? "").toUpperCase().includes(needle));
        }
        if (qLower.includes("upper(r.chassis_no) like")) {
          const needle = String(params[pIdx++] ?? "").replace(/%/g, "").toUpperCase();
          filtered = filtered.filter((r) => (r.chassisNo ?? "").toUpperCase().includes(needle));
        }
        if (qLower.includes("r.status =")) {
          const st = params[pIdx++];
          filtered = filtered.filter((r) => r.status === st);
        }
        if (qLower.includes("r.branch_id =")) {
          const bid = Number(params[pIdx++]);
          filtered = filtered.filter((r) => r.branchId === bid);
        }
        if (qLower.includes("r.surveyor_id =")) {
          const sid = String(params[pIdx++]);
          filtered = filtered.filter((r) => r.surveyorId === sid);
        }
        if (qLower.includes("r.report_date >=")) {
          const d = String(params[pIdx++]);
          filtered = filtered.filter((r) => String(r.reportDate) >= d);
        }
        if (qLower.includes("r.report_date <=")) {
          const d = String(params[pIdx++]);
          filtered = filtered.filter((r) => String(r.reportDate) <= d);
        }

        if (qLower.includes("count(*)::int as count")) {
          return { rows: [{ count: filtered.length }] };
        }

        const limit = Number(params[pIdx++] ?? 25);
        const offset = Number(params[pIdx++] ?? 0);
        filtered.sort((a, b) => compareValues(a.createdAt, b.createdAt, true));

        const paged = filtered.slice(offset, offset + limit).map((r) => {
          const b = store.branches.find((x) => x.id === r.branchId);
          const u = store.users.find((x) => x.id === r.surveyorId);
          return {
            id: r.id,
            report_no: r.reportNo,
            report_date: r.reportDate,
            plate_no: r.plateNo,
            chassis_no: r.chassisNo,
            status: r.status,
            coverage: r.coverage,
            branch_code: b?.code ?? "HQ",
            surveyor_name: u?.fullName ?? null,
          };
        });
        return { rows: paged };
      }

      // 6a. listTopParts (active parts ordered by usage_count desc)
      if (qLower.includes("from parts p") && qLower.includes("jsonb_object_agg")) {
        const limit = Math.min(100, Number(params[0] ?? 24));
        const activeParts = store.parts
          .filter((p) => p.isActive === true)
          .sort(
            (a, b) =>
              b.usageCount - a.usageCount ||
              compareValues(a.createdAt, b.createdAt, true),
          )
          .slice(0, limit);

        const rows = activeParts
          .map((p) => {
            const trs = store.part_translations.filter((t) => t.partId === p.id);
            const names = Object.fromEntries(trs.map((t) => [t.lang, t.name]));
            return {
              part_id: p.id,
              names,
              usage_count: p.usageCount,
            };
          })
          .filter((r) => Object.keys(r.names).length > 0);
        return { rows };
      }

      // 6. listPartsPaged (rows or count)
      if (qLower.includes("from parts p")) {
        let filtered = [...store.parts];
        let pIdx = 0;

        if (qLower.includes("lower(pt.name) like")) {
          const needle = String(params[pIdx++] ?? "").replace(/%/g, "").toLowerCase();
          // Note: query passes ${like} twice (pt.name and pt.name_norm)
          pIdx++;
          filtered = filtered.filter((p) => {
            const trs = store.part_translations.filter((t) => t.partId === p.id);
            return trs.some((t) => t.name.toLowerCase().includes(needle));
          });
        }
        if (qLower.includes("p.is_active = true")) {
          filtered = filtered.filter((p) => p.isActive === true);
        } else if (qLower.includes("p.is_active = false")) {
          filtered = filtered.filter((p) => p.isActive === false);
        }

        if (qLower.includes("count(*)::int as count")) {
          return { rows: [{ count: filtered.length }] };
        }

        const limit = Number(params[pIdx++] ?? 25);
        const offset = Number(params[pIdx++] ?? 0);
        filtered.sort(
          (a, b) =>
            b.usageCount - a.usageCount ||
            compareValues(a.createdAt, b.createdAt, true),
        );

        const paged = filtered.slice(offset, offset + limit).map((p) => {
          const trs = store.part_translations.filter((t) => t.partId === p.id);
          return {
            id: p.id,
            code: p.code,
            is_active: p.isActive,
            usage_count: p.usageCount,
            source: p.source,
            en: trs.find((t) => t.lang === "en")?.name ?? null,
            am: trs.find((t) => t.lang === "am")?.name ?? null,
          };
        });
        return { rows: paged };
      }

      // 7. getAdminCount
      if (qLower.includes("count(*)::int as n from users")) {
        const n = store.users.filter((u) => u.role === "admin" && u.isActive).length;
        return { rows: [{ n }] };
      }

      // 8. listUsersPaged (rows or count)
      if (qLower.includes("from users u")) {
        let filtered = [...store.users];
        let pIdx = 0;

        if (qLower.includes("lower(u.full_name) like")) {
          const needle = String(params[pIdx++] ?? "").replace(/%/g, "").toLowerCase();
          // ${like} passed 4 times in query
          pIdx += 3;
          filtered = filtered.filter((u) => {
            return (
              u.fullName.toLowerCase().includes(needle) ||
              u.username.toLowerCase().includes(needle) ||
              u.email.toLowerCase().includes(needle) ||
              (u.phone ?? "").toLowerCase().includes(needle)
            );
          });
        }
        if (qLower.includes("u.role =")) {
          const role = params[pIdx++];
          filtered = filtered.filter((u) => u.role === role);
        }
        if (qLower.includes("u.branch_id =")) {
          const bid = Number(params[pIdx++]);
          filtered = filtered.filter((u) => u.branchId === bid);
        }
        if (qLower.includes("u.is_active = true")) {
          filtered = filtered.filter((u) => u.isActive === true);
        } else if (qLower.includes("u.is_active = false")) {
          filtered = filtered.filter((u) => u.isActive === false);
        }

        if (qLower.includes("count(*)::int as count")) {
          return { rows: [{ count: filtered.length }] };
        }

        const limit = Number(params[pIdx++] ?? 25);
        const offset = Number(params[pIdx++] ?? 0);
        filtered.sort(
          (a, b) =>
            Number(b.isActive) - Number(a.isActive) ||
            compareValues(a.createdAt, b.createdAt, true),
        );

        const paged = filtered.slice(offset, offset + limit).map((u) => {
          const b = store.branches.find((x) => x.id === u.branchId);
          return {
            id: u.id,
            username: u.username,
            email: u.email,
            full_name: u.fullName,
            phone: u.phone,
            role: u.role,
            branch_id: u.branchId,
            branch_scope: u.branchScope ?? "all",
            branch_code: b?.code ?? null,
            branch_names: b?.names ?? null,
            preferred_lang: u.preferredLang,
            is_active: u.isActive,
            last_login_at: u.lastLoginAt ? new Date(u.lastLoginAt).toISOString() : null,
            created_at: new Date(u.createdAt).toISOString(),
          };
        });
        return { rows: paged };
      }

      // 9. audit_log queries
      if (qLower.includes("from audit_log")) {
        // listRecentActors
        if (qLower.includes("group by actor_email")) {
          const counts = new Map<string, number>();
          for (const a of store.audit_log) {
            if (!a.actorEmail) continue;
            counts.set(a.actorEmail, (counts.get(a.actorEmail) ?? 0) + 1);
          }
          return {
            rows: Array.from(counts.entries())
              .map(([actor_email, n]) => ({ actor_email, n }))
              .sort((a, b) => b.n - a.n)
              .slice(0, 30),
          };
        }

        // listAuditForReport
        if (qLower.includes("changes->>'report_id'")) {
          const reportId = String(params[0] ?? "");
          const matching = store.audit_log
            .filter(
              (a) =>
                (a.entity === "survey_reports" && a.entityId === reportId) ||
                (a.entity === "report_items" &&
                  (a.changes?.reportId === reportId ||
                    a.changes?.new?.reportId === reportId ||
                    a.changes?.old?.reportId === reportId)),
            )
            .sort((a, b) => compareValues(a.at, b.at, false));
          return {
            rows: matching.map((a) => ({
              id: a.id,
              at: new Date(a.at).toISOString(),
              actor_email: a.actorEmail,
              entity: a.entity,
              entity_id: a.entityId,
              action: a.action,
              diff: a.diff,
            })),
          };
        }

        // listAuditEntries
        let filtered = [...store.audit_log];
        let pIdx = 0;
        if (qLower.includes("entity =")) {
          const ent = params[pIdx++];
          filtered = filtered.filter((a) => a.entity === ent);
        }
        if (qLower.includes("action =")) {
          const act = params[pIdx++];
          filtered = filtered.filter((a) => a.action === act);
        }
        if (qLower.includes("entity_id =")) {
          const eid = params[pIdx++];
          filtered = filtered.filter((a) => a.entityId === eid);
        }
        if (qLower.includes("actor_email ilike")) {
          const needle = String(params[pIdx++] ?? "").replace(/%/g, "").toLowerCase();
          filtered = filtered.filter((a) =>
            (a.actorEmail ?? "").toLowerCase().includes(needle),
          );
        }

        if (qLower.includes("count(*)::int as count")) {
          return { rows: [{ count: filtered.length }] };
        }

        const limit = Number(params[pIdx++] ?? 30);
        const offset = Number(params[pIdx++] ?? 0);
        filtered.sort((a, b) => compareValues(a.at, b.at, true));

        return {
          rows: filtered.slice(offset, offset + limit).map((a) => ({
            id: a.id,
            at: new Date(a.at).toISOString(),
            actor_id: a.actorId,
            actor_email: a.actorEmail,
            entity: a.entity,
            entity_id: a.entityId,
            action: a.action,
            changes: a.changes,
            diff: a.diff,
            row_pk: a.rowPk,
          })),
        };
      }

      // 10. Health route queries
      if (qLower === "select 1") return { rows: [{ "?column?": 1 }] };
      if (qLower.includes("from _migrations")) return { rows: [{ count: 0 }] };
      if (qLower.includes("from pg_extension")) return { rows: [] };

      return { rows: [] };
    },
  };

  return api;
}

export function createMockDb(): NodePgDatabase<typeof schema> {
  const store = getStore();
  return createDbInstance(store, { id: null, email: null }) as unknown as NodePgDatabase<typeof schema>;
}

export type MockStoreSnapshot = {
  languages: Row[];
  branches: Row[];
  users: Row[];
  parts: Row[];
  part_translations: Row[];
  report_counters: Row[];
  survey_reports: Row[];
  report_items: Row[];
  report_revisions?: Row[];
  report_photos?: Row[];
  audit_log: Row[];
  app_settings?: Row[];
};

export function exportMockStoreSnapshot(): MockStoreSnapshot {
  const store = getStore();
  const clone = <T>(rows: T[]): T[] => JSON.parse(JSON.stringify(rows));
  return {
    languages: clone(store.languages),
    branches: clone(store.branches),
    users: clone(store.users),
    parts: clone(store.parts),
    part_translations: clone(store.part_translations),
    report_counters: clone(store.report_counters),
    survey_reports: clone(store.survey_reports),
    report_items: clone(store.report_items),
    report_revisions: clone(store.report_revisions),
    report_photos: clone(store.report_photos),
    audit_log: clone(store.audit_log),
    app_settings: clone(store.app_settings),
  };
}

export function restoreMockStoreSnapshot(snapshot: MockStoreSnapshot): void {
  const store = getStore();
  const toDate = (v: unknown): Date | null => {
    if (v instanceof Date) return v;
    if (typeof v === "string" && v.length > 0) {
      const d = new Date(v);
      return Number.isNaN(d.getTime()) ? null : d;
    }
    return null;
  };

  store.languages = snapshot.languages.map((r) => ({ ...r }));
  store.branches = snapshot.branches.map((r) => ({
    ...r,
    createdAt: toDate(r.createdAt) ?? new Date(),
  }));
  store.users = snapshot.users.map((r) => ({
    ...r,
    branchScope: r.branchScope ?? "all",
    tokenVersion: Number(r.tokenVersion ?? 0),
    lastLoginAt: toDate(r.lastLoginAt),
    createdAt: toDate(r.createdAt) ?? new Date(),
  }));
  store.parts = snapshot.parts.map((r) => ({
    ...r,
    createdAt: toDate(r.createdAt) ?? new Date(),
    updatedAt: toDate(r.updatedAt) ?? new Date(),
  }));
  store.part_translations = snapshot.part_translations.map((r) => ({
    ...r,
    nameNorm: String(r.nameNorm ?? r.name ?? "").toLowerCase(),
  }));
  store.report_counters = snapshot.report_counters.map((r) => ({ ...r }));
  store.survey_reports = snapshot.survey_reports.map((r) => ({
    ...r,
    version: Number(r.version ?? 1),
    finalizedAt: toDate(r.finalizedAt),
    createdAt: toDate(r.createdAt) ?? new Date(),
    updatedAt: toDate(r.updatedAt) ?? new Date(),
  }));
  store.report_items = snapshot.report_items.map((r) => ({
    ...r,
    createdAt: toDate(r.createdAt) ?? new Date(),
  }));
  store.report_revisions = Array.isArray(snapshot.report_revisions)
    ? snapshot.report_revisions.map((r) => ({
        ...r,
        reopenedAt: toDate(r.reopenedAt) ?? new Date(),
      }))
    : [];
  store.report_photos = Array.isArray(snapshot.report_photos)
    ? snapshot.report_photos.map((r) => ({
        ...r,
        createdAt: toDate(r.createdAt) ?? new Date(),
      }))
    : [];
  store.audit_log = snapshot.audit_log.map((r) => ({
    ...r,
    at: toDate(r.at) ?? new Date(),
  }));
  store.app_settings = Array.isArray(snapshot.app_settings)
    ? snapshot.app_settings.map((r) => ({
        ...r,
        updatedAt: toDate(r.updatedAt) ?? new Date(),
      }))
    : [
        {
          key: "parts_auto_promote",
          value: { enabled: false, threshold: 3 },
          updatedBy: null,
          updatedAt: new Date(),
        },
      ];

  const maxId = (rows: Row[]) =>
    rows.reduce((m, r) => Math.max(m, Number(r.id) || 0), 0);

  store.seq = {
    branchId: maxId(store.branches) + 1,
    translationId: maxId(store.part_translations) + 1,
    auditId: maxId(store.audit_log) + 1,
  };
}

