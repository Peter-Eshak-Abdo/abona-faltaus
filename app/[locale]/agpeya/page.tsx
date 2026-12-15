"use client";
import { copyWithToast, shareOrCopy } from "@/lib/share";
import ArLabel from "@/components/ArLabel";
import { labelFor } from "@/lib/labels";

import React, { useState, useEffect, useRef, useMemo } from "react";
import ReadingComfortToolbar from "@/components/a11y/ReadingComfortToolbar";
import BackButton from "@/components/navigation/BackButton";
import {
  BookOpen,
  Volume2,
  VolumeX,
  Share2,
  ChevronLeft,
  ChevronRight,
  ZoomIn,
  ZoomOut,
  Copy,
  Check,
  Sparkles,
  Clock,
  Play,
  Pause,
  CheckCircle2,
  Flame,
  ChevronDown,
  ChevronUp,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Slider } from "@/components/ui/slider";
import { cn } from "@/lib/utils";
import { toast } from "sonner";
import { AGPEYA_HOURS, AgpeyaPrayerHour } from "@/lib/agpeya-data";
import { useLocale, useTranslations } from "next-intl";

export default function AgpeyaPage() {
  const tx = useTranslations("AgpeyaUi");
  const locale = useLocale();
  const t = useTranslations('Agpeya');
  const [selectedHourId, setSelectedHourId] = useState<string>("baker");
  const [prayerMode, setPrayerMode] = useState<boolean>(false);
  const [autoScroll, setAutoScroll] = useState<boolean>(false);
  const [scrollSpeed, setScrollSpeed] = useState<number>(30); // pixels per interval
  const [fontSize, setFontSize] = useState<number>(18);
  const [completedSections, setCompletedSections] = useState<Record<string, boolean>>({});
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [isReadingSpeech, setIsReadingSpeech] = useState<boolean>(false);
  const [currentSectionTab, setCurrentSectionTab] = useState<string>("all");
  const [collapsedSections, setCollapsedSections] = useState<Record<string, boolean>>({});

  const contentContainerRef = useRef<HTMLDivElement>(null);
  const autoScrollIntervalRef = useRef<NodeJS.Timeout | null>(null);

  // Load saved preferences
  useEffect(() => {
    try {
      const savedFontSize = localStorage.getItem("agpeya_font_size");
      if (savedFontSize) setFontSize(Number(savedFontSize));

      const savedCompleted = localStorage.getItem("agpeya_completed_sections");
      if (savedCompleted) setCompletedSections(JSON.parse(savedCompleted));
    } catch (e) {
      console.error(e);
    }
  }, []);

  // Determine current active canonical hour by current time
  useEffect(() => {
    const hour = new Date().getHours();
    if (hour >= 6 && hour < 9) setSelectedHourId("baker");
    else if (hour >= 9 && hour < 12) setSelectedHourId("third");
    else if (hour >= 12 && hour < 15) setSelectedHourId("sixth");
    else if (hour >= 15 && hour < 17) setSelectedHourId("ninth");
    else if (hour >= 17 && hour < 19) setSelectedHourId("sunset");
    else if (hour >= 19 && hour < 23) setSelectedHourId("sleep");
    else setSelectedHourId("midnight");
  }, []);

  const currentHour = useMemo(
    () => AGPEYA_HOURS.find((h) => h.id === selectedHourId) || AGPEYA_HOURS[0],
    [selectedHourId]
  );

  // Auto-scroll logic
  useEffect(() => {
    if (autoScroll) {
      autoScrollIntervalRef.current = setInterval(() => {
        if (contentContainerRef.current) {
          contentContainerRef.current.scrollBy({
            top: 1.5,
            behavior: "smooth",
          });
        } else {
          window.scrollBy({
            top: 1.5,
            behavior: "smooth",
          });
        }
      }, Math.max(10, 80 - scrollSpeed));
    } else {
      if (autoScrollIntervalRef.current) clearInterval(autoScrollIntervalRef.current);
    }

    return () => {
      if (autoScrollIntervalRef.current) clearInterval(autoScrollIntervalRef.current);
    };
  }, [autoScroll, scrollSpeed]);

  // Handle TTS text to speech
  const toggleSpeech = (text: string) => {
    if (typeof window === "undefined" || !("speechSynthesis" in window)) {
      toast.error(t('audioNotSupported'));
      return;
    }

    if (isReadingSpeech) {
      window.speechSynthesis.cancel();
      setIsReadingSpeech(false);
      return;
    }

    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = "ar-EG";
    utterance.rate = 0.9;
    utterance.onend = () => setIsReadingSpeech(false);
    utterance.onerror = () => setIsReadingSpeech(false);
    window.speechSynthesis.speak(utterance);
    setIsReadingSpeech(true);
  };

  const handleCopy = async (id: string, text: string) => {
    if (!(await copyWithToast(text, t('copied')))) return;
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 2000);
  };

  const handleShare = async (title: string, text: string) => {
    const outcome = await shareOrCopy({ title, text: `${title}\n\n${text}\n\n${t('shareFooter')}` });
    if (outcome === "copied") toast.success(t('copied'));
  };

  const toggleSectionCompleted = (key: string) => {
    const next = { ...completedSections, [key]: !completedSections[key] };
    setCompletedSections(next);
    localStorage.setItem("agpeya_completed_sections", JSON.stringify(next));
  };

  const toggleCollapse = (key: string) => {
    setCollapsedSections((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const changeFontSize = (delta: number) => {
    const next = Math.min(32, Math.max(14, fontSize + delta));
    setFontSize(next);
    localStorage.setItem("agpeya_font_size", next.toString());
  };

  const getHourProgress = (hour: AgpeyaPrayerHour) => {
    const totalItems = 1 + hour.psalms.length + 1 + hour.litanies.length + 1;
    let done = 0;
    if (completedSections[`${hour.id}_intro`]) done++;
    hour.psalms.forEach((p) => {
      if (completedSections[`${hour.id}_psalm_${p.number}`]) done++;
    });
    if (completedSections[`${hour.id}_gospel`]) done++;
    hour.litanies.forEach((_, idx) => {
      if (completedSections[`${hour.id}_lit_${idx}`]) done++;
    });
    if (completedSections[`${hour.id}_conclusion`]) done++;
    return Math.round((done / totalItems) * 100);
  };

  const currentHourProgress = getHourProgress(currentHour);

  return (
    <div
      className={cn(
        "min-h-screen transition-colors duration-300 font-sans pb-4",
        prayerMode
          ? "bg-stone-950 text-stone-100"
          : "bg-linear-to-b from-amber-50/50 via-stone-50 to-amber-50/20 dark:from-zinc-950 dark:via-zinc-900 dark:to-zinc-950 text-stone-900 dark:text-zinc-100"
      )}
    >
      <ReadingComfortToolbar />
      {/* Top Floating Control Bar */}
      <header
        className={cn(
          "sticky top-0 z-40 backdrop-blur-md border-b px-2 py-2 transition-all duration-200",
          prayerMode
            ? "bg-black/80 border-stone-800 text-stone-200"
            : "bg-white/80 dark:bg-zinc-900/80 border-stone-200 dark:border-zinc-800 shadow-xs"
        )}
      >
        <div className="max-w-8xl mx-auto flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <BackButton
              className="p-2 rounded-lg hover:bg-stone-100 dark:hover:bg-zinc-800 text-stone-500 transition flex items-center justify-center"
              iconSize={18}
              title={t('back')}
            />
            <div className="flex items-center gap-2">
              <span className="text-xl font-black text-amber-700 dark:text-amber-500 flex items-center gap-2">
                <BookOpen size={20} />
                {t('title')}
              </span>
              <Badge
                variant="outline"
                className="hidden sm:inline-flex text-[11px] font-bold border-amber-600/40 text-amber-800 dark:text-amber-400 bg-amber-500/10"
              >
                <span lang="cop" dir="ltr" className="font-coptic">{currentHour.nameCoptic}</span>
              </Badge>
            </div>
          </div>

          <div className="flex items-center gap-2 sm:gap-2">
            {/* Prayer Mode Toggle */}
            <Button
              variant={prayerMode ? "default" : "outline"}
              aria-label={t('prayerMode')}
              aria-pressed={prayerMode}
              onClick={() => {
                setPrayerMode(!prayerMode);
                toast(prayerMode ? t('prayerModeOff') : t('prayerModeOn'));
              }}
              className={cn(
                "min-h-11 min-w-11 rounded-xl text-xs font-bold md:w-36",
                prayerMode
                  ? "bg-amber-600 hover:bg-amber-700 text-white"
                  : "border-amber-600/40 text-amber-800 dark:text-amber-400 hover:bg-amber-500/10"
              )}
            >
              <Flame size={15} className={prayerMode ? "text-amber-200 animate-pulse" : ""} />
              <span className="hidden md:inline">{t('prayerMode')}</span>
            </Button>

            {/* Font Size Adjusters */}
            <div className="flex items-center border border-stone-200 dark:border-zinc-700 rounded-xl overflow-hidden bg-stone-50 dark:bg-zinc-800">
              <button
                type="button"
                onClick={() => changeFontSize(2)}
                className="grid size-11 place-items-center hover:bg-stone-200 dark:hover:bg-zinc-700 transition"
                title={tx("largerText")}
              >
                <ZoomIn size={22} />
              </button>
              <span className="text-[11px] font-mono font-bold px-1 text-stone-600 dark:text-zinc-400">
                {fontSize}
              </span>
              <button
                type="button"
                onClick={() => changeFontSize(-2)}
                className="grid size-11 place-items-center hover:bg-stone-200 dark:hover:bg-zinc-700 transition"
                title={tx("smallerText")}
              >
                <ZoomOut size={22} />
              </button>
            </div>

            {/* Bookmark Current Hour */}
            {/* <button
              type="button"
              onClick={() => toggleBookmark(currentHour.id)}
              className="p-2 rounded-xl border border-stone-200 dark:border-zinc-700 hover:bg-stone-100 dark:hover:bg-zinc-800 transition"
              title={tx("savePrayer")}
            >
              {bookmarkedHours.includes(currentHour.id) ? (
                <BookmarkCheck size={16} className="text-amber-600" />
              ) : (
                <Bookmark size={16} className="text-stone-400" />
              )}
            </button> */}
          </div>
        </div>
      </header>

      {/* Main Content Area */}
      <div data-page-main className="max-w-8xl mx-auto px-2 pt-2 space-y-2">
        {/* Hours Selector Horizontal Bar */}
        {!prayerMode && (
          <section className="space-y-2">
            <div className="flex items-center justify-between px-4">
              <span className="text-xs font-bold text-stone-500 dark:text-zinc-400 flex items-center gap-2">
                <Clock size={13} />
                {t('hoursList')}:
              </span>
              <span className="text-xs font-bold text-amber-700 dark:text-amber-400">
                {t('progress', { percent: currentHourProgress })}
              </span>
            </div>

            <div className="flex items-center gap-2 overflow-x-auto pb-2 scrollbar-thin">
              {AGPEYA_HOURS.map((h) => {
                const isSelected = selectedHourId === h.id;
                const prog = getHourProgress(h);
                return (
                  <button
                    key={h.id}
                    onClick={() => {
                      setSelectedHourId(h.id);
                      window.scrollTo({ top: 0, behavior: "smooth" });
                    }}
                    className={cn(
                      "flex flex-col items-start min-w-[135px] p-2 rounded-2xl border text-right transition-all shrink-0 relative overflow-hidden",
                      isSelected
                        ? "bg-linear-to-br from-amber-700 to-amber-900 text-white border-amber-800 shadow-md scale-102"
                        : "bg-white dark:bg-zinc-900 border-stone-200 dark:border-zinc-800 text-stone-800 dark:text-zinc-200 hover:border-amber-400/50 hover:bg-stone-50 dark:hover:bg-zinc-800/80"
                    )}
                  >
                    <div className="flex items-center justify-between w-full">
                      <span className="text-xs font-black">{locale === "ar" ? h.nameAr : h.nameEn}</span>
                      <span
                        className={cn(
                          "text-[10px] font-mono",
                          isSelected ? "text-amber-100" : "text-stone-600 dark:text-zinc-400"
                        )}
                      >
                        {/^\d/.test(h.hourTime) ? h.hourTime.split(" ")[0] : ""}
                      </span>
                    </div>
                    <span
                      className={cn(
                        "text-[10px] line-clamp-1 mt-2 font-medium",
                        isSelected ? "text-amber-100/90" : "text-stone-500 dark:text-zinc-400"
                      )}
                    >
                      {locale === "ar" ? h.nameEn : <span lang="ar">{h.nameAr}</span>}
                    </span>

                    {/* Progress indicator line */}
                    <div className="w-full h-4 bg-black/10 dark:bg-white/10 rounded-full mt-2 overflow-hidden">
                      <div
                        className={cn(
                          "h-full rounded-full transition-all duration-300",
                          isSelected ? "bg-amber-300" : "bg-amber-600"
                        )}
                        style={{ width: `${prog}%` }}
                      />
                    </div>
                  </button>
                );
              })}
            </div>
          </section>
        )}

        {/* Current Hour Header Banner */}
        <Card
          className={cn(
            "border shadow-sm rounded-3xl overflow-hidden relative transition-all",
            prayerMode
              ? "bg-zinc-900/60 border-zinc-800"
              : "bg-linear-to-r from-amber-900 via-amber-800 to-amber-950 text-white border-amber-800/40"
          )}
        >
          <div className="absolute top-0 right-0 left-0 h-4 bg-linear-to-r from-amber-400 via-yellow-300 to-amber-500 opacity-70" />
          <CardContent className="p-4 sm:p-6 space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Badge className="bg-amber-500/20 text-amber-200 border-amber-400/30 text-xs px-2 py-2">
                  {tx("hourN", { n: currentHour.order })}
                </Badge>
                <Badge className="bg-white/10 text-stone-200 border-white/20 text-xs font-mono">
                  {labelFor(currentHour.hourTime, locale)}
                </Badge>
              </div>
              <span className="text-xs text-amber-200/80 font-mono tracking-widest">
                <span lang="cop" dir="ltr" className="font-coptic">{currentHour.nameCoptic}</span>
              </span>
            </div>

            <div>
              <h1 className="text-2xl sm:text-3xl font-black text-amber-100 tracking-tight">
                {locale === "ar" ? currentHour.nameAr : currentHour.nameEn}
              </h1>
              <p className="text-sm sm:text-base text-amber-200/90 font-medium mt-2">
                <ArLabel>{currentHour.themeAr}</ArLabel>
              </p>
            </div>

            {/* Quick Sections Navigation Filter */}
            <div className="pt-2 flex flex-wrap gap-2">
              {[
                { id: "all", label: t('sections.all') },
                { id: "intro", label: t('sections.intro') },
                { id: "gospel", label: t('sections.gospel') },
                { id: "litanies", label: t('sections.litanies') },
                { id: "conclusion", label: t('sections.conclusion') },
              ].map((tab) => (
                <button
                  key={tab.id}
                  onClick={() => setCurrentSectionTab(tab.id)}
                  className={cn(
                    "text-xs font-bold px-2 py-2 rounded-full transition-all border",
                    currentSectionTab === tab.id
                      ? "bg-white text-amber-950 border-white shadow-xs font-black"
                      : "bg-white/10 text-white/80 border-white/10 hover:bg-white/20"
                  )}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </CardContent>
        </Card>

        {/* Auto Scroll Floating Controls (When in Prayer Mode or active) */}
        <div
          className={cn(
            "flex flex-wrap items-center justify-between gap-2 p-2 rounded-2xl border transition-all text-xs font-bold",
            prayerMode
              ? "bg-zinc-900 border-zinc-800"
              : "bg-white dark:bg-zinc-900 border-stone-200 dark:border-zinc-800 shadow-sm"
          )}
        >
          <div className="flex items-center gap-2 flex-wrap">
            <Button
              variant="outline"
              // size="sm"
              onClick={() => setAutoScroll(!autoScroll)}
              className={cn(
                "rounded-xl text-xs font-bold gap-2 px-2 py-2 w-48",
                autoScroll
                  ? "bg-amber-600 text-white border-amber-600 hover:bg-amber-700"
                  : "border-stone-300 dark:border-zinc-700 text-stone-700 dark:text-zinc-300"
              )}
            >
              {autoScroll ? <Pause size={14} /> : <Play size={14} />}
              <span>{autoScroll ? tx("stopAutoScroll") : tx("autoScroll")}</span>
            </Button>

            {autoScroll && (
              <div className="flex items-center gap-2 bg-stone-100 dark:bg-zinc-800/80 px-2 py-2 rounded-xl border border-stone-200 dark:border-zinc-700/50">
                <span className="text-xs font-semibold text-stone-600 dark:text-zinc-300 shrink-0">
                  {tx("speed")} <span className="text-amber-600 dark:text-amber-400 font-bold font-mono">{scrollSpeed}</span>
                </span>
                <Slider
                  aria-label={tx("scrollSpeed")}
                  value={[scrollSpeed]}
                  onValueChange={(val) => setScrollSpeed(val[0])}
                  min={10}
                  max={70}
                  step={5}
                  className="w-24 sm:w-32 cursor-pointer"
                />
              </div>
            )}
          </div>

          <div className="flex items-center gap-2">
            <Button
              variant="ghost"
              // size="sm"
              onClick={() => {
                const fullPrayerText = [
                  ...currentHour.introduction.flatMap((i) => i.text),
                  ...currentHour.psalms.map((p) => `${p.title}: ${p.text}`),
                  currentHour.gospel.text,
                  ...currentHour.litanies.map((l) => `${l.title}: ${l.text}`),
                  ...currentHour.conclusion.flatMap((c) => c.text),
                ].join("\n\n");
                toggleSpeech(fullPrayerText);
              }}
              aria-label={isReadingSpeech ? tx("stopAudio") : tx("readAloud")}
              className="rounded-xl text-xs font-bold text-amber-700 dark:text-amber-400 hover:bg-amber-500/10 min-h-11 min-w-11 py-2 sm:w-48"
            >
              {isReadingSpeech ? <VolumeX size={14} /> : <Volume2 size={14} />}
              <span className="hidden sm:inline">
                {isReadingSpeech ? tx("stopAudio") : tx("readAloud")}
              </span>
            </Button>

            <Button
              variant="ghost"
              // size="sm"
              onClick={() => {
                const allKeys: Record<string, boolean> = {};
                allKeys[`${currentHour.id}_intro`] = true;
                currentHour.psalms.forEach((p) => {
                  allKeys[`${currentHour.id}_psalm_${p.number}`] = true;
                });
                allKeys[`${currentHour.id}_gospel`] = true;
                currentHour.litanies.forEach((_, idx) => {
                  allKeys[`${currentHour.id}_lit_${idx}`] = true;
                });
                allKeys[`${currentHour.id}_conclusion`] = true;
                setCompletedSections((prev) => ({ ...prev, ...allKeys }));
                toast.success(tx("theWholeHourIsMarkedAs"));
              }}
              aria-label={tx("markHourAsPrayed")}
              className="rounded-xl text-xs font-bold text-stone-600 dark:text-stone-300 hover:bg-stone-100 dark:hover:bg-zinc-800 min-h-11 min-w-11 py-2 sm:w-36"
            >
              <CheckCircle2 size={14} />
              <span className="hidden sm:inline">{tx("markHourAsPrayed")}</span>
            </Button>
          </div>
        </div>

        {/* 1. INTRODUCTION (مقدمة الصلاة، صلاة الشكر، المزمور الخمسون) */}
        {(currentSectionTab === "all" || currentSectionTab === "intro") && (
          <section className="space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b pb-2 border-amber-600/20">
              <h2 className="text-lg font-bold text-amber-800 dark:text-amber-400 flex items-center gap-2">
                <Sparkles size={18} />
                {tx("introductionToEveryHour")}
              </h2>
              <button
                onClick={() => toggleSectionCompleted(`${currentHour.id}_intro`)}
                className={cn(
                  "flex items-center gap-2 text-xs font-bold px-2 py-2 rounded-lg border transition",
                  completedSections[`${currentHour.id}_intro`]
                    ? "bg-emerald-600 text-white border-emerald-600"
                    : "border-stone-200 dark:border-zinc-700 text-stone-500 hover:bg-stone-100"
                )}
              >
                <Check size={13} />
                {completedSections[`${currentHour.id}_intro`] ? tx("read") : tx("markAsRead")}
              </button>
            </div>

            {currentHour.introduction.map((intro, idx) => (
              <Card
                key={idx}
                className={cn(
                  "border rounded-2xl shadow-xs transition-all",
                  prayerMode
                    ? "bg-zinc-900/80 border-zinc-800"
                    : "bg-white dark:bg-zinc-900 border-stone-200 dark:border-zinc-800"
                )}
              >
                <CardHeader className="py-2 px-4 border-b border-stone-100 dark:border-zinc-800/80 flex flex-row flex-wrap items-center justify-between gap-2">
                  <CardTitle lang="ar" dir="rtl" className="text-base font-bold text-amber-700 dark:text-amber-400">
                    {intro.title}
                  </CardTitle>
                  <div className="flex items-center gap-2">
                    <button
                      onClick={() => handleCopy(`intro_${idx}`, intro.text.join("\n\n"))}
                      className="grid size-11 place-items-center text-stone-500 hover:text-stone-700 dark:text-stone-400 dark:hover:text-stone-200 transition"
                      title={tx("copy")}
                    >
                      {copiedId === `intro_${idx}` ? (
                        <Check size={14} className="text-emerald-500" />
                      ) : (
                        <Copy size={14} />
                      )}
                    </button>
                    <button
                      onClick={() => toggleSpeech(intro.text.join(" "))}
                      className="grid size-11 place-items-center text-stone-500 hover:text-amber-600 dark:text-stone-400 transition"
                      title={tx("listen")}
                    >
                      <Volume2 size={14} />
                    </button>
                  </div>
                </CardHeader>
                <CardContent className="p-4 space-y-2">
                  {intro.text.map((p, pIdx) => (
                    <p
                      key={pIdx}
                      style={{ fontSize: `${fontSize}px` }}
                      lang="ar"
                     
                      className="leading-loose font-serif text-stone-800 dark:text-stone-200"
                    >
                      {p}
                    </p>
                  ))}
                </CardContent>
              </Card>
            ))}
          </section>
        )}

        {/* 2. PSALMS (المزامير) */}
        {(currentSectionTab === "all" || currentSectionTab === "intro") && (
          <section className="space-y-4 pt-2">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b pb-2 border-amber-600/20">
              <div className="flex items-center gap-2">
                <h2 className="text-lg font-bold text-amber-800 dark:text-amber-400 flex items-center gap-2">
                  <BookOpen size={18} />
                  {tx("psalmsOfHour", { count: currentHour.psalms.length })}
                </h2>
              </div>
            </div>

            <div className="space-y-4">
              {currentHour.psalms.map((psalm) => {
                const pKey = `${currentHour.id}_psalm_${psalm.number}`;
                const isDone = completedSections[pKey];
                const isCollapsed = collapsedSections[pKey];

                return (
                  <Card
                    key={psalm.number}
                    className={cn(
                      "border rounded-2xl shadow-xs transition-all",
                      isDone
                        ? "border-emerald-500/30 bg-emerald-50/10 dark:bg-emerald-950/10"
                        : prayerMode
                        ? "bg-zinc-900/80 border-zinc-800"
                        : "bg-white dark:bg-zinc-900 border-stone-200 dark:border-zinc-800"
                    )}
                  >
                    <CardHeader className="py-2 px-4 border-b border-stone-100 dark:border-zinc-800/80 flex flex-row flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <Badge
                          variant="outline"
                          className="font-mono text-xs text-amber-700 dark:text-amber-400 border-amber-600/30"
                        >
                          {tx("psalmN", { n: psalm.number })}
                        </Badge>
                        <CardTitle lang="ar" dir="rtl" className="text-base font-bold text-stone-800 dark:text-stone-200">
                          {psalm.title}
                        </CardTitle>
                      </div>

                      <div className="flex items-center gap-2">
                        <button
                          onClick={() => toggleSectionCompleted(pKey)}
                          className={cn(
                            "p-2 rounded-lg border text-xs transition flex items-center gap-2",
                            isDone
                              ? "bg-emerald-600 text-white border-emerald-600"
                              : "border-stone-200 dark:border-zinc-700 text-stone-400 hover:text-stone-700"
                          )}
                          title={tx("markAsRead")}
                        >
                          <Check size={13} />
                        </button>
                        <button
                          onClick={() => handleCopy(`psalm_${psalm.number}`, psalm.text)}
                          className="grid size-11 place-items-center text-stone-500 hover:text-stone-700 dark:text-stone-400 dark:hover:text-stone-200 transition"
                          title={tx("copyPsalm")}
                        >
                          {copiedId === `psalm_${psalm.number}` ? (
                            <Check size={14} className="text-emerald-500" />
                          ) : (
                            <Copy size={14} />
                          )}
                        </button>
                        <button
                          onClick={() => toggleSpeech(psalm.text)}
                          className="grid size-11 place-items-center text-stone-500 hover:text-amber-600 dark:text-stone-400 transition"
                          title={tx("listenToThePsalm")}
                        >
                          <Volume2 size={14} />
                        </button>
                        <button
                          onClick={() => toggleCollapse(pKey)}
                          className="grid size-11 place-items-center text-stone-500 hover:text-stone-700 dark:text-stone-400 transition"
                          title={isCollapsed ? tx("show") : tx("collapse")}
                        >
                          {isCollapsed ? <ChevronDown size={14} /> : <ChevronUp size={14} />}
                        </button>
                      </div>
                    </CardHeader>

                    {!isCollapsed && (
                      <CardContent className="p-4">
                        <p
                          style={{ fontSize: `${fontSize}px` }}
                          lang="ar"
                         
                          className="leading-loose font-serif text-stone-800 dark:text-stone-200 text-justify"
                        >
                          {psalm.text}
                        </p>
                      </CardContent>
                    )}
                  </Card>
                );
              })}
            </div>
          </section>
        )}

        {/* 3. GOSPEL (الإنجيل المقدس) */}
        {(currentSectionTab === "all" || currentSectionTab === "gospel") && (
          <section className="space-y-4 pt-2">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b pb-2 border-amber-600/20">
              <h2 className="text-lg font-bold text-amber-800 dark:text-amber-400 flex items-center gap-2">
                <Flame size={18} />
                {tx("holyGospelReading")}
              </h2>
              <button
                onClick={() => toggleSectionCompleted(`${currentHour.id}_gospel`)}
                className={cn(
                  "flex items-center gap-2 text-xs font-bold px-2 py-2 rounded-lg border transition",
                  completedSections[`${currentHour.id}_gospel`]
                    ? "bg-emerald-600 text-white border-emerald-600"
                    : "border-stone-200 dark:border-zinc-700 text-stone-500 hover:bg-stone-100"
                )}
              >
                <Check size={13} />
                {completedSections[`${currentHour.id}_gospel`] ? tx("read") : tx("markAsRead")}
              </button>
            </div>

            <Card
              className={cn(
                "border rounded-2xl shadow-xs transition-all relative overflow-hidden",
                prayerMode
                  ? "bg-zinc-900/90 border-amber-800/40"
                  : "bg-linear-to-b from-amber-50/40 to-white dark:from-zinc-900 dark:to-zinc-900 border-amber-200 dark:border-amber-900/40"
              )}
            >
              <div className="absolute top-0 right-0 bottom-0 w-2 bg-amber-600" />
              <CardHeader className="py-2 px-4 border-b border-stone-100 dark:border-zinc-800/80 flex flex-row flex-wrap items-center justify-between gap-2">
                <div>
                  <Badge className="bg-amber-700 text-white text-[11px] mb-4">
                    <ArLabel>{currentHour.gospel.reference}</ArLabel>
                  </Badge>
                  <CardTitle lang="ar" dir="rtl" className="text-base font-bold text-amber-900 dark:text-amber-300">
                    {currentHour.gospel.title}
                  </CardTitle>
                </div>

                <div className="flex items-center gap-4">
                  <button
                    onClick={() => handleCopy("gospel", currentHour.gospel.text)}
                    className="grid size-11 place-items-center text-stone-500 hover:text-stone-700 dark:text-stone-400 dark:hover:text-stone-200 transition"
                    title={tx("copyGospel")}
                  >
                    {copiedId === "gospel" ? (
                      <Check size={14} className="text-emerald-500" />
                    ) : (
                      <Copy size={14} />
                    )}
                  </button>
                  <button
                    onClick={() => toggleSpeech(currentHour.gospel.text)}
                    className="grid size-11 place-items-center text-stone-500 hover:text-amber-600 dark:text-stone-400 transition"
                    title={tx("listenToTheGospel")}
                  >
                    <Volume2 size={14} />
                  </button>
                  <button
                    onClick={() => handleShare(currentHour.gospel.title, currentHour.gospel.text)}
                    className="grid size-11 place-items-center text-stone-500 hover:text-stone-700 dark:text-stone-400 transition"
                    title={tx("shareGospel")}
                  >
                    <Share2 size={14} />
                  </button>
                </div>
              </CardHeader>
              <CardContent className="p-4">
                <div
                  style={{ fontSize: `${fontSize + 1}px` }}
                  lang="ar"
                 
                  className="leading-loose font-serif text-stone-900 dark:text-stone-100 whitespace-pre-line text-justify"
                >
                  {currentHour.gospel.text}
                </div>
              </CardContent>
            </Card>
          </section>
        )}

        {/* 4. LITANIES & TROPARIA (القطع والطلبات) */}
        {(currentSectionTab === "all" || currentSectionTab === "litanies") && (
          <section className="space-y-4 pt-2">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b pb-2 border-amber-600/20">
              <h2 className="text-lg font-bold text-amber-800 dark:text-amber-400 flex items-center gap-2">
                <Sparkles size={18} />
                {tx("litaniesAndPraisesOfTheHour")}
              </h2>
            </div>

            <div className="space-y-2">
              {currentHour.litanies.map((lit, idx) => {
                const litKey = `${currentHour.id}_lit_${idx}`;
                const isDone = completedSections[litKey];

                return (
                  <Card
                    key={idx}
                    className={cn(
                      "border rounded-2xl shadow-xs transition-all",
                      isDone
                        ? "border-emerald-500/30 bg-emerald-50/10 dark:bg-emerald-950/10"
                        : prayerMode
                        ? "bg-zinc-900/80 border-zinc-800"
                        : "bg-white dark:bg-zinc-900 border-stone-200 dark:border-zinc-800"
                    )}
                  >
                    <CardHeader className="py-2 px-4 border-b border-stone-100 dark:border-zinc-800/80 flex flex-row flex-wrap items-center justify-between gap-2">
                      <CardTitle lang="ar" dir="rtl" className="text-base font-bold text-amber-700 dark:text-amber-400">
                        {lit.title}
                      </CardTitle>
                      <div className="flex items-center gap-2">
                        <button
                          onClick={() => toggleSectionCompleted(litKey)}
                          className={cn(
                            "p-2 rounded-lg border text-xs transition flex items-center gap-2",
                            isDone
                              ? "bg-emerald-600 text-white border-emerald-600"
                              : "border-stone-200 dark:border-zinc-700 text-stone-400 hover:text-stone-700"
                          )}
                          title={tx("markAsRead")}
                        >
                          <Check size={13} />
                        </button>
                        <button
                          onClick={() => handleCopy(`lit_${idx}`, lit.text)}
                          className="grid size-11 place-items-center text-stone-500 hover:text-stone-700 dark:text-stone-400 transition"
                          title={tx("copyLitany")}
                        >
                          {copiedId === `lit_${idx}` ? (
                            <Check size={14} className="text-emerald-500" />
                          ) : (
                            <Copy size={14} />
                          )}
                        </button>
                        <button
                          onClick={() => toggleSpeech(lit.text)}
                          className="grid size-11 place-items-center text-stone-500 hover:text-amber-600 dark:text-stone-400 transition"
                          title={tx("listen")}
                        >
                          <Volume2 size={14} />
                        </button>
                      </div>
                    </CardHeader>
                    <CardContent className="p-4">
                      <p
                        style={{ fontSize: `${fontSize}px` }}
                        lang="ar"
                       
                        className="leading-loose font-serif text-stone-800 dark:text-stone-200 text-justify"
                      >
                        {lit.text}
                      </p>
                    </CardContent>
                  </Card>
                );
              })}
            </div>
          </section>
        )}

        {/* 5. CONCLUSION (كيريياليسون والختام والبركة) */}
        {(currentSectionTab === "all" || currentSectionTab === "conclusion") && (
          <section className="space-y-4 pt-2">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b pb-2 border-amber-600/20">
              <h2 className="text-lg font-bold text-amber-800 dark:text-amber-400 flex items-center gap-2">
                <CheckCircle2 size={18} />
                {tx("absolutionAndConclusion")}
              </h2>
              <button
                onClick={() => toggleSectionCompleted(`${currentHour.id}_conclusion`)}
                className={cn(
                  "flex items-center gap-2 text-xs font-bold px-2 py-2 rounded-lg border transition",
                  completedSections[`${currentHour.id}_conclusion`]
                    ? "bg-emerald-600 text-white border-emerald-600"
                    : "border-stone-200 dark:border-zinc-700 text-stone-500 hover:bg-stone-100"
                )}
              >
                <Check size={13} />
                {completedSections[`${currentHour.id}_conclusion`] ? tx("read") : tx("markAsRead")}
              </button>
            </div>

            {currentHour.conclusion.map((item, idx) => (
              <Card
                key={idx}
                className={cn(
                  "border rounded-2xl shadow-xs transition-all",
                  prayerMode
                    ? "bg-zinc-900/80 border-zinc-800"
                    : "bg-white dark:bg-zinc-900 border-stone-200 dark:border-zinc-800"
                )}
              >
                <CardHeader className="py-2 px-4 border-b border-stone-100 dark:border-zinc-800/80 flex flex-row flex-wrap items-center justify-between gap-2">
                  <CardTitle lang="ar" dir="rtl" className="text-base font-bold text-amber-700 dark:text-amber-400">
                    {item.title}
                  </CardTitle>
                  <div className="flex items-center gap-2">
                    <button
                      onClick={() => handleCopy(`concl_${idx}`, item.text.join("\n\n"))}
                      className="grid size-11 place-items-center text-stone-500 hover:text-stone-700 dark:text-stone-400 transition"
                      title={tx("copy")}
                    >
                      {copiedId === `concl_${idx}` ? (
                        <Check size={14} className="text-emerald-500" />
                      ) : (
                        <Copy size={14} />
                      )}
                    </button>
                    <button
                      onClick={() => toggleSpeech(item.text.join(" "))}
                      className="grid size-11 place-items-center text-stone-500 hover:text-amber-600 dark:text-stone-400 transition"
                      title={tx("listen")}
                    >
                      <Volume2 size={14} />
                    </button>
                  </div>
                </CardHeader>
                <CardContent className="p-4 space-y-2">
                  {item.text.map((p, pIdx) => (
                    <p
                      key={pIdx}
                      style={{ fontSize: `${fontSize}px` }}
                      lang="ar"
                     
                      className="leading-loose font-serif text-stone-800 dark:text-stone-200"
                    >
                      {p}
                    </p>
                  ))}
                </CardContent>
              </Card>
            ))}
          </section>
        )}

        {/* Bottom Navigation Buttons to next/prev canonical hours */}
        <section className="flex items-center pt-4 border-t justify-between gap-2 sm:justify-evenly border-stone-200 dark:border-zinc-800">
          {(() => {
            const currentIndex = AGPEYA_HOURS.findIndex((h) => h.id === currentHour.id);
            const prevHour = currentIndex > 0 ? AGPEYA_HOURS[currentIndex - 1] : null;
            const nextHour =
              currentIndex < AGPEYA_HOURS.length - 1 ? AGPEYA_HOURS[currentIndex + 1] : null;

            return (
              <>
                {prevHour ? (
                  <Button
                    variant="outline"
                    onClick={() => {
                      setSelectedHourId(prevHour.id);
                      window.scrollTo({ top: 0, behavior: "smooth" });
                    }}
                    className="h-auto min-h-11 w-40 max-w-[48%] shrink whitespace-normal rounded-2xl text-xs font-bold"
                  >
                    <ChevronRight size={16} className="ltr:rotate-180" />
                    <span>{locale === "ar" ? prevHour.nameAr : prevHour.nameEn}</span>
                  </Button>
                ) : (
                  <div />
                )}

                {nextHour && (
                  <Button
                    variant="outline"
                    onClick={() => {
                      setSelectedHourId(nextHour.id);
                      window.scrollTo({ top: 0, behavior: "smooth" });
                    }}
                    className="h-auto min-h-11 w-40 max-w-[48%] shrink whitespace-normal rounded-2xl text-xs font-bold"
                  >
                    <span>{locale === "ar" ? nextHour.nameAr : nextHour.nameEn}</span>
                    <ChevronLeft size={16} className="ltr:rotate-180" />
                  </Button>
                )}
              </>
            );
          })()}
        </section>
      </div>
    </div>
  );
}
