"use client";

import { ThemeProvider } from "next-themes";
import { MotionConfig } from "framer-motion";
import PreferencesEffect from "@/components/a11y/PreferencesEffect";
import PreferencesSync from "@/components/a11y/PreferencesSync";
import { usePathname } from "next/navigation";
import { useSectionLook } from "@/lib/use-layout";
import { usePreferences } from "@/lib/use-preferences";
import PasteNormalizer from "@/components/PasteNormalizer";
import { ReactNode } from "react";

export function Providers({ children }: { children: ReactNode }) {
  const { motionLevel } = usePreferences();
  const own = useSectionLook(usePathname());
  return (
    <ThemeProvider
      attribute="class"
      defaultTheme="system"
      enableSystem
      themes={["light", "dark", "gold", "parchment"]}
      forcedTheme={own.theme}
    >
      <PreferencesEffect />
      <PreferencesSync />
      <PasteNormalizer />
      {/* framer-motion honours the OS "reduce motion" setting and the one in Settings (transforms off, fades kept). */}
      <MotionConfig reducedMotion={motionLevel === "full" ? "user" : "always"}>{children}</MotionConfig>
    </ThemeProvider>
  );
}
