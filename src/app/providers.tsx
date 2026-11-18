"use client";

import { SessionProvider } from "next-auth/react";
import { MotionConfig } from "motion/react";
import { ThemeProvider } from "next-themes";
import type { ReactNode } from "react";

export function Providers({ children }: { children: ReactNode }) {
  return (
    <ThemeProvider
      attribute="class"
      defaultTheme="light"
      enableSystem
      disableTransitionOnChange
    >
      <SessionProvider>
        <MotionConfig reducedMotion="user">{children}</MotionConfig>
      </SessionProvider>
    </ThemeProvider>
  );
}