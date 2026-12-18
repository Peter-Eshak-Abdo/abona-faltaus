"use client";
import PageHeader from "@/components/shell/PageHeader";
import { PageShell } from "@/components/shell/PageShell";
import { copyWithToast, shareOrCopy } from "@/lib/share";
import ArLabel from "@/components/ArLabel";
import { labelFor } from "@/lib/labels";

import React, { useState, useEffect, useRef, useMemo } from "react";
import ReadingComfortToolbar from "@/components/a11y/ReadingComfortToolbar";
import {
  BookOpen,
  Volume2,
  VolumeX,
  Share2,
  ChevronLeft,
  ChevronRight,
  Copy,
  Check,
  Sparkles,
  Clock,
  Play,
  Pause,
  CheckCircle2,
  Flame,
  ChevronDown,
  ChevronUp
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Slider } from "@/components/ui/slider";
import { cn } from "@/lib/utils";
import { toast } from "@/lib/toast";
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
    <div>
      <PageHeader
        title={t("title")}
        subtitle={<span lang="cop" dir="ltr">{currentHour.nameCoptic}</span>}
        actions={
          <>
            <Button
              variant={prayerMode ? "default" : "ghost"}
              aria-label={t('prayerMode')}
              aria-pressed={prayerMode}
              title={t('prayerMode')}
              onClick={() => {
                setPrayerMode(!prayerMode);
                toast(prayerMode ? t('prayerModeOff') : t('prayerModeOn'));
              }}
              className="size-11 rounded-full px-0 md:w-auto md:px-4"
            >
              <Flame aria-hidden className="size-5" />
              <span className="hidden md:inline">{t('prayerMode')}</span>
            </Button>
            <ReadingComfortToolbar />
          </>
        }
      />

      <PageShell className="space-y-3">
        {/* Hours Selector Horizontal Bar */}
        {!prayerMode && (
          <section className="space-y-2">
            <div className="flex items-center justify-between px-4">
              <span className="text-xs font-bold text-muted-foreground flex items-center gap-2">
                <Clock size={13} />
                {t('hoursList')}:
              </span>
              <span className="text-xs font-bold text-primary-readable">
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
                      "flex flex-col items-start min-w-36 p-3 rounded-2xl border text-start transition-all shrink-0 relative overflow-hidden",
                      isSelected
                        ? "bg-primary text-primary-foreground border-transparent shadow-sm"
                        : "bg-card border-border text-foreground hover:border-primary/30 hover:bg-muted"
                    )}
                  >
                    <div className="flex items-center justify-between gap-3 w-full">
                      <span className="text-xs font-black">{locale === "ar" ? h.nameAr : h.nameEn}</span>
                      <span
                        className={cn(
                          "text-xs font-mono",
                          isSelected ? "text-primary-foreground" : "text-muted-foreground"
                        )}
                      >
                        {/^\d/.test(h.hourTime) ? h.hourTime.split(" ")[0] : ""}
                      </span>
                    </div>
                    <span
                      className={cn(
                        "text-xs line-clamp-1 mt-2 font-medium",
                        isSelected ? "text-primary-foreground" : "text-muted-foreground"
                      )}
                    >
                      {locale === "ar" ? h.nameEn : <span lang="ar">{h.nameAr}</span>}
                    </span>

                    {/* Progress indicator line */}
                    <div className="w-full h-1.5 bg-muted rounded-full mt-2 overflow-hidden">
                      <div
                        className={cn(
                          "h-full rounded-full transition-all duration-300",
                          isSelected ? "bg-accent" : "bg-primary"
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

        {/* Current hour */}
        <div className="space-y-3 rounded-2xl bg-primary p-4 text-primary-foreground shadow-sm sm:p-6">
          <p className="flex flex-wrap items-center justify-between gap-2 text-sm font-bold">
            <span>
              {tx("hourN", { n: currentHour.order })} · {labelFor(currentHour.hourTime, locale)}
            </span>
            <span lang="cop" dir="ltr">{currentHour.nameCoptic}</span>
          </p>
          <div>
            <h2 className="font-heading text-2xl font-bold leading-snug sm:text-3xl">{locale === "ar" ? currentHour.nameAr : currentHour.nameEn}</h2>
            <p className="mt-1 text-base leading-relaxed">
              <ArLabel>{currentHour.themeAr}</ArLabel>
            </p>
          </div>

          <div className="flex flex-wrap gap-2">
            {[
              { id: "all", label: t('sections.all') },
              { id: "intro", label: t('sections.intro') },
              { id: "gospel", label: t('sections.gospel') },
              { id: "litanies", label: t('sections.litanies') },
              { id: "conclusion", label: t('sections.conclusion') },
            ].map((tab) => (
              <button
                key={tab.id}
                type="button"
                aria-pressed={currentSectionTab === tab.id}
                onClick={() => setCurrentSectionTab(tab.id)}
                className="min-h-10 rounded-full border border-primary-foreground/40 px-4 text-sm font-bold transition-colors hover:bg-primary-foreground/15 aria-pressed:border-transparent aria-pressed:bg-card aria-pressed:text-card-foreground"
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        {/* Auto Scroll Floating Controls (When in Prayer Mode or active) */}
        <div
          className={cn(
            "flex flex-wrap items-center justify-between gap-2 p-2 rounded-2xl border transition-all text-xs font-bold",
            prayerMode
              ? "bg-card border-border"
              : "bg-card border-border shadow-sm"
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
                  ? "bg-primary text-primary-foreground border-transparent hover:bg-primary/90"
                  : "border-border text-foreground"
              )}
            >
              {autoScroll ? <Pause size={14} /> : <Play size={14} />}
              <span>{autoScroll ? tx("stopAutoScroll") : tx("autoScroll")}</span>
            </Button>

            {autoScroll && (
              <div className="flex items-center gap-2 bg-muted px-2 py-2 rounded-xl border border-border">
                <span className="text-xs font-semibold text-muted-foreground shrink-0">
                  {tx("speed")} <span className="text-primary-readable font-bold font-mono">{scrollSpeed}</span>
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
              className="rounded-xl text-xs font-bold text-primary-readable hover:bg-primary/15 min-h-11 min-w-11 py-2 sm:w-48"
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
              className="rounded-xl text-xs font-bold text-muted-foreground hover:bg-muted min-h-11 min-w-11 py-2 sm:w-36"
            >
              <CheckCircle2 size={14} />
              <span className="hidden sm:inline">{tx("markHourAsPrayed")}</span>
            </Button>
          </div>
        </div>

        {/* 1. INTRODUCTION (مقدمة الصلاة، صلاة الشكر، المزمور الخمسون) */}
        {(currentSectionTab === "all" || currentSectionTab === "intro") && (
          <section className="space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b pb-2 border-primary/30">
              <h2 className="text-lg font-bold text-primary-readable flex items-center gap-2">
                <Sparkles size={18} />
                {tx("introductionToEveryHour")}
              </h2>
              <button
                onClick={() => toggleSectionCompleted(`${currentHour.id}_intro`)}
                className={cn(
                  "flex items-center gap-2 text-xs font-bold px-2 py-2 rounded-lg border transition",
                  completedSections[`${currentHour.id}_intro`]
                    ? "bg-success text-success-foreground border-transparent"
                    : "border-border text-muted-foreground hover:bg-muted"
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
                    ? "bg-card border-border"
                    : "bg-card border-border"
                )}
              >
                <CardHeader className="py-2 px-4 border-b border-border flex flex-row flex-wrap items-center justify-between gap-2">
                  <CardTitle lang="ar" dir="rtl" className="text-base font-bold text-primary-readable">
                    {intro.title}
                  </CardTitle>
                  <div className="flex items-center gap-2">
                    <button
                      onClick={() => handleCopy(`intro_${idx}`, intro.text.join("\n\n"))}
                      className="grid size-11 place-items-center text-muted-foreground hover:text-foreground transition"
                      title={tx("copy")}
                    >
                      {copiedId === `intro_${idx}` ? (
                        <Check size={14} className="text-success" />
                      ) : (
                        <Copy size={14} />
                      )}
                    </button>
                    <button
                      onClick={() => toggleSpeech(intro.text.join(" "))}
                      className="grid size-11 place-items-center text-muted-foreground hover:text-primary-readable transition"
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
                      style={{ fontSize: "1.1875rem" }}
                      lang="ar"
                     
                      className="leading-loose font-serif text-foreground"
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
            <div className="flex flex-wrap items-center justify-between gap-2 border-b pb-2 border-primary/30">
              <div className="flex items-center gap-2">
                <h2 className="text-lg font-bold text-primary-readable flex items-center gap-2">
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
                        ? "border-success/30 bg-success/10"
                        : prayerMode
                        ? "bg-card border-border"
                        : "bg-card border-border"
                    )}
                  >
                    <CardHeader className="py-2 px-4 border-b border-border flex flex-row flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <Badge
                          variant="outline"
                          className="font-mono text-xs text-primary-readable border-primary/30"
                        >
                          {tx("psalmN", { n: psalm.number })}
                        </Badge>
                        <CardTitle lang="ar" dir="rtl" className="text-base font-bold text-foreground">
                          {psalm.title}
                        </CardTitle>
                      </div>

                      <div className="flex items-center gap-2">
                        <button
                          onClick={() => toggleSectionCompleted(pKey)}
                          className={cn(
                            "p-2 rounded-lg border text-xs transition flex items-center gap-2",
                            isDone
                              ? "bg-success text-success-foreground border-transparent"
                              : "border-border text-muted-foreground hover:text-foreground"
                          )}
                          title={tx("markAsRead")}
                        >
                          <Check size={13} />
                        </button>
                        <button
                          onClick={() => handleCopy(`psalm_${psalm.number}`, psalm.text)}
                          className="grid size-11 place-items-center text-muted-foreground hover:text-foreground transition"
                          title={tx("copyPsalm")}
                        >
                          {copiedId === `psalm_${psalm.number}` ? (
                            <Check size={14} className="text-success" />
                          ) : (
                            <Copy size={14} />
                          )}
                        </button>
                        <button
                          onClick={() => toggleSpeech(psalm.text)}
                          className="grid size-11 place-items-center text-muted-foreground hover:text-primary-readable transition"
                          title={tx("listenToThePsalm")}
                        >
                          <Volume2 size={14} />
                        </button>
                        <button
                          onClick={() => toggleCollapse(pKey)}
                          className="grid size-11 place-items-center text-muted-foreground hover:text-foreground transition"
                          title={isCollapsed ? tx("show") : tx("collapse")}
                        >
                          {isCollapsed ? <ChevronDown size={14} /> : <ChevronUp size={14} />}
                        </button>
                      </div>
                    </CardHeader>

                    {!isCollapsed && (
                      <CardContent className="p-4">
                        <p
                          style={{ fontSize: "1.1875rem" }}
                          lang="ar"
                         
                          className="leading-loose font-serif text-foreground text-justify"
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
            <div className="flex flex-wrap items-center justify-between gap-2 border-b pb-2 border-primary/30">
              <h2 className="text-lg font-bold text-primary-readable flex items-center gap-2">
                <Flame size={18} />
                {tx("holyGospelReading")}
              </h2>
              <button
                onClick={() => toggleSectionCompleted(`${currentHour.id}_gospel`)}
                className={cn(
                  "flex items-center gap-2 text-xs font-bold px-2 py-2 rounded-lg border transition",
                  completedSections[`${currentHour.id}_gospel`]
                    ? "bg-success text-success-foreground border-transparent"
                    : "border-border text-muted-foreground hover:bg-muted"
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
                  ? "bg-card border-primary/30"
                  : "bg-primary/10 border-primary/30"
              )}
            >
              <div className="absolute top-0 right-0 bottom-0 w-2 bg-primary" />
              <CardHeader className="py-2 px-4 border-b border-border flex flex-row flex-wrap items-center justify-between gap-2">
                <div>
                  <Badge className="bg-primary text-primary-foreground text-xs mb-4">
                    <ArLabel>{currentHour.gospel.reference}</ArLabel>
                  </Badge>
                  <CardTitle lang="ar" dir="rtl" className="text-base font-bold text-primary-readable">
                    {currentHour.gospel.title}
                  </CardTitle>
                </div>

                <div className="flex items-center gap-4">
                  <button
                    onClick={() => handleCopy("gospel", currentHour.gospel.text)}
                    className="grid size-11 place-items-center text-muted-foreground hover:text-foreground transition"
                    title={tx("copyGospel")}
                  >
                    {copiedId === "gospel" ? (
                      <Check size={14} className="text-success" />
                    ) : (
                      <Copy size={14} />
                    )}
                  </button>
                  <button
                    onClick={() => toggleSpeech(currentHour.gospel.text)}
                    className="grid size-11 place-items-center text-muted-foreground hover:text-primary-readable transition"
                    title={tx("listenToTheGospel")}
                  >
                    <Volume2 size={14} />
                  </button>
                  <button
                    onClick={() => handleShare(currentHour.gospel.title, currentHour.gospel.text)}
                    className="grid size-11 place-items-center text-muted-foreground hover:text-foreground transition"
                    title={tx("shareGospel")}
                  >
                    <Share2 size={14} />
                  </button>
                </div>
              </CardHeader>
              <CardContent className="p-4">
                <div
                  style={{ fontSize: "1.1875rem" }}
                  lang="ar"
                 
                  className="leading-loose font-serif text-foreground whitespace-pre-line text-justify"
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
            <div className="flex flex-wrap items-center justify-between gap-2 border-b pb-2 border-primary/30">
              <h2 className="text-lg font-bold text-primary-readable flex items-center gap-2">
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
                        ? "border-success/30 bg-success/10"
                        : prayerMode
                        ? "bg-card border-border"
                        : "bg-card border-border"
                    )}
                  >
                    <CardHeader className="py-2 px-4 border-b border-border flex flex-row flex-wrap items-center justify-between gap-2">
                      <CardTitle lang="ar" dir="rtl" className="text-base font-bold text-primary-readable">
                        {lit.title}
                      </CardTitle>
                      <div className="flex items-center gap-2">
                        <button
                          onClick={() => toggleSectionCompleted(litKey)}
                          className={cn(
                            "p-2 rounded-lg border text-xs transition flex items-center gap-2",
                            isDone
                              ? "bg-success text-success-foreground border-transparent"
                              : "border-border text-muted-foreground hover:text-foreground"
                          )}
                          title={tx("markAsRead")}
                        >
                          <Check size={13} />
                        </button>
                        <button
                          onClick={() => handleCopy(`lit_${idx}`, lit.text)}
                          className="grid size-11 place-items-center text-muted-foreground hover:text-foreground transition"
                          title={tx("copyLitany")}
                        >
                          {copiedId === `lit_${idx}` ? (
                            <Check size={14} className="text-success" />
                          ) : (
                            <Copy size={14} />
                          )}
                        </button>
                        <button
                          onClick={() => toggleSpeech(lit.text)}
                          className="grid size-11 place-items-center text-muted-foreground hover:text-primary-readable transition"
                          title={tx("listen")}
                        >
                          <Volume2 size={14} />
                        </button>
                      </div>
                    </CardHeader>
                    <CardContent className="p-4">
                      <p
                        style={{ fontSize: "1.1875rem" }}
                        lang="ar"
                       
                        className="leading-loose font-serif text-foreground text-justify"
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
            <div className="flex flex-wrap items-center justify-between gap-2 border-b pb-2 border-primary/30">
              <h2 className="text-lg font-bold text-primary-readable flex items-center gap-2">
                <CheckCircle2 size={18} />
                {tx("absolutionAndConclusion")}
              </h2>
              <button
                onClick={() => toggleSectionCompleted(`${currentHour.id}_conclusion`)}
                className={cn(
                  "flex items-center gap-2 text-xs font-bold px-2 py-2 rounded-lg border transition",
                  completedSections[`${currentHour.id}_conclusion`]
                    ? "bg-success text-success-foreground border-transparent"
                    : "border-border text-muted-foreground hover:bg-muted"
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
                    ? "bg-card border-border"
                    : "bg-card border-border"
                )}
              >
                <CardHeader className="py-2 px-4 border-b border-border flex flex-row flex-wrap items-center justify-between gap-2">
                  <CardTitle lang="ar" dir="rtl" className="text-base font-bold text-primary-readable">
                    {item.title}
                  </CardTitle>
                  <div className="flex items-center gap-2">
                    <button
                      onClick={() => handleCopy(`concl_${idx}`, item.text.join("\n\n"))}
                      className="grid size-11 place-items-center text-muted-foreground hover:text-foreground transition"
                      title={tx("copy")}
                    >
                      {copiedId === `concl_${idx}` ? (
                        <Check size={14} className="text-success" />
                      ) : (
                        <Copy size={14} />
                      )}
                    </button>
                    <button
                      onClick={() => toggleSpeech(item.text.join(" "))}
                      className="grid size-11 place-items-center text-muted-foreground hover:text-primary-readable transition"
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
                      style={{ fontSize: "1.1875rem" }}
                      lang="ar"
                     
                      className="leading-loose font-serif text-foreground"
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
        <section className="flex items-center pt-4 border-t justify-between gap-2 sm:justify-evenly border-border">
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
      </PageShell>
    </div>
  );
}
