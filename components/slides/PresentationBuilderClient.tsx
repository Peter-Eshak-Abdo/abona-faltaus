"use client";
import { AI_TIMEOUT_MS, fetchWithTimeout } from "@/lib/fetch-timeout";
import { labelFor } from "@/lib/labels";

import React, { useState, useEffect } from "react";
import {
  Sparkles,
  Presentation,
  Plus,
  Trash2,
  Play,
  Loader2,
  Layers,
} from "lucide-react";
import BackButton from "@/components/navigation/BackButton";
import { toast } from "sonner";
import { Slide, SlideTheme, SLIDE_THEMES } from "@/lib/slides/types";
import SlideEditor from "@/components/slides/SlideEditor";
import OfflineAiNotice from "@/components/OfflineAiNotice";
import PresentationView from "@/components/slides/PresentationView";
import { cn } from "@/lib/utils";
import { useLocale, useTranslations } from "next-intl";
import { errorMessage, serverMessage } from "@/lib/error-message";
import { useModalA11y } from "@/lib/use-modal-a11y";

const DEFAULT_SLIDES = (tx: (key: string) => string): Slide[] => ([
  {
    id: "slide-1",
    slideType: "cover",
    title: tx("trueLove"),
    subtitle: tx("anInteractiveLessonForSundaySchool"),
    points: [],
    notes: tx("openWithAQuestionWhenWas"),
    illustrationPrompt: tx("copticIconOfChristTheRedeemer"),
    backgroundTheme: "orthodox-dark",
  },
  {
    id: "slide-2",
    slideType: "verse",
    title: tx("goldenVerse"),
    points: [tx("loveIsNotOnlyAFeeling")],
    verse: {
      text: tx("byThisShallAllMenKnow"),
      ref: tx("john1335"),
    },
    notes: tx("repeatTheVerseTogetherThreeTimes"),
    illustrationPrompt: tx("christWashingHisDisciplesFeet"),
    backgroundTheme: "orthodox-dark",
  },
  {
    id: "slide-3",
    slideType: "content",
    title: tx("whatChristianLoveIsLike"),
    points: [
      tx("itGivesWithoutExpectingAnythingBack"),
      tx("itIncludesEveryoneEvenEnemies"),
      tx("itNeverFails1Cor13"),
    ],
    notes: tx("giveAnExampleOfForgivenessFrom"),
    illustrationPrompt: tx("iconOfStStephenPrayingFor"),
    backgroundTheme: "orthodox-dark",
  },
  {
    id: "slide-4",
    slideType: "quote",
    title: tx("sayingsOfTheFathers"),
    points: [],
    quote: {
      text: tx("loveIsTheTreeOfLife"),
      author: tx("stIsaacTheSyrian"),
    },
    notes: tx("explainHowLoveIsTheMother"),
    illustrationPrompt: tx("copticIconOfStIsaacThe"),
    backgroundTheme: "orthodox-dark",
  },
  {
    id: "slide-5",
    slideType: "activity",
    title: tx("practiceForThisWeek"),
    points: [
      tx("chooseSomeoneYouDisagreedWithSend"),
      tx("doASmallHiddenActOf"),
    ],
    notes: tx("askTheGroupToWriteThe"),
    illustrationPrompt: tx("copticSymbolOfLoveAndGiving"),
    backgroundTheme: "orthodox-dark",
  },
]);

interface PresentationBuilderProps {
  initialTitle?: string;
  initialContent?: string;
  isEmbedded?: boolean;
}

