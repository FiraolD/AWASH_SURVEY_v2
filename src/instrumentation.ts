import type { Instrumentation } from "next";

export async function register() {
  if (process.env.NEXT_RUNTIME === "nodejs") {
    const { assertProductionSecurityConfig, env } = await import("@/lib/env");
    assertProductionSecurityConfig();

    if (env.ERROR_WEBHOOK_URL) {
      const webhookUrl = env.ERROR_WEBHOOK_URL;
      const { registerErrorSink } = await import("@/lib/system/errorLog");
      registerErrorSink((entry) => {
        if (entry.level !== "error") return;
        void fetch(webhookUrl, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          signal: AbortSignal.timeout(5000),
          body: JSON.stringify({
            app: env.NEXT_PUBLIC_APP_NAME,
            env: env.NODE_ENV,
            ...entry,
          }),
        }).catch(() => {
          // Never allow telemetry failure to disrupt application flow
        });
      }, "webhook");
    }
  }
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
