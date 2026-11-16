"use client";
import { useEffect } from "react";
import { toast } from "@/components/ui/Toast";

/** Checks every 2 minutes (and when the tab becomes visible again) that the user is still signed in and active. */
export function SessionGuard() {
  useEffect(() => {
    let stopped = false;
    const check = async () => {
      try {
        const r = await fetch("/api/session", { cache: "no-store" });
        if (r.status === 401 && !stopped) toast.error("SESSION_EXPIRED");
      } catch {
        /* offline: try again next time */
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
