import { z } from "zod";

export const LOCALES = ["en", "am", "om"] as const;
export type Locale = (typeof LOCALES)[number];

export function isLocale(v: string): v is Locale {
  return (LOCALES as readonly string[]).includes(v);
}

export const reportHeaderSchema = z.object({
  coverage: z.enum(["comprehensive", "third_party"], {
    error: "Required",
  }),
  reportDate: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "Required"),
  branchId: z.coerce.number().int().positive("Required"),
  vehicleType: z.string().trim().min(1, "Required").max(120),
  plateNo: z.string().trim().min(1, "Required").max(32),
  manufactureYear: z.coerce
    .number({ error: "Must be a number" })
    .int("Must be a whole number")
    .min(1950, "Must be 1950 or later")
    .max(2100, "Must be 2100 or earlier"),
  engineNo: z.string().trim().max(64).optional().or(z.literal("")),
  chassisNo: z.string().trim().min(1, "Required").max(64),
  model: z.string().trim().min(1, "Required").max(120),
  printLang: z.enum(LOCALES).default("am"),
  remarks: z.string().trim().max(2000).optional().or(z.literal("")),
  claimRef: z.string().trim().max(64).optional().or(z.literal("")),
});
export type ReportHeader = z.infer<typeof reportHeaderSchema>;

const emptyToNull = (v: unknown) =>
  typeof v === "string" && v.trim() === "" ? null : v ?? null;

export const draftHeaderSchema = z.object({
  coverage: z.preprocess(
    emptyToNull,
    z.enum(["comprehensive", "third_party"]).nullable().optional(),
  ),
  reportDate: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "Invalid date")
    .optional()
    .or(z.literal("")),
  branchId: z.preprocess(
    (v) => (v === "" || v === null || v === undefined ? undefined : v),
    z.coerce.number().int().positive("Required").optional(),
  ),
  vehicleType: z.preprocess(
    emptyToNull,
    z.string().trim().max(120).nullable().optional(),
  ),
  plateNo: z.preprocess(
    emptyToNull,
    z.string().trim().max(32).nullable().optional(),
  ),
  manufactureYear: z.preprocess(
    (v) =>
      v === "" || v === 0 || v === null || v === undefined || Number.isNaN(v)
        ? null
        : v,
    z.coerce
      .number({ error: "Must be a number" })
      .int("Must be a whole number")
      .min(1950, "Must be 1950 or later")
      .max(2100, "Must be 2100 or earlier")
      .nullable()
      .optional(),
  ),
  engineNo: z.preprocess(
    emptyToNull,
    z.string().trim().max(64).nullable().optional(),
  ),
  chassisNo: z.preprocess(
    emptyToNull,
    z.string().trim().max(64).nullable().optional(),
  ),
  model: z.preprocess(
    emptyToNull,
    z.string().trim().max(120).nullable().optional(),
  ),
  printLang: z.enum(LOCALES).default("am"),
  remarks: z.preprocess(
    emptyToNull,
    z.string().trim().max(2000).nullable().optional(),
  ),
  claimRef: z.preprocess(
    emptyToNull,
    z.string().trim().max(64).nullable().optional(),
  ),
  expectedVersion: z.coerce.number().int().positive().optional(),
});
export type DraftHeader = z.infer<typeof draftHeaderSchema>;

export type HeaderFieldKey =
  | "coverage"
  | "reportDate"
  | "branchId"
  | "vehicleType"
  | "plateNo"
  | "manufactureYear"
  | "chassisNo"
  | "model";

export const HEADER_LABELS: Record<string, string> = {
  coverage: "Coverage",
  reportDate: "Report date",
  branchId: "Branch",
  vehicleType: "Vehicle type",
  plateNo: "Plate no.",
  manufactureYear: "Manufacture year",
  engineNo: "Engine no.",
  chassisNo: "Chassis no.",
  model: "Model",
  printLang: "Print language",
  remarks: "Remarks",
  claimRef: "Claim ref.",
};

export type HeaderFieldsInput = {
  coverage?: unknown;
  reportDate?: unknown;
  branchId?: unknown;
  vehicleType?: unknown;
  plateNo?: unknown;
  manufactureYear?: unknown;
  chassisNo?: unknown;
  model?: unknown;
};

export function missingHeaderFields(
  input: HeaderFieldsInput,
): HeaderFieldKey[] {
  const missing: HeaderFieldKey[] = [];

  if (input.coverage !== "comprehensive" && input.coverage !== "third_party") {
    missing.push("coverage");
  }
  if (
    typeof input.reportDate !== "string" ||
    !/^\d{4}-\d{2}-\d{2}$/.test(input.reportDate.trim())
  ) {
    missing.push("reportDate");
  }
  const branchNum = Number(input.branchId);
  if (
    input.branchId === "" ||
    input.branchId == null ||
    !Number.isInteger(branchNum) ||
    branchNum <= 0
  ) {
    missing.push("branchId");
  }
  if (typeof input.vehicleType !== "string" || input.vehicleType.trim().length === 0) {
    missing.push("vehicleType");
  }
  if (typeof input.plateNo !== "string" || input.plateNo.trim().length === 0) {
    missing.push("plateNo");
  }
  const yearNum = Number(input.manufactureYear);
  if (
    input.manufactureYear === "" ||
    input.manufactureYear == null ||
    !Number.isInteger(yearNum) ||
    yearNum < 1950 ||
    yearNum > 2100
  ) {
    missing.push("manufactureYear");
  }
  if (typeof input.chassisNo !== "string" || input.chassisNo.trim().length === 0) {
    missing.push("chassisNo");
  }
  if (typeof input.model !== "string" || input.model.trim().length === 0) {
    missing.push("model");
  }

  return missing;
}

export const itemConditionSchema = z.enum(["new", "used"]);
export const itemOriginSchema = z.enum(["genuine", "local"]);

export const newItemSchema = z
  .object({
    reportId: z.string().uuid(),
    action: z.enum(["replace", "repair"]),
    partId: z.string().uuid().nullable(),
    names: z.record(z.string(), z.string()),
    isRecovery: z.boolean().default(false),
    quantity: z.number().int().min(1).max(99).default(1),
    remark: z.string().max(500).optional(),
    condition: itemConditionSchema.nullable().optional(),
    origin: itemOriginSchema.nullable().optional(),
  })
  .refine(
    (d) => d.action !== "replace" || d.condition != null,
    { message: "Condition is required for replacement parts", path: ["condition"] },
  )
  .refine(
    (d) => d.action !== "repair" || (!d.condition && !d.origin),
    { message: "Repair items cannot carry condition or origin", path: ["condition"] },
  );
export type NewItem = z.infer<typeof newItemSchema>;

export const autoPromoteSettingsSchema = z.object({
  enabled: z.boolean(),
  threshold: z.coerce
    .number()
    .int("Threshold must be a whole number")
    .min(1, "Threshold must be at least 1")
    .max(100, "Threshold cannot exceed 100"),
});
export type AutoPromoteSettingsInput = z.infer<typeof autoPromoteSettingsSchema>;