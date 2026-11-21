"use client";
import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import { CheckCircle2, Info, XCircle } from "lucide-react";

type Kind = "success" | "error" | "info";
type Toast = { id: number; kind: Kind; message: string };

const listeners = new Set<(t: Toast) => void>();
let seq = 0;

let expiring = false;
function handleExpired() {
  if (expiring || typeof window === "undefined") return;
  expiring = true;
  const loc = window.location.pathname.split("/")[1] || "en";
  const next = window.location.pathname + window.location.search;
  setTimeout(() => window.location.assign(`/${loc}/login?expired=1&next=${encodeURIComponent(next)}`), 1500);
}

function emit(kind: Kind, message: string) {
  // every "session ended" signal (action result, 401 from middleware, heartbeat) ends up here
  if (kind === "error" && /SESSION_EXPIRED|session has expired/i.test(message)) {
    handleExpired();
    message = "ክፍለ ጊዜዎ አብቅቷል · Session expired — taking you to sign-in…";
  }
  const t = { id: ++seq, kind, message };
  listeners.forEach((l) => l(t));
}

export const toast = {
  success: (m: string) => emit("success", m),
  error:   (m: string) => emit("error", m),
  info:    (m: string) => emit("info", m),
};

export function ToastHost() {
  const [items, setItems] = useState<Toast[]>([]);
  const pathname = usePathname();

  useEffect(() => {
    const fn = (t: Toast) => {
      setItems((prev) => [...prev, t]);
      setTimeout(
        () => setItems((prev) => prev.filter((x) => x.id !== t.id)),
        3500,
      );
    };
    listeners.add(fn);
    return () => { listeners.delete(fn); };
  }, []);

  // Wipe toasts on navigation
  useEffect(() => { setItems([]); }, [pathname]);

  const ring: Record<Kind, string> = {
    success: "border-[color:var(--line)] bg-[color:var(--card)]",
    error:   "border-[color:var(--rep-line)] bg-[color:var(--card)]",
    info:    "border-[color:var(--line)] bg-[color:var(--card)]",
  };
  const iconMap: Record<Kind, React.ReactNode> = {
    success: <CheckCircle2 className="h-4 w-4" />,
    error:   <XCircle className="h-4 w-4" />,
    info:    <Info className="h-4 w-4" />,
  };
  const iconBg: Record<Kind, string> = {
    success: "bg-[color:var(--success-2)] text-[color:var(--success)]",
    error:   "bg-[color:var(--rep-2)] text-[color:var(--rep)]",
    info:    "bg-[color:var(--fix-2)] text-[color:var(--fix-ink)]",
  };

  return (
    <div
      role="status"
      aria-live="polite"
      className="pointer-events-none fixed inset-x-3 bottom-3 max-lg:bottom-20 z-[100] flex flex-col items-end gap-2 sm:inset-x-auto sm:bottom-4 sm:right-4"
    >
      {items.map((t) => (
        <div
          key={t.id}
          className={`anim-slide pointer-events-auto flex w-full max-w-sm items-center gap-3 rounded-[var(--r-lg)] border ${ring[t.kind]} px-4 py-3 shadow-[var(--shadow-lg)] sm:w-auto`}
        >
          <span className={`flex h-7 w-7 flex-none items-center justify-center rounded-[var(--r)] ${iconBg[t.kind]}`}>
            {iconMap[t.kind]}
          </span>
          <span className="text-sm font-medium text-[color:var(--ink)]">{t.message}</span>
        </div>
      ))}
    </div>
  );
}