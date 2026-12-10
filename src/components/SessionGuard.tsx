"use client";
import { useEffect, useRef } from "react";
import { signOut } from "next-auth/react";

const VISIBILITY_COOLDOWN_MS = 30_000;

/** Checks every 2 minutes (and when the tab becomes visible again after cooldown) that the user is still signed in and active. */
export function SessionGuard() {
  const lastCheckRef = useRef(Date.now());

  useEffect(() => {
    let stopped = false;
    const check = async () => {
      lastCheckRef.current = Date.now();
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
      if (
        document.visibilityState === "visible" &&
        Date.now() - lastCheckRef.current >= VISIBILITY_COOLDOWN_MS
      ) {
        void check();
      }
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
