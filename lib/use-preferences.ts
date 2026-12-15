"use client";

import { useStoredState } from "@/lib/use-stored-state";
import { PREF_KEYS } from "@/lib/preferences";
import { clampScaleIndex, safeLeading, type Leading } from "@/lib/reading-comfort";

/** Every reading / accessibility preference with its setter. All instances on the page stay in step. */
export function usePreferences() {
  const [scale, setScale] = useStoredState<number>(PREF_KEYS.scale, 1);
  const [leading, setLeading] = useStoredState<Leading>(PREF_KEYS.leading, "normal");
  const [keepAwake, setKeepAwake] = useStoredState<boolean>(PREF_KEYS.keepAwake, false);
  const [motion, setMotion] = useStoredState<boolean>(PREF_KEYS.motion, false);
  const [contrast, setContrast] = useStoredState<boolean>(PREF_KEYS.contrast, false);
  const [readingMode, setReadingMode] = useStoredState<boolean>(PREF_KEYS.readingMode, false);
  const [copticScale, setCopticScale] = useStoredState<number>(PREF_KEYS.copticScale, 1);
  const [autoNext, setAutoNext] = useStoredState<boolean>(PREF_KEYS.autoNext, false);
  return {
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
