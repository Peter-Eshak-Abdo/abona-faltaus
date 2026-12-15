"use client";
import { labelFor } from "@/lib/labels";
import { useLocale, useTranslations } from "next-intl";

import React from "react";
import {
  Sparkles,
  BookOpen,
  Quote,
  Target,
  FileText,
  Plus,
  Trash2,
  CheckCircle,
} from "lucide-react";
import { Slide, SlideTheme, SlideType, SLIDE_THEMES } from "@/lib/slides/types";
import { cn } from "@/lib/utils";

interface SlideEditorProps {
  slide: Slide;
  slideIndex: number;
  globalTheme: SlideTheme;
  onUpdate: (updated: Slide) => void;
}

export default function SlideEditor({
  slide,
  slideIndex,
  globalTheme,
  onUpdate,
}: SlideEditorProps) {
  const tx = useTranslations("Slides");
  const locale = useLocale();
  const activeTheme = slide.backgroundTheme || globalTheme;
  const themeConfig = SLIDE_THEMES[activeTheme] || SLIDE_THEMES["orthodox-dark"];

  const handleTitleChange = (val: string) => {
    onUpdate({ ...slide, title: val });
  };

  const handleSubtitleChange = (val: string) => {
    onUpdate({ ...slide, subtitle: val });
  };

  const handlePointChange = (index: number, val: string) => {
    const updated = [...slide.points];
    updated[index] = val;
    onUpdate({ ...slide, points: updated });
  };

  const handleAddPoint = () => {
    onUpdate({ ...slide, points: [...(slide.points || []), tx("newPoint2")] });
  };

  const handleRemovePoint = (index: number) => {
    onUpdate({ ...slide, points: slide.points.filter((_, i) => i !== index) });
  };

  const handleTypeChange = (newType: SlideType) => {
    const updated: Slide = { ...slide, slideType: newType };
    if (newType === "verse" && !updated.verse) {
      updated.verse = { text: tx("theLordIsMyShepherdI"), ref: tx("ps231") };
    }
    if (newType === "quote" && !updated.quote) {
      updated.quote = { text: tx("prayerIsTheKeyToHeaven"), author: tx("stJohnChrysostom") };
    }
    onUpdate(updated);
  };

  return (
    <div className="flex flex-col gap-4">
      {/* Slide Type & Theme Selectors */}
      <div className="bg-stone-50 dark:bg-zinc-900 border border-stone-200 dark:border-zinc-800 rounded-2xl p-2 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 flex-wrap">
          <span className="text-xs font-bold text-stone-500 dark:text-stone-300">{tx("slideType")}</span>
          {[
            { type: "cover", label: tx("cover"), icon: <Sparkles size={14} /> },
            { type: "content", label: tx("content"), icon: <FileText size={14} /> },
            { type: "verse", label: tx("verse"), icon: <BookOpen size={14} /> },
            { type: "quote", label: tx("saying"), icon: <Quote size={14} /> },
            { type: "activity", label: tx("activity"), icon: <Target size={14} /> },
            { type: "conclusion", label: tx("ending"), icon: <CheckCircle size={14} /> },
          ].map(({ type, label, icon }) => (
            <button
              key={type}
              type="button"
              onClick={() => handleTypeChange(type as SlideType)}
              aria-pressed={slide.slideType === type}
              className={cn(
                "flex items-center gap-2 text-xs font-bold px-2 py-2 rounded-xl border transition-all",
                slide.slideType === type
                  ? "bg-amber-700 text-white border-amber-700 shadow-sm"
                  : "bg-white dark:bg-zinc-800 text-stone-700 dark:text-stone-300 border-stone-200 dark:border-zinc-700 hover:border-amber-400"
              )}
            >
              {icon}
              <span>{label}</span>
            </button>
          ))}
        </div>

        {/* Individual Background Theme Override */}
        <div className="flex items-center gap-2">
          <span className="text-xs font-bold text-stone-500 dark:text-stone-300">{tx("theme")}</span>
          <select
            aria-label={tx("slideTheme")}
            value={slide.backgroundTheme || "default"}
            onChange={(e) =>
              onUpdate({
                ...slide,
                backgroundTheme: e.target.value === "default" ? undefined : (e.target.value as SlideTheme),
              })
            }
            className="text-xs font-bold bg-white dark:bg-zinc-800 border border-stone-200 dark:border-zinc-700 rounded-xl px-2 py-2 outline-none text-stone-800 dark:text-stone-200"
          >
            <option value="default">{tx("sameAsPresentation")}</option>
            {Object.entries(SLIDE_THEMES).map(([key, item]) => (
              <option key={key} value={key}>
                {labelFor(item.name, locale)}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* WYSIWYG Slide Canvas / Preview */}
      <div
        className={cn(
          "w-full aspect-16/9 rounded-3xl p-4 sm:p-8 border shadow-md flex flex-col justify-between transition-all duration-300 overflow-y-auto relative",
          themeConfig.bgClass
        )}
      >
        <div
          className={cn(
            "w-full h-full rounded-2xl p-4 sm:p-8 flex flex-col justify-between border",
            themeConfig.cardClass
          )}
        >
          {/* Header area */}
          <div className="space-y-4">
            <div className="flex justify-between items-center text-xs opacity-70">
              <span className={themeConfig.accentColor}>
                {slide.slideType.toUpperCase()} • {tx("slideN", { n: slideIndex + 1 })}
              </span>
              <span className={themeConfig.textColor}>{tx("abounaFaltaous")}</span>
            </div>

            {/* Editable Title */}
            <input
              type="text"
              value={slide.title}
              onChange={(e) => handleTitleChange(e.target.value)}
              placeholder={tx("slideTitle")}
              className={cn(
                "w-full bg-transparent border-b border-white/20 focus:border-amber-400 outline-none pb-4 font-black text-xl sm:text-2xl md:text-3xl",
                themeConfig.titleColor
              )}
            />

            {/* Subtitle if cover */}
            {slide.slideType === "cover" && (
              <input
                type="text"
                value={slide.subtitle || ""}
                onChange={(e) => handleSubtitleChange(e.target.value)}
                placeholder={tx("subtitle2")}
                className={cn(
                  "w-full bg-transparent border-b border-white/10 focus:border-amber-400 outline-none pb-4 font-medium text-sm sm:text-lg",
                  themeConfig.subtitleColor
                )}
              />
            )}
          </div>

          {/* Body Section for Verse */}
          {slide.slideType === "verse" && (
            <div className="space-y-2 my-auto">
              <textarea
                value={slide.verse?.text || ""}
                onChange={(e) =>
                  onUpdate({
                    ...slide,
                    verse: { text: e.target.value, ref: slide.verse?.ref || "" },
                  })
                }
                rows={2}
                placeholder={tx("goldenVerseText")}
                className={cn(
                  "w-full bg-black/20 rounded-xl p-2 border border-amber-400/30 text-lg sm:text-xl font-bold outline-none text-center resize-none",
                  themeConfig.accentColor
                )}
              />
              <input
                type="text"
                value={slide.verse?.ref || ""}
                onChange={(e) =>
                  onUpdate({
                    ...slide,
                    verse: { text: slide.verse?.text || "", ref: e.target.value },
                  })
                }
                placeholder={tx("referenceEGMt514")}
                className={cn(
                  "w-full bg-transparent border-b border-white/20 text-center font-bold text-sm outline-none",
                  themeConfig.titleColor
                )}
              />
            </div>
          )}

          {/* Body Section for Quote */}
          {slide.slideType === "quote" && (
            <div className="space-y-2 my-auto">
              <textarea
                value={slide.quote?.text || ""}
                onChange={(e) =>
                  onUpdate({
                    ...slide,
                    quote: { text: e.target.value, author: slide.quote?.author || "" },
                  })
                }
                rows={2}
                placeholder={tx("theSaintSSaying")}
                className={cn(
                  "w-full bg-black/20 rounded-xl p-2 border border-rose-400/30 text-base sm:text-xl font-bold italic outline-none text-center resize-none",
                  themeConfig.textColor
                )}
              />
              <input
                type="text"
                value={slide.quote?.author || ""}
                onChange={(e) =>
                  onUpdate({
                    ...slide,
                    quote: { text: slide.quote?.text || "", author: e.target.value },
                  })
                }
                placeholder={tx("saintSNameEGSt")}
                className={cn(
                  "w-full bg-transparent border-b border-white/20 text-center font-bold text-sm outline-none",
                  themeConfig.titleColor
                )}
              />
            </div>
          )}

          {/* Points list for standard slides */}
          {!["verse", "quote"].includes(slide.slideType) && (
            <div className="space-y-2 my-auto">
              {(slide.points || []).map((pt, pIdx) => (
                <div key={pIdx} className="flex items-center gap-2">
                  <span className={cn("text-base sm:text-xl", themeConfig.accentColor)}>✦</span>
                  <input
                    type="text"
                    value={pt}
                    onChange={(e) => handlePointChange(pIdx, e.target.value)}
                    placeholder={tx("point")}
                    className={cn(
                      "flex-1 bg-transparent border-b border-white/10 focus:border-amber-400 outline-none pb-2 text-sm sm:text-lg font-medium",
                      themeConfig.textColor
                    )}
                  />
                  <button
                    type="button"
                    onClick={() => handleRemovePoint(pIdx)}
                    className="text-stone-400 hover:text-red-400 p-2"
                    title={tx("deletePoint")}
                  >
                    <Trash2 size={14} />
                  </button>
                </div>
              ))}

              <button
                type="button"
                onClick={handleAddPoint}
                className="flex min-h-9 items-center gap-2 text-xs font-bold text-amber-400 hover:text-amber-300 mt-2"
              >
                <Plus size={14} />
                <span>{tx("addAPoint")}</span>
              </button>
            </div>
          )}

          {/* Footer of Slide */}
          <div className="flex justify-between items-center text-xs opacity-60 pt-2 border-t border-white/10">
            <span className={themeConfig.textColor}>
              {slide.illustrationPrompt ? `🎨 ${slide.illustrationPrompt}` : tx("sundaySchoolLessonContent")}
            </span>
          </div>
        </div>
      </div>

      {/* Speaker Notes & Illustration Prompt Settings */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
        <div className="bg-stone-50 dark:bg-zinc-900 border border-stone-200 dark:border-zinc-800 rounded-2xl p-2 space-y-2">
          <label className="text-xs font-bold text-stone-600 dark:text-stone-300 block">
            {tx("speakerNotes")}
          </label>
          <textarea
            value={slide.notes || ""}
            onChange={(e) => onUpdate({ ...slide, notes: e.target.value })}
            placeholder={tx("guidanceIdeasAndQuestionsThatOpen")}
            rows={2}
            className="w-full bg-white dark:bg-zinc-800 border border-stone-200 dark:border-zinc-700 rounded-xl p-2 text-xs font-medium outline-none resize-none"
          />
        </div>

        <div className="bg-stone-50 dark:bg-zinc-900 border border-stone-200 dark:border-zinc-800 rounded-2xl p-2 space-y-2">
          <label className="text-xs font-bold text-stone-600 dark:text-stone-300 block">
            {tx("suggestedCopticIconOrPicture")}
          </label>
          <div className="flex gap-2">
            <input
              type="text"
              value={slide.illustrationPrompt || ""}
              onChange={(e) => onUpdate({ ...slide, illustrationPrompt: e.target.value })}
              placeholder={tx("eGTheGoodShepherdThe")}
              className="flex-1 bg-white dark:bg-zinc-800 border border-stone-200 dark:border-zinc-700 rounded-xl p-2 text-xs font-medium outline-none"
            />
          </div>
        </div>
      </div>
    </div>
  );
}
