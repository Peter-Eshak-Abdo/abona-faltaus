"use client";

import { useEffect } from "react";
import { usePathname } from "next/navigation";
import { applyPreferences } from "@/lib/preferences";
import { useSectionLook } from "@/lib/use-layout";
import { usePreferences } from "@/lib/use-preferences";

/** Puts the stored preferences on <html> for the whole site (the boot scripts did it for the first paint). */
export default function PreferencesEffect() {
  const p = usePreferences();
  // What this section has of its own goes before the rest of the site.
  const own = useSectionLook(usePathname());
  const { readingMode, contrast, copticScale, density, icons, iconSize, motionLevel } = p;
  const scale = own.scale ?? p.scale;
  const leading = own.leading ?? p.leading;
  const font = own.font ?? p.font;
  useEffect(() => {
    applyPreferences(document.documentElement, { scale, leading, motion: motionLevel === "none" ? true : motionLevel, contrast, readingMode, copticScale, font, density, icons, iconSize });
  }, [scale, leading, motionLevel, contrast, readingMode, copticScale, font, density, icons, iconSize]);
  return null;
}
