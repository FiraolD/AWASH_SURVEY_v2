"use client";
import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import { AnimatePresence, motion } from "motion/react";
import { AlertCircle, CheckCircle2, Info, X } from "lucide-react";

type Kind = "success" | "error" | "info";
type Toast = { id: number; kind: Kind; message: string };

const listeners = new Set<(t: Toast) => void>();
let seq = 0;

function emit(kind: Kind, message: string) {
  const t = { id: ++seq, kind, message };
  listeners.forEach((l) => l(t));
}

export const toast = {
  success: (m: string) => emit("success", m),
  error: (m: string) => emit("error", m),
  info: (m: string) => emit("info", m),
};

export function ToastHost() {
  const [items, setItems] = useState<Toast[]>([]);
  const pathname = usePathname();

  useEffect(() => {
    const fn = (t: Toast) => {
      setItems((prev) => [...prev, t]);
      setTimeout(
        () => setItems((prev) => prev.filter((x) => x.id !== t.id)),
        3600,
      );
    };
    listeners.add(fn);
    return () => {
      listeners.delete(fn);
    };
  }, []);

  useEffect(() => {
    setItems([]);
  }, [pathname]);

  const dismiss = (id: number) =>
    setItems((prev) => prev.filter((x) => x.id !== id));

  const badgeStyles: Record<Kind, string> = {
    success: "bg-[color:var(--success-2)] text-[color:var(--success)]",
    error: "bg-[color:var(--rep-2)] text-[color:var(--rep)]",
    info: "bg-[color:var(--fix-2)] text-[color:var(--fix)]",
  };

  const icons: Record<Kind, React.ReactNode> = {
    success: <CheckCircle2 className="h-4 w-4" />,
    error: <AlertCircle className="h-4 w-4" />,
    info: <Info className="h-4 w-4" />,
  };

  return (
    <div
      aria-live="polite"
      className="pointer-events-none fixed bottom-4 right-4 z-[100] flex flex-col gap-2"
    >
      <AnimatePresence initial={false}>
        {items.map((t) => (
          <motion.div
            key={t.id}
            initial={{ opacity: 0, y: 10, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 6, scale: 0.97 }}
            transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
            className="pointer-events-auto flex w-full max-w-sm items-center gap-3 rounded-[var(--r-lg)] border border-[color:var(--line)] bg-white px-3.5 py-2.5 shadow-[var(--shadow-lg)]"
          >
            <span
              className={`flex h-7 w-7 flex-none items-center justify-center rounded-md ${badgeStyles[t.kind]}`}
            >
              {icons[t.kind]}
            </span>
            <span className="min-w-0 flex-1 text-sm font-medium text-[color:var(--ink)]">
              {t.message}
            </span>
            <button
              type="button"
              onClick={() => dismiss(t.id)}
              aria-label="Dismiss notification"
              className="inline-flex h-6 w-6 flex-none items-center justify-center rounded text-[color:var(--mut)] hover:bg-[color:var(--surface-subtle)] hover:text-[color:var(--ink)]"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </motion.div>
        ))}
      </AnimatePresence>
    </div>
  );
}