import type { Config } from "tailwindcss";

export default {
  darkMode: "class",
  content: ["./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        ink: "var(--ink)",
        mut: "var(--mut)",
        line: "var(--line)",
        bg: "var(--bg)",
        acc: "var(--acc)",
        accInk: "var(--acc-ink)",
        acc2: "var(--acc-2)",
        rep: "var(--rep)",
        rep2: "var(--rep-2)",
        fix: "var(--fix)",
        fixInk: "var(--fix-ink)",
        fix2: "var(--fix-2)",
        wave: "var(--wave)",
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