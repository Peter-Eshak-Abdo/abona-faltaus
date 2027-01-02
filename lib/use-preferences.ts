"use client";

import { useStoredState } from "@/lib/use-stored-state";
import { PREF_KEYS } from "@/lib/preferences";
import { DENSITIES, FONTS, ICON_SIZES, ICON_STYLES, oneOf, type Density, type IconSize, type IconStyle, type SiteFont } from "@/lib/layout-prefs";
import { clampScaleIndex, safeLeading, type Leading } from "@/lib/reading-comfort";

/** Every reading / accessibility preference with its setter. All instances on the page stay in step. */
export function usePreferences() {
  const [scale, setScale] = useStoredState<number>(PREF_KEYS.scale, 1);
  const [leading, setLeading] = useStoredState<Leading>(PREF_KEYS.leading, "normal");
  const [keepAwake, setKeepAwake] = useStoredState<boolean>(PREF_KEYS.keepAwake, false);
  const [motion, setMotion] = useStoredState<boolean | "calm">(PREF_KEYS.motion, false);
  const [contrast, setContrast] = useStoredState<boolean>(PREF_KEYS.contrast, false);
  const [readingMode, setReadingMode] = useStoredState<boolean>(PREF_KEYS.readingMode, false);
  const [copticScale, setCopticScale] = useStoredState<number>(PREF_KEYS.copticScale, 1);
  const [autoNext, setAutoNext] = useStoredState<boolean>(PREF_KEYS.autoNext, false);
  const [font, setFont] = useStoredState<SiteFont>(PREF_KEYS.font, "usual");
  const [density, setDensity] = useStoredState<Density>(PREF_KEYS.density, "balanced");
  const [icons, setIcons] = useStoredState<IconStyle>(PREF_KEYS.icons, "line");
  const [iconSize, setIconSize] = useStoredState<IconSize>(PREF_KEYS.iconSize, "medium");
  return {
    font: oneOf(font, FONTS, "usual"),
    setFont,
    density: oneOf(density, DENSITIES, "balanced"),
    setDensity,
    icons: oneOf(icons, ICON_STYLES, "line"),
    setIcons,
    iconSize: oneOf(iconSize, ICON_SIZES, "medium"),
    setIconSize,
    /** "full", "calm" (short fades only) or "none". */
    motionLevel: motion === true ? ("none" as const) : motion === "calm" ? ("calm" as const) : ("full" as const),
    setMotionLevel: (level: "full" | "calm" | "none") => setMotion(level === "none" ? true : level === "calm" ? "calm" : false),
    scale: clampScaleIndex(scale),
    setScale,
    leading: safeLeading(leading),
    setLeading,
    keepAwake: keepAwake === true,
    setKeepAwake,
    motion: motion === true,
    setMotion,
    contrast: contrast === true,
    setContrast,
    readingMode: readingMode === true,
    setReadingMode,
    copticScale,
    setCopticScale,
    autoNext: autoNext === true,
    setAutoNext,
  };
}
