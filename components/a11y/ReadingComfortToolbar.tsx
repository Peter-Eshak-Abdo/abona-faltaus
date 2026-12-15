"use client";
import { useEffect, useId, useRef, useState } from "react";
import { useTranslations } from "next-intl";
import { useTheme } from "next-themes";
import { AArrowDown, AArrowUp, Eye, Moon, RotateCcw, Rows3, Sun, Type, X } from "lucide-react";
import { useStoredState } from "@/lib/use-stored-state";
import { useWakeLock } from "@/lib/use-wake-lock";
import { clampScaleIndex, FONT_SCALES, LEADINGS, safeLeading as toLeading, type Leading } from "@/lib/reading-comfort";

/**
 * Reading comfort tools for long liturgical / Bible reading (Mass, Tasbeha, Agpeya, Bible):
 * text size (scales the root font size, so every rem-based text grows), line spacing, a light/dark
 * toggle for sunlit churches or midnight Tasbeha, and "keep the screen awake" (Screen Wake Lock).
 * Settings persist on the device; the root styles are restored when the reader is left.
 */
const SCALE_KEY = "reading_font_scale";
const LEADING_KEY = "reading_line_height";
const AWAKE_KEY = "reading_keep_awake";

export default function ReadingComfortToolbar() {
  const t = useTranslations("A11y");
  const panelId = useId();
  const [open, setOpen] = useState(false);
  const [scaleIdx, setScaleIdx] = useStoredState<number>(SCALE_KEY, 1);
  const [leading, setLeading] = useStoredState<Leading>(LEADING_KEY, "normal");
  const [keepAwake, setKeepAwake] = useStoredState<boolean>(AWAKE_KEY, false);
  const { resolvedTheme, setTheme } = useTheme();
  const wake = useWakeLock(keepAwake);
  const buttonRef = useRef<HTMLButtonElement>(null);

  const idx = clampScaleIndex(scaleIdx);
  const scale = FONT_SCALES[idx];
  const safeLeading = toLeading(leading);

  // Apply to the document while a reader is open; restore what was there before.
  useEffect(() => {
    const root = document.documentElement;
    const prevSize = root.style.fontSize;
    root.style.fontSize = scale === 1 ? prevSize : `${scale * 100}%`;
    root.dataset.readingLeading = safeLeading;
    return () => {
      root.style.fontSize = prevSize;
      delete root.dataset.readingLeading;
    };
  }, [scale, safeLeading]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setOpen(false);
        buttonRef.current?.focus();
      }
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open]);

  const nextLeading = () => setLeading(LEADINGS[(LEADINGS.indexOf(safeLeading) + 1) % LEADINGS.length]);
  const btn =
    "flex min-h-11 min-w-11 items-center justify-center gap-2 rounded-xl border border-border bg-card px-3 text-sm font-bold text-card-foreground hover:bg-muted disabled:opacity-50";

  return (
    <div className="reading-toolbar fixed bottom-[calc(5rem+env(safe-area-inset-bottom))] end-3 z-40 flex flex-col items-end gap-2 print:hidden">
      {open && (
        <div
          id={panelId}
          role="group"
          aria-label={t("readingTools")}
          className="w-64 rounded-2xl border border-border bg-popover p-3 text-popover-foreground shadow-xl"
        >
          <p className="mb-2 text-xs font-bold text-muted-foreground" aria-live="polite">
            {t("fontSizeNow", { percent: Math.round(scale * 100) })}
          </p>
          <div className="grid grid-cols-3 gap-2">
            <button type="button" className={btn} onClick={() => setScaleIdx(clampScaleIndex(idx - 1))} disabled={idx === 0} aria-label={t("fontSmaller")} title={t("fontSmaller")}>
              <AArrowDown size={18} aria-hidden />
            </button>
            <button type="button" className={btn} onClick={() => setScaleIdx(1)} aria-label={t("fontReset")} title={t("fontReset")}>
              <RotateCcw size={16} aria-hidden />
            </button>
            <button type="button" className={btn} onClick={() => setScaleIdx(clampScaleIndex(idx + 1))} disabled={idx === FONT_SCALES.length - 1} aria-label={t("fontLarger")} title={t("fontLarger")}>
              <AArrowUp size={18} aria-hidden />
            </button>
          </div>
          <div className="mt-2 grid gap-2">
            <button type="button" className={btn} onClick={nextLeading} aria-label={`${t("lineSpacing")}: ${safeLeading}`}>
              <Rows3 size={16} aria-hidden /> {t("lineSpacing")} ({LEADINGS.indexOf(safeLeading) + 1}/3)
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
            <p className="text-xs text-muted-foreground" aria-live="polite">
              {!wake.supported ? t("keepAwakeUnsupported") : keepAwake && wake.active ? t("keepAwakeOn") : ""}
            </p>
          </div>
        </div>
      )}
      <button
        ref={buttonRef}
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        aria-controls={open ? panelId : undefined}
        aria-label={open ? t("closeTools") : t("openTools")}
        title={t("readingTools")}
        className="flex size-12 items-center justify-center rounded-full border border-border bg-primary text-primary-foreground shadow-lg hover:opacity-90"
      >
        {open ? <X size={20} aria-hidden /> : <Type size={20} aria-hidden />}
      </button>
    </div>
  );
}
