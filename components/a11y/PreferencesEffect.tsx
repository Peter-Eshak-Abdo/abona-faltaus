"use client";

import { useEffect } from "react";
import { applyPreferences } from "@/lib/preferences";
import { usePreferences } from "@/lib/use-preferences";

/** Puts the stored preferences on <html> for the whole site (the boot script did it for the first paint). */
export default function PreferencesEffect() {
  const { scale, leading, motion, contrast, readingMode, copticScale } = usePreferences();
  useEffect(() => {
    applyPreferences(document.documentElement, { scale, leading, motion, contrast, readingMode, copticScale });
  }, [scale, leading, motion, contrast, readingMode, copticScale]);
  return null;
}
