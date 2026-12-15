"use client";

import { ThemeProvider } from "next-themes";
import { MotionConfig } from "framer-motion";
import PasteNormalizer from "@/components/PasteNormalizer";
import { ReactNode } from "react";

export function Providers({ children }: { children: ReactNode }) {
  return (
    <ThemeProvider
      attribute="class"
      defaultTheme="system"
      enableSystem
      themes={["light", "dark", "gold"]}
    >
      {/* framer-motion honours the OS "reduce motion" setting (transforms off, fades kept). */}
      <PasteNormalizer />
      <MotionConfig reducedMotion="user">{children}</MotionConfig>
    </ThemeProvider>
  );
}
