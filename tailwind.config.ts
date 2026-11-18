import type { Config } from "tailwindcss";

export default {
  darkMode: "class",
  content: ["./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        ink: "#0f172a",
        mut: "#64748b",
        line: "#e2e8f0",
        bg: "#f6f8fb",
        acc: "#005baa",
        acc2: "#eff6fc",
        rep: "#dc2626",
        rep2: "#fef2f2",
        fix: "#2563eb",
        fix2: "#eff6ff",
        wave: "#3cb4e0",
      },
      fontFamily: {
        sans: ["var(--font-sans)", "var(--font-ethiopic)", "system-ui", "sans-serif"],
        mono: ["var(--font-mono)", "ui-monospace", "SFMono-Regular", "monospace"],
        ethiopic: ["var(--font-ethiopic)", "var(--font-sans)", "Nyala", "sans-serif"],
      },
    },
  },
  plugins: [],
} satisfies Config;