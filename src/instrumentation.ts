import type { Instrumentation } from "next";

export async function register() {
  // Instrumentation hook reserved for Node runtime diagnostics.
}

export const onRequestError: Instrumentation.onRequestError = async (
  err,
  request,
  context,
) => {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  try {
    const { formatErrorDetails, recordErrorLog } = await import(
      "@/lib/system/errorLog"
    );
    const { message, stack } = formatErrorDetails(err);
    recordErrorLog({
      level: "error",
      source: `next:${context.routerKind}:${context.routeType}`,
      message,
      stack,
      route: `${request.method} ${request.path}`,
      meta: {
        routePath: context.routePath,
        renderSource: context.renderSource,
        revalidateReason: context.revalidateReason,
      },
    });
  } catch {
    // Never throw from instrumentation error capture
  }
};
