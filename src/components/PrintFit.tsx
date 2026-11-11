"use client";
import { useEffect, useRef, useState } from "react";

const A4_PX = (210 / 25.4) * 96; // A4 width in CSS pixels

/** Scales the fixed-width A4 preview down to fit narrow screens (printing is unaffected). */
export function PrintFit({ children }: { children: React.ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  const [zoom, setZoom] = useState(1);

  useEffect(() => {
    const fit = () => {
      const w = ref.current?.parentElement?.clientWidth ?? window.innerWidth;
      setZoom(Math.min(1, w / (A4_PX + 8)));
    };
    fit();
    window.addEventListener("resize", fit);
    return () => window.removeEventListener("resize", fit);
  }, []);

  return (
    <div ref={ref} className="print-fit" style={{ zoom }}>
      {children}
    </div>
  );
}
