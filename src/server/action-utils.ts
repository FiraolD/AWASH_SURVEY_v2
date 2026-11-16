import { ZodError } from "zod";
import { UserError, type ActionResult } from "@/lib/action-result";

export async function safe<T>(fn: () => Promise<T>): Promise<ActionResult<T>> {
  try {
    const data = await fn();
    return { ok: true, data };
  } catch (err) {
    if (
      err &&
      typeof err === "object" &&
      "digest" in err &&
      typeof (err as { digest?: unknown }).digest === "string" &&
      (err as { digest: string }).digest.startsWith("NEXT_")
    ) {
      throw err;
    }
    if (err instanceof UserError) {
      return { ok: false, error: err.message };
    }
    if (err instanceof ZodError) {
      return {
        ok: false,
        error: err.issues[0]?.message || "Validation failed.",
      };
    }
    if (err instanceof Error) {
      if (err.message === "UNAUTHORIZED") {
        return { ok: false, error: "SESSION_EXPIRED" };
      }
      if (err.message === "FORBIDDEN") {
        return { ok: false, error: "You do not have permission to perform this action." };
      }
    }
    console.error("[action]", err);
    return {
      ok: false,
      error: "An unexpected error occurred. Please try again.",
    };
  }
}
