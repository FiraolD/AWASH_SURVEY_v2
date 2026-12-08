"use client";
import { useEffect } from "react";
import { signOut } from "next-auth/react";

/** Checks every 2 minutes (and when the tab becomes visible again) that the user is still signed in and active. */
export function SessionGuard() {
  useEffect(() => {
    let stopped = false;
    const check = async () => {
      try {
        const r = await fetch("/api/session", { cache: "no-store" });
        if (r.status === 401 && !stopped) {
          const routeLocale = window.location.pathname.split("/")[1];
          const locale = ["am", "en", "om"].includes(routeLocale)
            ? routeLocale
            : "am";
          const next = `${window.location.pathname}${window.location.search}`;
          try {
            await signOut({ redirect: false });
          } finally {
            window.location.assign(
              `/${locale}/login?expired=1&next=${encodeURIComponent(next)}`,
            );
          }
        }
      } catch {
        // A temporary network error is retried on the next heartbeat.
      }
    };
    const onVisible = () => {
      if (document.visibilityState === "visible") void check();
    };
    const t = setInterval(check, 120_000);
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      stopped = true;
      clearInterval(t);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, []);
  return null;
}
