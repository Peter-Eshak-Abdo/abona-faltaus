"use client";
import { useLocale, useTranslations } from "next-intl";
import { isRtlLocale } from "@/i18n/routing";
import { useWakeLock } from "@/lib/use-wake-lock";
import { useModalA11y } from "@/lib/use-modal-a11y";

import React, { useEffect, useCallback } from "react";
import {
  ChevronLeft,
  ChevronRight,
  X,
  Maximize2,
  Minimize2,
  Sparkles,
  BookOpen,
  Quote,
  Target,
} from "lucide-react";
import { Slide, SlideTheme, SLIDE_THEMES } from "@/lib/slides/types";
import { cn } from "@/lib/utils";

interface PresentationViewProps {
  slides: Slide[];
  initialIndex?: number;
  globalTheme: SlideTheme;
  onClose: () => void;
}

export default function PresentationView({
  slides,
  initialIndex = 0,
  globalTheme,
  onClose,
}: PresentationViewProps) {
  const tx = useTranslations("Slides");
  const [currentIndex, setCurrentIndex] = React.useState(initialIndex);
  const [isFullscreen, setIsFullscreen] = React.useState(false);
  const rtl = isRtlLocale(useLocale());
  const touchStart = React.useRef<{ x: number; y: number } | null>(null);
  useWakeLock(true); // the screen must not sleep in the middle of a lesson
  const dialogRef = useModalA11y(onClose, tx("startPresentation"));

  const currentSlide = slides[currentIndex] || slides[0];
  const activeThemeKey = currentSlide.backgroundTheme || globalTheme;
  const themeConfig = SLIDE_THEMES[activeThemeKey] || SLIDE_THEMES["orthodox-dark"];

  const handlePrev = useCallback(() => {
    setCurrentIndex((prev) => (prev > 0 ? prev - 1 : prev));
  }, []);

  const handleNext = useCallback(() => {
    setCurrentIndex((prev) => (prev < slides.length - 1 ? prev + 1 : prev));
  }, [slides.length]);

  const toggleFullscreen = () => {
    if (!document.fullscreenElement) {
      // iPhone Safari has no element fullscreen; the view already covers the page there.
      void document.documentElement.requestFullscreen?.().catch(() => {});
    } else {
      if (document.exitFullscreen) {
        document.exitFullscreen().catch(() => {});
      }
    }
  };

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      const onButton = e.target instanceof HTMLElement && e.target.closest("button") !== null;
      if (e.key === (rtl ? "ArrowLeft" : "ArrowRight") || e.key === "PageDown" || (e.key === " " && !onButton)) {
        e.preventDefault();
        handleNext();
      } else if (e.key === (rtl ? "ArrowRight" : "ArrowLeft") || e.key === "PageUp") {
        e.preventDefault();
        handlePrev();
      } else if (e.key === "f" || e.key === "F") {
        toggleFullscreen();
      }
    };

    const onFullscreen = () => setIsFullscreen(document.fullscreenElement !== null); // also when left with Esc
    window.addEventListener("keydown", handleKeyDown);
    document.addEventListener("fullscreenchange", onFullscreen);
    return () => {
      window.removeEventListener("keydown", handleKeyDown);
      document.removeEventListener("fullscreenchange", onFullscreen);
    };
  }, [handleNext, handlePrev, rtl]);

  const onTouchStart = (e: React.TouchEvent) => {
    const t = e.touches[0];
    const atEdge = t.clientX < 24 || t.clientX > window.innerWidth - 24; // the iOS back gesture starts there
    touchStart.current = atEdge || e.touches.length > 1 ? null : { x: t.clientX, y: t.clientY };
  };
  const onTouchEnd = (e: React.TouchEvent) => {
    const start = touchStart.current;
    touchStart.current = null;
    if (!start) return;
    const dx = e.changedTouches[0].clientX - start.x;
    const dy = e.changedTouches[0].clientY - start.y;
    if (Math.abs(dx) < 50 || Math.abs(dx) < Math.abs(dy) * 1.5) return;
    if (dx < 0 !== rtl) handleNext();
    else handlePrev();
  };

  return (
    <div
      ref={dialogRef}
      data-testid="presentation"
      onTouchStart={onTouchStart}
      onTouchEnd={onTouchEnd}
      className={cn(
        "fixed inset-0 z-50 flex flex-col justify-between select-none overflow-hidden overscroll-none pt-[env(safe-area-inset-top)] pb-[env(safe-area-inset-bottom)] transition-colors duration-500",
        themeConfig.bgClass
      )}
    >
      {/* Top Bar Controls */}
      <header className="flex items-center justify-between p-4 sm:p-6 z-20 bg-linear-to-b from-black/60 to-transparent">
        <div className="flex items-center gap-2">
          <span aria-live="polite" className="font-extrabold text-xs sm:text-sm tracking-wider uppercase px-2 py-2 rounded-full border bg-black/40 border-amber-400/30 text-amber-300 backdrop-blur-md">
            {tx("slideOf", { n: currentIndex + 1, total: slides.length })}
          </span>
          <span className="text-xs text-stone-300/80 hidden md:inline-block">
            {tx("useTheArrowsOrSpaceTo")}
          </span>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={toggleFullscreen}
            className="p-2 rounded-full bg-black/40 hover:bg-black/60 text-stone-200 border border-white/10 backdrop-blur-md transition-all active:scale-95"
            title={tx("fullScreen")}
            aria-label={tx("fullScreen")}
            aria-pressed={isFullscreen}
          >
            {isFullscreen ? <Minimize2 size={18} /> : <Maximize2 size={18} />}
          </button>
          <button
            onClick={onClose}
            className="p-2 rounded-full bg-red-950/60 hover:bg-red-900 text-red-200 border border-red-500/30 backdrop-blur-md transition-all active:scale-95"
            title={tx("closeEsc")}
            aria-label={tx("closeEsc")}
          >
            <X size={18} />
          </button>
        </div>
      </header>

      {/* Main Slide Content Stage */}
      <div data-page-main className="flex-1 flex items-center justify-center p-4 sm:p-8 lg:p-8 relative max-w-6xl w-full mx-auto">
        <div
          key={currentSlide.id}
          className={cn(
            "w-full h-full max-h-[80vh] flex flex-col justify-[safe_center] overflow-y-auto rounded-3xl p-6 sm:p-8 border shadow-2xl animate-in fade-in zoom-in-95 duration-300",
            themeConfig.cardClass
          )}
        >
          {/* Cover Slide */}
          {currentSlide.slideType === "cover" && (
            <div className="flex flex-col items-center justify-center text-center space-y-4">
              <div className="p-4 bg-amber-500/20 text-amber-300 rounded-2xl border border-amber-400/40 animate-pulse">
                <Sparkles size={36} />
              </div>
              <h1 className={cn("text-3xl sm:text-5xl md:text-6xl font-black leading-tight", themeConfig.titleColor)}>
                {currentSlide.title}
              </h1>
              {currentSlide.subtitle && (
                <p className={cn("text-xl sm:text-2xl md:text-3xl font-medium max-w-3xl", themeConfig.subtitleColor)}>
                  {currentSlide.subtitle}
                </p>
              )}
              {currentSlide.illustrationPrompt && (
                <div className="text-xs text-stone-400/70 border-t border-white/10 pt-4 max-w-md italic">
                  🎨 {tx("iconIdea", { idea: currentSlide.illustrationPrompt })}
                </div>
              )}
            </div>
          )}

          {/* Verse Slide */}
          {currentSlide.slideType === "verse" && (
            <div className="flex flex-col justify-center items-center text-center space-y-6">
              <div className="flex items-center gap-2 text-xs sm:text-sm font-bold uppercase tracking-widest px-4 py-2 rounded-full border bg-amber-500/10 border-amber-400/30 text-amber-300">
                <BookOpen size={16} />
                <span>{tx("goldenVerseToMemorise")}</span>
              </div>
              {currentSlide.verse && (
                <div className="space-y-4 max-w-4xl">
                  <blockquote className={cn("text-2xl sm:text-4xl md:text-5xl font-black leading-relaxed", themeConfig.accentColor)}>
                    « {currentSlide.verse.text} »
                  </blockquote>
                  <cite className={cn("block text-lg sm:text-2xl font-bold not-italic", themeConfig.titleColor)}>
                    ({currentSlide.verse.ref})
                  </cite>
                </div>
              )}
              {currentSlide.points && currentSlide.points.length > 0 && (
                <div className="flex flex-wrap gap-2 justify-center pt-4">
                  {currentSlide.points.map((pt, i) => (
                    <span
                      key={i}
                      className={cn("text-base sm:text-xl font-medium px-4 py-2 rounded-xl border", themeConfig.cardClass, themeConfig.textColor)}
                    >
                      {pt}
                    </span>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Patristic Quote Slide */}
          {currentSlide.slideType === "quote" && (
            <div className="flex flex-col justify-center items-center text-center space-y-6">
              <div className="flex items-center gap-2 text-xs sm:text-sm font-bold uppercase tracking-widest px-4 py-2 rounded-full border bg-rose-500/10 border-rose-400/30 text-rose-300">
                <Quote size={16} />
                <span>{tx("sayingsOfTheFathers")}</span>
              </div>
              {currentSlide.quote && (
                <div className="space-y-4 max-w-4xl">
                  <p className={cn("text-2xl sm:text-4xl md:text-5xl font-black leading-relaxed italic", themeConfig.textColor)}>
                    &ldquo;{currentSlide.quote.text}&rdquo;
                  </p>
                  <p className={cn("text-xl sm:text-3xl font-extrabold", themeConfig.titleColor)}>
                    — {currentSlide.quote.author}
                  </p>
                </div>
              )}
            </div>
          )}

          {/* Standard Content / Activity / Conclusion */}
          {["content", "activity", "conclusion"].includes(currentSlide.slideType) && (
            <div className="space-y-6">
              <div className="flex items-center justify-between border-b border-white/10 pb-4">
                <h2 className={cn("text-2xl sm:text-4xl md:text-5xl font-black", themeConfig.titleColor)}>
                  {currentSlide.title}
                </h2>
                {currentSlide.slideType === "activity" && (
                  <span className="flex items-center gap-2 text-xs sm:text-sm font-bold px-2 py-1 rounded-full bg-emerald-500/20 text-emerald-300 border border-emerald-400/40">
                    <Target size={16} />
                    <span>{tx("activity2")}</span>
                  </span>
                )}
              </div>

              {currentSlide.points && currentSlide.points.length > 0 && (
                <ul className="space-y-4 sm:space-y-6 pr-2">
                  {currentSlide.points.map((pt, i) => (
                    <li key={i} className="flex items-start gap-2 text-xl sm:text-3xl font-bold leading-relaxed">
                      <span className={cn("text-2xl sm:text-4xl leading-none mt-4", themeConfig.accentColor)}>✦</span>
                      <span className={themeConfig.textColor}>{pt}</span>
                    </li>
                  ))}
                </ul>
              )}

              {currentSlide.verse && (
                <div className={cn("mt-4 p-4 rounded-2xl border text-base sm:text-xl font-medium", themeConfig.cardClass, themeConfig.accentColor)}>
                  « {currentSlide.verse.text} » ({currentSlide.verse.ref})
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Navigation Footer Controls */}
      <footer className="p-4 sm:p-6 flex items-center justify-between z-20 bg-linear-to-t from-black/70 to-transparent">
        <button
          onClick={handlePrev}
          disabled={currentIndex === 0}
          className="flex items-center gap-8 px-4 sm:px-6 py-2 sm:py-2 rounded-2xl bg-white/10 hover:bg-white/20 text-white font-bold text-sm sm:text-base border border-white/20 backdrop-blur-md transition-all active:scale-95 disabled:opacity-30 disabled:pointer-events-none"
        >
          <ChevronRight size={20} className="ltr:rotate-180" />
          <span>{tx("previous")}</span>
        </button>

        {/* Thumbnail dots */}
        <div className="hidden sm:flex items-center gap-2 overflow-x-auto max-w-[50vw] px-2 py-1">
          {slides.map((_, idx) => (
            <button
              key={idx}
              onClick={() => setCurrentIndex(idx)}
              className={cn(
                "h-2 rounded-full transition-all duration-300",
                currentIndex === idx
                  ? "w-8 bg-amber-400 shadow-md shadow-amber-500/50"
                  : "w-2 bg-white/30 hover:bg-white/60"
              )}
              title={tx("goToSlide", { n: idx + 1 })}
              aria-label={tx("goToSlide", { n: idx + 1 })}
              aria-current={currentIndex === idx ? "true" : undefined}
            />
          ))}
        </div>

        <button
          onClick={handleNext}
          disabled={currentIndex === slides.length - 1}
          className="flex items-center gap-2 px-4 sm:px-6 py-2 sm:py-2 rounded-2xl bg-amber-500 hover:bg-amber-600 text-stone-950 font-black text-sm sm:text-base shadow-lg transition-all active:scale-95 disabled:opacity-30 disabled:pointer-events-none"
        >
          <span>{tx("next")}</span>
          <ChevronLeft size={20} className="ltr:rotate-180" />
        </button>
      </footer>
    </div>
  );
}
