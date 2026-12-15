"use client";

import type { ReactNode } from "react";
import { useTranslations } from "next-intl";
import { useTheme } from "next-themes";
import { AArrowDown, AArrowUp, Eye, Moon, RotateCcw, Rows3, Sun, Type } from "lucide-react";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { FONT_SCALES, LEADINGS, clampScaleIndex } from "@/lib/reading-comfort";
import { usePreferences } from "@/lib/use-preferences";
import { useWakeLock } from "@/lib/use-wake-lock";

/**
 * Reading comfort, as a button of the page's header (it used to float over the text): text size (scales
 * the root font size, so every rem-based text grows), line spacing, light / dark, and "keep the screen on"
 * (held only while a reader is open). The same choices are in Settings. `children` are a page's own choices.
 */
export default function ReadingComfortToolbar({ children }: { children?: ReactNode }) {
  const t = useTranslations("A11y");
  const { scale, setScale, leading, setLeading, keepAwake, setKeepAwake } = usePreferences();
  const { resolvedTheme, setTheme } = useTheme();
  const wake = useWakeLock(keepAwake);

  const nextLeading = () => setLeading(LEADINGS[(LEADINGS.indexOf(leading) + 1) % LEADINGS.length]);
  const btn =
    "flex min-h-11 min-w-11 items-center justify-center gap-2 rounded-xl border border-border bg-card px-3 text-sm font-bold text-card-foreground hover:bg-muted disabled:opacity-50";

  return (
    <Popover>
      <PopoverTrigger
        aria-label={t("openTools")}
        title={t("readingTools")}
        className="reading-toolbar grid size-11 shrink-0 place-items-center rounded-full text-foreground transition-colors hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring aria-expanded:bg-muted print:hidden"
      >
        <Type aria-hidden className="size-5" />
      </PopoverTrigger>
      <PopoverContent align="end" aria-label={t("readingTools")} className="w-64 rounded-2xl p-3 shadow-xl">
        <p className="mb-2 text-xs font-bold text-muted-foreground" aria-live="polite">
          {t("fontSizeNow", { percent: Math.round(FONT_SCALES[scale] * 100) })}
        </p>
        <div className="grid grid-cols-3 gap-2">
          <button type="button" className={btn} onClick={() => setScale(clampScaleIndex(scale - 1))} disabled={scale === 0} aria-label={t("fontSmaller")} title={t("fontSmaller")}>
            <AArrowDown size={18} aria-hidden />
          </button>
          <button type="button" className={btn} onClick={() => setScale(1)} aria-label={t("fontReset")} title={t("fontReset")}>
            <RotateCcw size={16} aria-hidden />
          </button>
          <button type="button" className={btn} onClick={() => setScale(clampScaleIndex(scale + 1))} disabled={scale === FONT_SCALES.length - 1} aria-label={t("fontLarger")} title={t("fontLarger")}>
            <AArrowUp size={18} aria-hidden />
          </button>
        </div>
        <div className="mt-2 grid gap-2">
          <button type="button" className={btn} onClick={nextLeading} aria-label={`${t("lineSpacing")}: ${leading}`}>
            <Rows3 size={16} aria-hidden /> {t("lineSpacing")} ({LEADINGS.indexOf(leading) + 1}/3)
          </button>
          <button type="button" className={btn} onClick={() => setTheme(resolvedTheme === "dark" ? "light" : "dark")}>
            {resolvedTheme === "dark" ? <Sun size={16} aria-hidden /> : <Moon size={16} aria-hidden />} {t("contrast")}
          </button>
          <button
            type="button"
            className={btn}
            aria-pressed={keepAwake && wake.active}
            disabled={!wake.supported}
            title={wake.supported ? undefined : t("keepAwakeUnsupported")}
            onClick={() => setKeepAwake(!keepAwake)}
          >
            <Eye size={16} aria-hidden /> {t("keepAwake")}
          </button>
          <p className="text-xs text-muted-foreground empty:hidden" aria-live="polite">
            {!wake.supported ? t("keepAwakeUnsupported") : keepAwake && wake.active ? t("keepAwakeOn") : ""}
          </p>
          {children}
        </div>
      </PopoverContent>
    </Popover>
  );
}
