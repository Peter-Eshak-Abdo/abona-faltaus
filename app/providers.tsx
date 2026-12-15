"use client";

import { ThemeProvider } from "next-themes";
import { MotionConfig } from "framer-motion";
import PreferencesEffect from "@/components/a11y/PreferencesEffect";
import PreferencesSync from "@/components/a11y/PreferencesSync";
import { usePreferences } from "@/lib/use-preferences";
import PasteNormalizer from "@/components/PasteNormalizer";
import { ReactNode } from "react";

export function Providers({ children }: { children: ReactNode }) {
  const { motion } = usePreferences();
  return (
    <ThemeProvider
      attribute="class"
      defaultTheme="system"
      enableSystem
      themes={["light", "dark", "gold"]}
    >
      <PreferencesEffect />
      <PreferencesSync />
      <PasteNormalizer />
      {/* framer-motion honours the OS "reduce motion" setting and the one in Settings (transforms off, fades kept). */}
      <MotionConfig reducedMotion={motion ? "always" : "user"}>{children}</MotionConfig>
    </ThemeProvider>
  );
}
