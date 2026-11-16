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
      .number({ invalid_type_error: "Must be a number" })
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
});
export type DraftHeader = z.infer<typeof draftHeaderSchema>;

<<<<<<< HEAD
=======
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
      .number({ invalid_type_error: "Must be a number" })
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
});
export type DraftHeader = z.infer<typeof draftHeaderSchema>;

>>>>>>> b4942db47b3f8130aee3ded320445916b94947b6
export type HeaderFieldKey =
  | "coverage"
  | "reportDate"
  | "branchId"
  | "vehicleType"
  | "plateNo"
  | "manufactureYear"
  | "chassisNo"
  | "model";
<<<<<<< HEAD
=======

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

  if (
    typeof input.vehicleType !== "string" ||
    input.vehicleType.trim().length === 0
  ) {
    missing.push("vehicleType");
  }

  if (typeof input.plateNo !== "string" || input.plateNo.trim().length === 0) {
    missing.push("plateNo");
  }

  const yearRaw = input.manufactureYear;
  const yearNum = Number(yearRaw);
  if (
    yearRaw === "" ||
    yearRaw == null ||
    !Number.isInteger(yearNum) ||
    yearNum < 1950 ||
    yearNum > 2100
  ) {
    missing.push("manufactureYear");
  }

  if (
    typeof input.chassisNo !== "string" ||
    input.chassisNo.trim().length === 0
  ) {
    missing.push("chassisNo");
  }

  if (typeof input.model !== "string" || input.model.trim().length === 0) {
    missing.push("model");
  }

  return missing;
}

export const itemConditionSchema = z.enum(["new", "used"]);
export const itemOriginSchema    = z.enum(["genuine", "local"]);
>>>>>>> b4942db47b3f8130aee3ded320445916b94947b6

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