export default function PresentationBuilderClient({
  initialTitle,
  initialContent,
  isEmbedded = false,
}: PresentationBuilderProps = {}) {
  const tx = useTranslations("Slides");
  const locale = useLocale();
  const t = useTranslations('Slides');
  const [title, setTitle] = useState(initialTitle || tx("sundaySchoolLessonSlides"));
  const [globalTheme, setGlobalTheme] = useState<SlideTheme>("orthodox-dark");
  const [slides, setSlides] = useState<Slide[]>(() => DEFAULT_SLIDES(tx));
  const [activeSlideIndex, setActiveSlideIndex] = useState<number>(0);
  const [isPlaying, setIsPlaying] = useState<boolean>(false);

  // AI Modal Generation State
  const [isAiModalOpen, setIsAiModalOpen] = useState(false);
  const aiDialogRef = useModalA11y(() => setIsAiModalOpen(false), tx("createSlidesWithAI"));
  const [isGenerating, setIsGenerating] = useState(false);
  const [topic, setTopic] = useState(initialTitle || "");
  const [audience, setAudience] = useState(tx("prepAndSecondary"));
  const [slidesCount, setSlidesCount] = useState(6);
  const [style, setStyle] = useState(tx("interactiveAndSpiritual"));
  const [mainGoal, setMainGoal] = useState("");
  const [customNotes, setCustomNotes] = useState(initialContent || "");

  // Export State
  const [isExporting, setIsExporting] = useState(false);

  // Local Storage Save & Restore
  useEffect(() => {
    try {
      const saved = localStorage.getItem("coptic_slides_builder_state");
      if (saved) {
        const parsed = JSON.parse(saved);
        if (parsed.title) setTitle(parsed.title);
        if (parsed.theme) setGlobalTheme(parsed.theme);
        if (Array.isArray(parsed.slides) && parsed.slides.length > 0) {
          setSlides(parsed.slides);
        }
      }
    } catch (err) {
      console.warn("Could not load slides from localStorage", err);
    }
  }, []);

  const saveToLocal = (newSlides: Slide[], newTitle: string, newTheme: SlideTheme) => {
    try {
      localStorage.setItem(
        "coptic_slides_builder_state",
        JSON.stringify({
          title: newTitle,
          theme: newTheme,
          slides: newSlides,
          updatedAt: new Date().toISOString(),
        })
      );
    } catch (err) {
      console.warn("Failed saving slides", err);
    }
  };

  const handleUpdateCurrentSlide = (updated: Slide) => {
    const newSlides = [...slides];
    newSlides[activeSlideIndex] = updated;
    setSlides(newSlides);
    saveToLocal(newSlides, title, globalTheme);
  };

  const handleAddSlide = () => {
    const newSlide: Slide = {
      id: `slide-${Date.now()}`,
      slideType: "content",
      title: `${t('addSlide')} ${slides.length + 1}`,
      points: [tx("newPoint")],
      notes: "",
      illustrationPrompt: "",
      backgroundTheme: globalTheme,
    };
    const updated = [...slides, newSlide];
    setSlides(updated);
    setActiveSlideIndex(updated.length - 1);
    saveToLocal(updated, title, globalTheme);
    toast.success(t('slideAdded'));
  };

  const handleRemoveSlide = (index: number) => {
    if (slides.length <= 1) {
      toast.error(t('oneSlideMin'));
      return;
    }
    const updated = slides.filter((_, i) => i !== index);
    setSlides(updated);
    setActiveSlideIndex(Math.max(0, index - 1));
    saveToLocal(updated, title, globalTheme);
    toast.info(t('slideRemoved'));
  };

  const handleReorder = (from: number, to: number) => {
    if (to < 0 || to >= slides.length) return;
    const updated = [...slides];
    const [moved] = updated.splice(from, 1);
    updated.splice(to, 0, moved);
    setSlides(updated);
    setActiveSlideIndex(to);
    saveToLocal(updated, title, globalTheme);
  };

  // AI Generation Handler
  const handleGenerateWithAI = async () => {
    if (!topic.trim()) {
      toast.error(t('topicRequired'));
      return;
    }
    setIsGenerating(true);
    try {
      const res = await fetchWithTimeout("/api/slides/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          topic,
          targetAudience: audience,
          slidesCount,
          style,
          mainGoal,
          theme: globalTheme,
          customNotes,
        }),
      }, AI_TIMEOUT_MS);

      const json = await res.json();
      if (!res.ok || !json.data) {
        throw new Error(json.error || t('generateError'));
      }

      const generatedData = json.data;
      if (generatedData.presentationTitle) {
        setTitle(generatedData.presentationTitle);
      }
      if (Array.isArray(generatedData.slides) && generatedData.slides.length > 0) {
        setSlides(generatedData.slides);
        setActiveSlideIndex(0);
        saveToLocal(generatedData.slides, generatedData.presentationTitle || topic, globalTheme);
      }
      setIsAiModalOpen(false);
      toast.success(t('generateSuccess'));
    } catch (err) {
      toast.error(serverMessage(errorMessage(err), t('generateError')));
    } finally {
      setIsGenerating(false);
    }
  };

  // PPTX Export Handler
  // PPTX Export Handler
  const handleExportPPTX = async () => {
    setIsExporting(true);
    try {
      const res = await fetchWithTimeout("/api/slides/export-pptx", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title,
          theme: globalTheme,
          slides,
        }),
      }, AI_TIMEOUT_MS);

      if (!res.ok) {
        throw new Error(t('exportError'));
      }

      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `${title || "orthodox-presentation"}.pptx`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      toast.success(t('exportSuccess'));
    } catch (err) {
      toast.error(serverMessage(errorMessage(err), t('exportError')));
    } finally {
      setIsExporting(false);
    }
  };

  return (
    <div className={`min-h-screen bg-[#fdfbf7] dark:bg-zinc-950 text-[#2d1b18] dark:text-stone-100 flex flex-col font-sans ${isEmbedded ? 'pb-8' : ''}`}>
      {/* Top Header Navbar - Hidden when embedded */}
      {!isEmbedded && (
        <header className="bg-[#5c4538] dark:bg-zinc-900 text-[#e8cfae] px-4 py-2 sm:px-6 flex flex-wrap items-center justify-between gap-2 shadow-md sticky top-0 z-30 pt-[calc(env(safe-area-inset-top,0px)+8px)]">
          <div className="flex items-center gap-2">
            <BackButton
              className="p-2 hover:bg-white/10 rounded-xl transition-colors text-white flex items-center justify-center"
              iconSize={20}
              title={t('back')}
            />
            <div>
              <div className="flex items-center gap-2">
                <Presentation className="text-amber-400" size={20} />
                <h1 className="text-base sm:text-lg font-black">{t('title')}</h1>
              </div>
              <p className="text-xs text-[#f3e3cc] hidden sm:block">
                {t('subtitle')}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              onClick={() => setIsAiModalOpen(true)}
              className="flex items-center gap-2 bg-linear-to-r from-amber-500 to-yellow-600 hover:from-amber-600 hover:to-yellow-700 text-stone-950 font-black px-2 py-2 rounded-xl text-xs sm:text-sm shadow-md transition-all active:scale-95 cursor-pointer"
            >
              <Sparkles size={16} />
              <span>{t('generateAi')}</span>
            </button>

            <button
              onClick={() => setIsPlaying(true)}
              className="flex items-center gap-2 bg-emerald-600 hover:bg-emerald-700 text-white font-bold px-2 py-2 rounded-xl text-xs sm:text-sm shadow-md transition-all active:scale-95 cursor-pointer"
            >
              <Play size={16} />
              <span>{t('startPresentation')}</span>
            </button>
          </div>
        </header>
      )}

      {/* Main Workspace Area */}
      <div className="flex-1 max-w-7xl w-full mx-auto p-4 sm:p-6 flex flex-col gap-2">
        {/* Title, Global Theme & Actions Bar */}
        <div className="bg-white dark:bg-zinc-900 rounded-3xl p-2 sm:p-6 shadow-sm border border-stone-200/80 dark:border-zinc-800 flex flex-col md:flex-row gap-2 items-center justify-between">
          <input
            type="text"
            value={title}
            onChange={(e) => {
              setTitle(e.target.value);
              saveToLocal(slides, e.target.value, globalTheme);
            }}
            placeholder={t('titlePlaceholder')}
            className="w-full md:w-1/2 text-lg sm:text-xl font-black bg-transparent border-b-2 border-stone-200 dark:border-zinc-700 focus:border-amber-600 outline-none pb-4 text-[#2d1b18] dark:text-stone-100"
          />

          <div className="flex items-center gap-2 w-full md:w-auto justify-end flex-wrap">
            {/* Global Theme Selector */}
            <div className="flex items-center gap-2">
              <span className="text-xs font-bold text-stone-500 dark:text-stone-400">{t('globalTheme')}</span>
              <select
                aria-label={t('globalTheme')}
                value={globalTheme}
                onChange={(e) => {
                  const newTheme = e.target.value as SlideTheme;
                  setGlobalTheme(newTheme);
                  saveToLocal(slides, title, newTheme);
                }}
                className="text-xs font-bold bg-stone-100 dark:bg-zinc-800 border border-stone-200 dark:border-zinc-700 rounded-xl px-2 py-2 outline-none"
              >
                {Object.entries(SLIDE_THEMES).map(([key, item]) => (
                  <option key={key} value={key}>
                    {labelFor(item.name, locale)}
                  </option>
                ))}
              </select>
            </div>

            {/* Export PPTX Button */}
            <button
              onClick={handleExportPPTX}
              disabled={isExporting}
              className="flex items-center gap-2 px-2 py-2 bg-orange-600 hover:bg-orange-700 text-white rounded-xl text-xs sm:text-sm font-bold shadow-md transition-all active:scale-95 disabled:opacity-50 cursor-pointer"
            >
              {isExporting ? <Loader2 size={16} className="animate-spin" /> : <Presentation size={16} />}
              <span>{t('exportPptx')}</span>
            </button>
          </div>
        </div>

        {/* Slides Thumbnails Sidebar + Active Slide Editor Grid */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-2 items-start">
          {/* Thumbnails Navigator (Left/Right depending on RTL) */}
          <div className="lg:col-span-4 bg-white dark:bg-zinc-900 rounded-3xl p-2 shadow-sm border border-stone-200/80 dark:border-zinc-800 flex flex-col gap-2 max-h-[calc(100vh-250px)] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-stone-100 dark:border-zinc-800 pb-2">
              <div className="flex items-center gap-2 text-xs font-black text-stone-700 dark:text-stone-300">
                <Layers size={16} className="text-amber-600" />
                <span>{t('slidesCount', { count: slides.length })}</span>
              </div>
              <button
                onClick={handleAddSlide}
                className="flex items-center gap-1 text-xs font-bold px-2 py-1 bg-amber-500/10 hover:bg-amber-500/20 text-amber-800 dark:text-amber-300 rounded-xl transition cursor-pointer"
              >
                <Plus size={14} />
                <span>{t('addSlide')}</span>
              </button>
            </div>

            <div className="flex flex-col gap-2">
              {slides.map((s, idx) => {
                const isCurrent = idx === activeSlideIndex;
                const slideThemeKey = s.backgroundTheme || globalTheme;
                const themeConf = SLIDE_THEMES[slideThemeKey] || SLIDE_THEMES["orthodox-dark"];

                return (
                  <div
                    key={s.id}
                    onClick={() => setActiveSlideIndex(idx)}
                    className={cn(
                      "group p-2 rounded-2xl border transition-all cursor-pointer flex flex-col gap-2 select-none",
                      isCurrent
                        ? "border-amber-500 ring-2 ring-amber-500/30 bg-amber-50/50 dark:bg-zinc-800"
                        : "border-stone-200 dark:border-zinc-800 hover:border-stone-300 bg-stone-50 dark:bg-zinc-900/60"
                    )}
                  >
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-extrabold text-stone-600 dark:text-stone-300">
                        {idx + 1}. {s.title || t('untitledSlide')}
                      </span>
                      <div className="flex items-center gap-1 opacity-80 group-hover:opacity-100">
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            handleReorder(idx, idx - 1);
                          }}
                          disabled={idx === 0}
                          className="grid size-8 place-items-center hover:bg-stone-200 dark:hover:bg-zinc-700 rounded-md disabled:opacity-30"
                          title={tx("moveUp")}
                          aria-label={tx("moveUp")}
                        >
                          ▲
                        </button>
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            handleReorder(idx, idx + 1);
                          }}
                          disabled={idx === slides.length - 1}
                          className="grid size-8 place-items-center hover:bg-stone-200 dark:hover:bg-zinc-700 rounded-md disabled:opacity-30"
                          title={tx("moveDown")}
                          aria-label={tx("moveDown")}
                        >
                          ▼
                        </button>
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            handleRemoveSlide(idx);
                          }}
                          className="grid size-8 place-items-center hover:bg-red-100 dark:hover:bg-red-950 text-red-600 rounded-md"
                          title={tx("delete")}
                          aria-label={tx("deleteSlide")}
                        >
                          <Trash2 size={13} />
                        </button>
                      </div>
                    </div>

                    {/* Mini Preview Box */}
                    <div
                      className={cn(
                        "w-full h-16 rounded-xl p-2 flex flex-col justify-center border text-[10px] overflow-hidden leading-tight",
                        themeConf.bgClass
                      )}
                    >
                      <span className={cn("font-bold truncate", themeConf.titleColor)}>
                        {s.title}
                      </span>
                      <span className={cn("truncate opacity-80 text-[9px]", themeConf.textColor)}>
                        {s.slideType === "verse"
                          ? `« ${s.verse?.text || ""} »`
                          : s.slideType === "quote"
                          ? `"${s.quote?.text || ""}"`
                          : s.points?.[0] || s.subtitle || "..."}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Active Slide Editor Canvas */}
          <div className="lg:col-span-8 bg-white dark:bg-zinc-900 rounded-3xl p-4 sm:p-6 shadow-sm border border-stone-200/80 dark:border-zinc-800">
            {slides[activeSlideIndex] && (
              <SlideEditor
                slide={slides[activeSlideIndex]}
                slideIndex={activeSlideIndex}
                globalTheme={globalTheme}
                onUpdate={handleUpdateCurrentSlide}
              />
            )}
          </div>
        </div>
      </div>

      {/* Fullscreen Interactive Presentation Mode */}
      {isPlaying && (
        <PresentationView
          slides={slides}
          initialIndex={activeSlideIndex}
          globalTheme={globalTheme}
          onClose={() => setIsPlaying(false)}
        />
      )}

      {/* AI Presentation Generator Modal */}
      {isAiModalOpen && (
        <div ref={aiDialogRef} className="fixed inset-0 bg-black/60 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-white dark:bg-zinc-900 rounded-3xl p-6 max-w-lg w-full shadow-2xl border border-amber-200/50 dark:border-zinc-800 space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex justify-between items-center border-b border-stone-100 dark:border-zinc-800 pb-12">
              <div className="flex items-center gap-2">
                <div className="p-2 bg-amber-500/10 text-amber-600 rounded-xl">
                  <Sparkles size={20} />
                </div>
                <h3 className="text-lg font-black text-stone-900 dark:text-stone-100">
                  {tx("generateAPresentationWithAI")}
                </h3>
              </div>
              <button
                onClick={() => setIsAiModalOpen(false)}
                className="text-stone-400 hover:text-stone-700 dark:hover:text-stone-200 p-2"
              >
                ✕
              </button>
            </div>

            <div className="space-y-2">
              <div>
                <label className="text-xs font-bold text-stone-600 dark:text-stone-300 block mb-2">
                  {tx("topic")}
                </label>
                <input
                  type="text"
                  value={topic}
                  onChange={(e) => setTopic(e.target.value)}
                  placeholder={tx("eGHumilityNoahSArk")}
                  className="w-full bg-stone-50 dark:bg-zinc-800 border border-stone-200 dark:border-zinc-700 rounded-xl p-2 text-sm font-bold outline-none focus:border-amber-600"
                />
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="text-xs font-bold text-stone-600 dark:text-stone-300 block mb-2">
                    {tx("audience")}
                  </label>
                  <select
                    aria-label={tx("audience")}
                    value={audience}
                    onChange={(e) => setAudience(e.target.value)}
                    className="w-full bg-stone-50 dark:bg-zinc-800 border border-stone-200 dark:border-zinc-700 rounded-xl p-2 text-sm font-bold outline-none"
                  >
                    <option value={tx("kindergartenAndPrimary")}>{tx("kgGrade2")}</option>
                    <option value={tx("grades36")}>{tx("grades36")}</option>
                    <option value={tx("prep")}>{tx("prep")}</option>
                    <option value={tx("secondary")}>{tx("secondary")}</option>
                    <option value={tx("youthAndGraduates")}>{tx("youthAndGraduates")}</option>
                    <option value={tx("generalMeeting")}>{tx("congregation")}</option>
                    <option value={tx("servants")}>{tx("servants")}</option>
                  </select>
                </div>

                <div>
                  <label className="text-xs font-bold text-stone-600 dark:text-stone-300 block mb-4">
                    {tx("numberOfSlides")}
                  </label>
                  <select
                    aria-label={tx("numberOfSlides")}
                    value={slidesCount}
                    onChange={(e) => setSlidesCount(Number(e.target.value))}
                    className="w-full bg-stone-50 dark:bg-zinc-800 border border-stone-200 dark:border-zinc-700 rounded-xl p-2 text-sm font-bold outline-none"
                  >
                    <option value={5}>{tx("n5SlidesBrief")}</option>
                    <option value={6}>{tx("n6SlidesTypicalLesson")}</option>
                    <option value={8}>{tx("n8SlidesDetailed")}</option>
                    <option value={10}>{tx("n10SlidesLong")}</option>
                    <option value={15}>{tx("n15SlidesLonger")}</option>
                    <option value={20}>{tx("n20SlidesVeryLong")}</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="text-xs font-bold text-stone-600 dark:text-stone-300 block mb-4">
                    {tx("teachingStyle")}
                  </label>
                  <select
                    aria-label={tx("style")}
                    value={style}
                    onChange={(e) => setStyle(e.target.value)}
                    className="w-full bg-stone-50 dark:bg-zinc-800 border border-stone-200 dark:border-zinc-700 rounded-xl p-2 text-sm font-bold outline-none"
                  >
                    <option value={tx("interactiveAndSpiritual")}>{tx("interactiveAndSpiritual")}</option>
                    <option value={tx("simpleStorytelling")}>{tx("simpleStorytelling")}</option>
                    <option value={tx("theologicalStudy")}>{tx("theologicalStudy")}</option>
                    <option value={tx("questionsAndQuizzes")}>{tx("questionsAndQuizzes")}</option>
                  </select>
                </div>

                <div>
                  <label className="text-xs font-bold text-stone-600 dark:text-stone-300 block mb-4">
                    {tx("mainGoalOptional")}
                  </label>
                  <input
                    type="text"
                    value={mainGoal}
                    onChange={(e) => setMainGoal(e.target.value)}
                    placeholder={tx("eGEncourageDailyPrayer")}
                    className="w-full bg-stone-50 dark:bg-zinc-800 border border-stone-200 dark:border-zinc-700 rounded-xl p-2 text-sm font-bold outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="text-xs font-bold text-stone-600 dark:text-stone-300 block mb-4">
                  {tx("notesOrReferencesToFocusOn")}
                </label>
                <textarea
                  value={customNotes}
                  onChange={(e) => setCustomNotes(e.target.value)}
                  placeholder={tx("eGFocusOnStAnthony")}
                  rows={2}
                  className="w-full bg-stone-50 dark:bg-zinc-800 border border-stone-200 dark:border-zinc-700 rounded-xl p-2 text-xs font-medium outline-none resize-none"
                />
              </div>
            </div>

            <OfflineAiNotice />
            <div className="flex gap-2 justify-end pt-2 border-t border-stone-100 dark:border-zinc-800">
              <button
                onClick={() => setIsAiModalOpen(false)}
                className="px-4 py-2 text-stone-600 dark:text-stone-300 font-bold hover:bg-stone-100 dark:hover:bg-zinc-800 rounded-xl text-sm"
              >
                {tx("cancel")}
              </button>
              <button
                onClick={handleGenerateWithAI}
                disabled={isGenerating}
                className="flex items-center gap-2 px-4 py-2 bg-amber-600 hover:bg-amber-700 text-white rounded-xl text-sm font-bold shadow-md transition-all cursor-pointer"
              >
                {isGenerating ? (
                  <>
                    <Loader2 size={16} className="animate-spin" />
                    <span>{tx("creatingTheSlides")}</span>
                  </>
                ) : (
                  <>
                    <Sparkles size={16} />
                    <span>{tx("generateSlides")}</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
