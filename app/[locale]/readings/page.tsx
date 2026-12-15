"use client";
import { fetchWithTimeout } from "@/lib/fetch-timeout";
import ReadingSkeleton from "@/components/ReadingSkeleton";
import LoadFailed from "@/components/LoadFailed";
import { copyWithToast } from "@/lib/share";
import { speak, stop as stopTts } from "@/lib/audio/tts-player";
import { useTts } from "@/lib/audio/use-tts";

import React, { useRef, useState, useEffect, useEffectEvent } from "react";
import { sanitizeHtml } from "@/lib/sanitize-html";
import BackButton from "@/components/navigation/BackButton";
import { format } from "date-fns";
import { arEG, enGB } from "date-fns/locale";
import {
  Calendar as CalendarIcon,
  BookOpen,
  Loader2,
  Volume2,
  VolumeX,
  Bookmark,
  BookmarkCheck,
  ZoomIn,
  ZoomOut,
  Sun,
  Moon,
  Flame,
  Scroll,
  Church,
  ChevronLeft,
  ChevronRight,
  Copy,
  Check
} from "lucide-react";
import { Calendar } from "@/components/ui/calendar";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { cn } from "@/lib/utils";
import { getCopticDate, CopticDate, COPTIC_MONTHS, copticToGregorian } from "@/lib/coptic-date";
import { toast } from "sonner";
import { useLocale, useTranslations } from "next-intl";
import { isRtlLocale } from "@/i18n/routing";
import { egyptToday } from "@/lib/egypt-date";

interface SynaxariumEntry {
  titleAr: string;
  titleEn: string;
  textAr: string;
  textEn: string;
}

interface KatamarosResponse {
  title: string;
  season: string;
  titleEn?: string;
  dayTune: string;
  readings: {
    v_psalm: string;
    v_gospel: string;
    m_psalm: string;
    m_gospel: string;
    pauline: string;
    catholic: string;
    acts: string;
    l_psalm: string;
    l_gospel: string;
  };
  coptic_readings?: {
    v_psalm: string;
    v_gospel: string;
    m_psalm: string;
    m_gospel: string;
    pauline: string;
    catholic: string;
    acts: string;
    l_psalm: string;
    l_gospel: string;
  };
  synaxarium: SynaxariumEntry[];
}

export default function KatamarosPage() {
  const tx = useTranslations("ReadingsUi");
  const t = useTranslations('Readings');
  const locale = useLocale();
  const isRtl = isRtlLocale(locale);

  const [date, setDate] = useState<Date>(() => egyptToday());
  const [copticInfo, setCopticInfo] = useState<CopticDate | null>(null);
  const [loading, setLoading] = useState(false);
  const latestRequest = useRef(0);
  const [failed, setFailed] = useState(false);
  const [data, setData] = useState<KatamarosResponse | null>(null);
  const [readingsLang, setReadingsLang] = useState<"ar" | "cop">("ar");

  // Settings: Font Size & Audio & Bookmarks
  const [fontSize, setFontSize] = useState<number>(18);
  const [activeTab, setActiveTab] = useState<string>("all");
  const [bookmarkedSections, setBookmarkedSections] = useState<Record<string, boolean>>({});

  // Audio narration state
  // Read-aloud uses the shared player (chunked neural voice, offline cache, one sound at a time).
  const tts = useTts();
  const ttsActive = tts.key?.startsWith("readings:") ? tts.key.slice(9) : null;
  const playingKey = ttsActive && (tts.status === "playing" || tts.status === "paused") ? ttsActive : null;
  const audioLoading = ttsActive && tts.status === "loading" ? ttsActive : null;
  const ttsFailed = ttsActive !== null && tts.status === "error";
  useEffect(() => {
    if (ttsFailed) toast.error(t('audioError'));
  }, [ttsFailed, t]);

  // Coptic Date selector states
  const [showCopticPicker, setShowCopticPicker] = useState(false);
  const [selectedCopticYear, setSelectedCopticYear] = useState<number>(1740);
  const [selectedCopticMonth, setSelectedCopticMonth] = useState<number>(1);
  const [selectedCopticDay, setSelectedCopticDay] = useState<number>(1);

  // Load saved preferences
  useEffect(() => {
    const savedSize = localStorage.getItem("katamaros-font-size");
    if (savedSize) setFontSize(Number(savedSize));

    const savedLang = localStorage.getItem("katamaros-lang");
    if (savedLang === "ar" || savedLang === "cop") setReadingsLang(savedLang);

    const savedBookmarks = localStorage.getItem("katamaros-bookmarks");
    if (savedBookmarks) {
      try {
        setBookmarkedSections(JSON.parse(savedBookmarks));
      } catch {}
    }
  }, []);

  const updateFontSize = (delta: number) => {
    setFontSize((prev) => {
      const next = Math.min(Math.max(prev + delta, 14), 28);
      localStorage.setItem("katamaros-font-size", String(next));
      return next;
    });
  };

  const getTranslatedSeason = (season?: string) => {
    if (!season) return "";
    try {
      const key = season.toLowerCase();
      return t.has(`seasons.${key}`) ? t(`seasons.${key}`) : season;
    } catch {
      return season;
    }
  };

  const getTranslatedTune = (tune?: string) => {
    if (!tune) return "";
    try {
      const key = tune.toLowerCase();
      return t.has(`tunes.${key}`) ? t(`tunes.${key}`) : tune;
    } catch {
      return tune;
    }
  };

  const toggleBookmark = (key: string, title: string) => {
    setBookmarkedSections((prev) => {
      const updated = { ...prev, [key]: !prev[key] };
      localStorage.setItem("katamaros-bookmarks", JSON.stringify(updated));
      if (updated[key]) {
        toast.success(t('bookmarkSaved', { title }));
      } else {
        toast.info(t('bookmarkRemoved'));
      }
      return updated;
    });
  };

  const stopAudio = () => stopTts();

  const playNarration = (id: string, text: string) => {
    if (playingKey === id || audioLoading === id) {
      stopTts();
      return;
    }
    speak(text, { key: `readings:${id}` });
  };

  const fetchReadings = async (targetDate: Date) => {
    // Tapping through days quickly: only the last request may write to the screen.
    const request = ++latestRequest.current;
    const isLatest = () => request === latestRequest.current;
    setFailed(false);
    setLoading(true);
    stopAudio();

    try {
      const cDate = getCopticDate(targetDate);
      setCopticInfo(cDate);
      setSelectedCopticYear(cDate.year);
      setSelectedCopticMonth(cDate.month);
      setSelectedCopticDay(cDate.day);

      const isSunday = targetDate.getDay() === 0;
      const cacheKey = `katamaros_${cDate.month}_${cDate.day}_${isSunday ? "sun" : "wk"}`;

      // Check offline cache first
      try {
        const cached = localStorage.getItem(cacheKey);
        if (cached) {
          const parsed = JSON.parse(cached);
          if (parsed) {
            setData(parsed);
            setLoading(false);
          }
        }
      } catch {}

      // GET by local civil date: the server derives the Coptic day, and the service worker keeps the answer
      // for offline use.
      const iso = `${targetDate.getFullYear()}-${String(targetDate.getMonth() + 1).padStart(2, "0")}-${String(targetDate.getDate()).padStart(2, "0")}`;
      const res = await fetchWithTimeout(`/api/readings?date=${iso}`);
      if (!isLatest()) return;

      if (res.ok) {
        const json = await res.json();
        if (!isLatest()) return;
        setData(json);
        try {
          localStorage.setItem(cacheKey, JSON.stringify(json));
        } catch {}
      } else {
        // Only nullify if not already loaded from offline cache
        const cached = localStorage.getItem(cacheKey);
        if (!cached) {
          setData(null);
          setFailed(true);
        }
      }
    } catch {
      if (!isLatest()) return;
      const cDate = getCopticDate(targetDate);
      const isSunday = targetDate.getDay() === 0;
      const cacheKey = `katamaros_${cDate.month}_${cDate.day}_${isSunday ? "sun" : "wk"}`;
      try {
        const cached = localStorage.getItem(cacheKey);
        if (cached) {
          setData(JSON.parse(cached));
        } else {
          setData(null);
          setFailed(true);
        }
      } catch {
        setData(null);
        setFailed(true);
      }
    } finally {
      if (isLatest()) setLoading(false);
    }
  };

  const fetchReadingsEvent = useEffectEvent(fetchReadings);
  useEffect(() => {
    fetchReadingsEvent(date);
  }, [date]);

  const changeDateByDays = (days: number) => {
    const nextDate = new Date(date);
    nextDate.setDate(nextDate.getDate() + days);
    setDate(nextDate);
  };

  const handleCopticDateSubmit = () => {
    const cYear = selectedCopticYear || copticInfo?.year || 1740;
    const gregDate = copticToGregorian(cYear, selectedCopticMonth, selectedCopticDay);
    setDate(gregDate);
    setShowCopticPicker(false);
  };

  return (
    <div className="min-h-screen pb-4 bg-stone-50/50 dark:bg-zinc-950 text-stone-900 dark:text-zinc-100" dir={isRtl ? "rtl" : "ltr"}>

      {/* Hero Header */}
      <div className="border-b border-amber-900/10 dark:border-amber-500/10 bg-white/70 dark:bg-zinc-900/70 backdrop-blur-md sticky top-0 z-30 shadow-xs">
        <div className="container mx-auto px-2 py-2 max-w-6xl flex flex-col md:flex-row items-center justify-between gap-2">
          {/* Title & Coptic Date */}
          <div className="flex items-center gap-2">
            <BackButton
              className="p-2 bg-zinc-200 dark:bg-zinc-800 rounded-full hover:bg-zinc-300 dark:hover:bg-zinc-700 transition self-baseline inline-flex"
              iconSize={18}
              title={t('back')}
            />
            <div className="w-12 h-12 rounded-xl bg-amber-700/10 dark:bg-amber-500/10 text-amber-800 dark:text-amber-400 flex items-center justify-center font-bold">
              <Church className="w-10 h-10" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-lg font-bold text-amber-950 dark:text-amber-400">{t('title')}</h1>
                {copticInfo && (
                  <Badge variant="outline" className="text-amber-800 border-amber-700/30 dark:text-amber-300 text-xs font-semibold px-2">
                    {locale === "ar" ? copticInfo.formattedAr : copticInfo.formattedEn}
                  </Badge>
                )}
              </div>
              <p className="text-xs text-stone-500 dark:text-zinc-400 font-medium">
                {t('subtitle')}
              </p>
            </div>
          </div>

          {/* Quick Actions & Date Pickers */}
          <div className="flex items-center gap-2 flex-wrap justify-center">
            {/* Language Switcher */}
            <div className="flex bg-stone-100 dark:bg-zinc-800 rounded-lg p-2 border border-stone-200 dark:border-zinc-700 text-xs font-bold">
              <button
                onClick={() => {
                  setReadingsLang("ar");
                  localStorage.setItem("katamaros-lang", "ar");
                }}
                aria-pressed={readingsLang === "ar"}
                className={`min-h-9 px-2 py-1 rounded-md transition ${readingsLang === "ar" ? "bg-amber-700 text-white shadow-xs" : "text-stone-600 dark:text-zinc-300"}`}
              >
                {tx("arabic")}
              </button>
              <button
                onClick={() => {
                  setReadingsLang("cop");
                  localStorage.setItem("katamaros-lang", "cop");
                }}
                aria-pressed={readingsLang === "cop"}
                className={`min-h-9 px-2 py-1 rounded-md transition ${readingsLang === "cop" ? "bg-amber-700 text-white shadow-xs" : "text-stone-600 dark:text-zinc-300"}`}
              >
                {tx("coptic")}
              </button>
            </div>

            {/* Font Size Controls */}
            <div className="flex items-center bg-stone-100 dark:bg-zinc-800 rounded-lg p-2 border border-stone-200 dark:border-zinc-700">
              <button
                onClick={() => updateFontSize(-1)}
                className="p-1 hover:bg-stone-200 dark:hover:bg-zinc-700 rounded-md text-stone-600 dark:text-zinc-300 transition"
                title={t('zoomOut')}
              >
                <ZoomOut className="w-6 h-6" />
              </button>
              <span className="px-1 text-xs font-bold text-stone-700 dark:text-zinc-300 font-mono">{fontSize}</span>
              <button
                onClick={() => updateFontSize(1)}
                className="p-1 hover:bg-stone-200 dark:hover:bg-zinc-700 rounded-md text-stone-600 dark:text-zinc-300 transition"
                title={t('zoomIn')}
              >
                <ZoomIn className="w-6 h-6" />
              </button>
            </div>

            {/* Prev / Next Date Navigation */}
            <div className="flex items-center bg-stone-100 dark:bg-zinc-800 rounded-lg p-2 border border-stone-200 dark:border-zinc-700">
              <button
                onClick={() => changeDateByDays(1)}
                className="p-1 hover:bg-stone-200 dark:hover:bg-zinc-700 rounded-md text-stone-600 dark:text-zinc-300"
                title={t('nextDay')}
              >
                <ChevronRight className="ltr:rotate-180 w-6 h-6" />
              </button>
              <button
                onClick={() => setDate(new Date())}
                className="px-1 text-xs font-bold text-amber-800 dark:text-amber-400 hover:underline"
              >
                {t('todayBtn')}
              </button>
              <button
                onClick={() => changeDateByDays(-1)}
                className="p-1 hover:bg-stone-200 dark:hover:bg-zinc-700 rounded-md text-stone-600 dark:text-zinc-300"
                title={t('prevDay')}
              >
                <ChevronLeft className="ltr:rotate-180 w-6 h-6" />
              </button>
            </div>

            {/* Gregorian Date Picker */}
            <Popover>
              <PopoverTrigger asChild>
                <Button
                  variant="outline"
                  className="h-8 text-xs font-normal border-stone-200 dark:border-zinc-700 rounded-lg flex items-center gap-2 bg-white dark:bg-zinc-800 px-2"
                >
                  <CalendarIcon className="h-10 w-10 text-amber-700" />
                  <span>{format(date, "d MMM yyyy", { locale: locale === "ar" ? arEG : enGB })}</span>
                </Button>
              </PopoverTrigger>
              <PopoverContent className="w-auto p-0 rounded-xl shadow-xl" align="end">
                <Calendar
                  mode="single"
                  selected={date}
                  onSelect={(d) => d && setDate(d)}
                  initialFocus
                />
              </PopoverContent>
            </Popover>

            {/* Coptic Date Converter Modal / Popover */}
            <Popover open={showCopticPicker} onOpenChange={setShowCopticPicker}>
              <PopoverTrigger asChild>
                <Button
                  variant="outline"
                  className="h-8 text-xs font-semibold border-amber-700/30 text-amber-800 dark:text-amber-400 hover:bg-amber-50 dark:hover:bg-amber-950/30 rounded-lg px-2"
                >
                  {t('copticConverter')}
                </Button>
              </PopoverTrigger>
              <PopoverContent className="w-72 p-3 space-y-2 rounded-2xl shadow-xl bg-white dark:bg-zinc-900 border-amber-900/20" align="end">
                <div className="space-y-2">
                  <h4 className="text-xs font-bold text-amber-900 dark:text-amber-400">{t('chooseCopticDate')}</h4>
                  <p className="text-[11px] text-stone-500">{t('copticDateHint')}</p>
                </div>
                <div className="grid grid-cols-3 gap-2">
                  <div className="space-y-2">
                    <label className="text-[10px] font-semibold text-stone-600 dark:text-zinc-400">{t('copticDay')}</label>
                    <select
                      value={selectedCopticDay}
                      onChange={(e) => setSelectedCopticDay(Number(e.target.value))}
                      className="w-full text-xs p-2 rounded-lg border border-stone-200 dark:border-zinc-700 bg-stone-50 dark:bg-zinc-800"
                    >
                      {Array.from({ length: selectedCopticMonth === 13 ? 6 : 30 }, (_, i) => i + 1).map((d) => (
                        <option key={d} value={d}>
                          {d}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="space-y-2">
                    <label className="text-[10px] font-semibold text-stone-600 dark:text-zinc-400">{t('copticMonth')}</label>
                    <select
                      value={selectedCopticMonth}
                      onChange={(e) => setSelectedCopticMonth(Number(e.target.value))}
                      className="w-full text-xs p-2 rounded-lg border border-stone-200 dark:border-zinc-700 bg-stone-50 dark:bg-zinc-800"
                    >
                      {COPTIC_MONTHS.map((m) => (
                        <option key={m.id} value={m.id}>
                          {locale === "ar" ? m.nameAr : m.nameEn}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="space-y-2">
                    <label className="text-[10px] font-semibold text-stone-600 dark:text-zinc-400">{t('copticYear')}</label>
                    <select
                      value={selectedCopticYear}
                      onChange={(e) => setSelectedCopticYear(Number(e.target.value))}
                      className="w-full text-xs p-2 rounded-lg border border-stone-200 dark:border-zinc-700 bg-stone-50 dark:bg-zinc-800"
                    >
                      {Array.from({ length: 15 }, (_, i) => (copticInfo?.year || 1742) - 5 + i).map((yr) => (
                        <option key={yr} value={yr}>
                          {yr}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
                <Button
                  onClick={handleCopticDateSubmit}
                  className="w-full h-10 text-xs bg-amber-700 hover:bg-amber-800 text-white rounded-lg font-bold"
                >
                  {t('applyDate')}
                </Button>
              </PopoverContent>
            </Popover>
          </div>
        </div>
      </div>

      <div className="container mx-auto px-2 py-4 max-w-5xl space-y-2">
        {loading ? (
          <ReadingSkeleton label={t('loading')} />
        ) : failed ? (
          <LoadFailed onRetry={() => void fetchReadings(date)} />
        ) : data ? (
          <>
            {/* Header Banner with Season / Day Name */}
            <Card className="border-amber-900/10 dark:border-zinc-800 bg-linear-to-br from-amber-500/10 via-amber-700/5 to-transparent rounded-2xl shadow-sm overflow-hidden">
              <CardContent className="p-4 flex flex-col md:flex-row items-center justify-between gap-2 text-center md:text-right">
                <div className="space-y-2">
                  <div className="flex items-center justify-center md:justify-start gap-2 flex-wrap">
                    <h2 className="text-lg md:text-xl font-bold text-amber-950 dark:text-amber-300">
                      {(locale === "ar" ? data.title : data.titleEn) || t('todayReadings')}
                    </h2>
                    {data.dayTune && (
                      <Badge className="bg-amber-700/20 text-amber-900 dark:text-amber-300 hover:bg-amber-700/30 border-0 text-xs">
                        {getTranslatedTune(data.dayTune)}
                      </Badge>
                    )}
                  </div>
                  {data.season && (
                    <p className="text-xs text-stone-600 dark:text-zinc-400">
                      {t('seasonLabel')}: <span className="font-semibold text-amber-800 dark:text-amber-400">{getTranslatedSeason(data.season)}</span>
                    </p>
                  )}
                </div>
                <div className="text-xs text-stone-500 dark:text-zinc-400 font-medium">
                  {format(date, "EEEE d MMMM yyyy", { locale: locale === "ar" ? arEG : enGB })}
                </div>
              </CardContent>
            </Card>

            {/* Category Navigation Tabs */}
            {(() => {
              const currentReadings = (readingsLang === "cop" && data.coptic_readings) ? data.coptic_readings : data.readings;
              return (
            <Tabs value={activeTab} onValueChange={setActiveTab} dir={isRtl ? "rtl" : "ltr"} className="w-full">
              <TabsList className="w-full flex flex-wrap h-auto gap-2 bg-stone-100/80 dark:bg-zinc-900/80 p-2 rounded-xl border border-stone-200/80 dark:border-zinc-800">
                <TabsTrigger value="all" className="flex-1 min-w-[70px] text-xs font-semibold rounded-lg py-2">
                  {t('tabs.all')}
                </TabsTrigger>
                <TabsTrigger value="vespers" className="flex-1 min-w-[70px] text-xs font-semibold rounded-lg py-2">
                  {t('tabs.vespers')}
                </TabsTrigger>
                <TabsTrigger value="matins" className="flex-1 min-w-[70px] text-xs font-semibold rounded-lg py-2">
                  {t('tabs.matins')}
                </TabsTrigger>
                <TabsTrigger value="epistles" className="flex-1 min-w-[70px] text-xs font-semibold rounded-lg py-2">
                  {t('tabs.epistles')}
                </TabsTrigger>
                <TabsTrigger value="synaxarium" className="flex-1 min-w-[70px] text-xs font-semibold rounded-lg py-2">
                  {t('tabs.synaxarium', { count: data.synaxarium?.length || 0 })}
                </TabsTrigger>
                <TabsTrigger value="liturgy" className="flex-1 min-w-[70px] text-xs font-semibold rounded-lg py-2">
                  {t('tabs.liturgy')}
                </TabsTrigger>
              </TabsList>

              {/* All Sections */}
              <TabsContent value="all" className="space-y-1 mt-2">
                {/* 1. رفع بخور عشية */}
                {(currentReadings.v_psalm || currentReadings.v_gospel) && (
                  <SectionBlock title={tx("vespersRaisingOfIncense")} icon={<Moon className="w-10 h-10 text-indigo-500" />}>
                    <ReadingItem
                      id="v_psalm"
                      title={readingsLang === "cop" ? tx("vespersPsalm2") : tx("vespersPsalm")}
                      content={currentReadings.v_psalm}
                      fontSize={fontSize}
                      isPlaying={playingKey === "v_psalm"}
                      isLoadingAudio={audioLoading === "v_psalm"}
                      isBookmarked={!!bookmarkedSections["v_psalm"]}
                      onPlay={() => playNarration("v_psalm", currentReadings.v_psalm)}
                      onBookmark={() => toggleBookmark("v_psalm", tx("vespersPsalm"))}
                    />
                    <ReadingItem
                      id="v_gospel"
                      title={readingsLang === "cop" ? tx("vespersGospel2") : tx("vespersGospel")}
                      content={currentReadings.v_gospel}
                      fontSize={fontSize}
                      isPlaying={playingKey === "v_gospel"}
                      isLoadingAudio={audioLoading === "v_gospel"}
                      isBookmarked={!!bookmarkedSections["v_gospel"]}
                      onPlay={() => playNarration("v_gospel", currentReadings.v_gospel)}
                      onBookmark={() => toggleBookmark("v_gospel", tx("vespersGospel"))}
                      highlight
                    />
                  </SectionBlock>
                )}

                {/* 2. رفع بخور باكر */}
                {(currentReadings.m_psalm || currentReadings.m_gospel) && (
                  <SectionBlock title={tx("matinsRaisingOfIncense")} icon={<Sun className="w-8 h-8 text-amber-500" />}>
                    <ReadingItem
                      id="m_psalm"
                      title={readingsLang === "cop" ? tx("matinsPsalm2") : tx("matinsPsalm")}
                      content={currentReadings.m_psalm}
                      fontSize={fontSize}
                      isPlaying={playingKey === "m_psalm"}
                      isLoadingAudio={audioLoading === "m_psalm"}
                      isBookmarked={!!bookmarkedSections["m_psalm"]}
                      onPlay={() => playNarration("m_psalm", currentReadings.m_psalm)}
                      onBookmark={() => toggleBookmark("m_psalm", tx("matinsPsalm"))}
                    />
                    <ReadingItem
                      id="m_gospel"
                      title={readingsLang === "cop" ? tx("matinsGospel2") : tx("matinsGospel")}
                      content={currentReadings.m_gospel}
                      fontSize={fontSize}
                      isPlaying={playingKey === "m_gospel"}
                      isLoadingAudio={audioLoading === "m_gospel"}
                      isBookmarked={!!bookmarkedSections["m_gospel"]}
                      onPlay={() => playNarration("m_gospel", currentReadings.m_gospel)}
                      onBookmark={() => toggleBookmark("m_gospel", tx("matinsGospel"))}
                      highlight
                    />
                  </SectionBlock>
                )}

                {/* 3. الرسائل والإبركسيس */}
                {(currentReadings.pauline || currentReadings.catholic || currentReadings.acts) && (
                  <SectionBlock title={tx("epistlesAndActs")} icon={<Scroll className="w-8 h-8 text-emerald-600" />}>
                    <ReadingItem
                      id="pauline"
                      title={readingsLang === "cop" ? tx("paulineEpistle2") : tx("paulineEpistle")}
                      content={currentReadings.pauline}
                      fontSize={fontSize}
                      isPlaying={playingKey === "pauline"}
                      isLoadingAudio={audioLoading === "pauline"}
                      isBookmarked={!!bookmarkedSections["pauline"]}
                      onPlay={() => playNarration("pauline", currentReadings.pauline)}
                      onBookmark={() => toggleBookmark("pauline", tx("thePaulineEpistle"))}
                    />
                    <ReadingItem
                      id="catholic"
                      title={readingsLang === "cop" ? tx("catholicEpistle2") : tx("catholicEpistle")}
                      content={currentReadings.catholic}
                      fontSize={fontSize}
                      isPlaying={playingKey === "catholic"}
                      isLoadingAudio={audioLoading === "catholic"}
                      isBookmarked={!!bookmarkedSections["catholic"]}
                      onPlay={() => playNarration("catholic", currentReadings.catholic)}
                      onBookmark={() => toggleBookmark("catholic", tx("theCatholicEpistle"))}
                    />
                    <ReadingItem
                      id="acts"
                      title={readingsLang === "cop" ? tx("praxis") : tx("praxisActs")}
                      content={currentReadings.acts}
                      fontSize={fontSize}
                      isPlaying={playingKey === "acts"}
                      isLoadingAudio={audioLoading === "acts"}
                      isBookmarked={!!bookmarkedSections["acts"]}
                      onPlay={() => playNarration("acts", currentReadings.acts)}
                      onBookmark={() => toggleBookmark("acts", tx("thePraxis"))}
                    />
                  </SectionBlock>
                )}

                {/* 4. السنكسار اليومي */}
                {data.synaxarium && data.synaxarium.length > 0 && (
                  <SectionBlock title={tx("synaxariumSaintsAndMartyrs")} icon={<Flame className="w-8 h-8 text-red-500" />}>
                    <div className="space-y-12">
                      {data.synaxarium.map((item, idx) => (
                        <SynaxariumCard
                          key={idx}
                          item={item}
                          fontSize={fontSize}
                          isPlaying={playingKey === `synax_${idx}`}
                          isLoadingAudio={audioLoading === `synax_${idx}`}
                          onPlay={() => playNarration(`synax_${idx}`, item.textAr || item.textEn)}
                        />
                      ))}
                    </div>
                  </SectionBlock>
                )}

                {/* 5. مزمور وإنجيل القداس */}
                {(currentReadings.l_psalm || currentReadings.l_gospel) && (
                  <SectionBlock title={tx("divineLiturgyReadings")} icon={<Church className="w-8 h-8 text-amber-700" />}>
                    <ReadingItem
                      id="l_psalm"
                      title={readingsLang === "cop" ? tx("liturgyPsalm2") : tx("liturgyPsalm")}
                      content={currentReadings.l_psalm}
                      fontSize={fontSize}
                      isPlaying={playingKey === "l_psalm"}
                      isLoadingAudio={audioLoading === "l_psalm"}
                      isBookmarked={!!bookmarkedSections["l_psalm"]}
                      onPlay={() => playNarration("l_psalm", currentReadings.l_psalm)}
                      onBookmark={() => toggleBookmark("l_psalm", tx("liturgyPsalm"))}
                    />
                    <ReadingItem
                      id="l_gospel"
                      title={readingsLang === "cop" ? tx("liturgyGospel2") : tx("liturgyGospel")}
                      content={currentReadings.l_gospel}
                      fontSize={fontSize}
                      isPlaying={playingKey === "l_gospel"}
                      isLoadingAudio={audioLoading === "l_gospel"}
                      isBookmarked={!!bookmarkedSections["l_gospel"]}
                      onPlay={() => playNarration("l_gospel", currentReadings.l_gospel)}
                      onBookmark={() => toggleBookmark("l_gospel", tx("theLiturgyGospel"))}
                      highlight
                    />
                  </SectionBlock>
                )}
              </TabsContent>

              {/* Vespers Tab */}
              <TabsContent value="vespers" className="space-y-4 mt-4">
                {currentReadings.v_psalm || currentReadings.v_gospel ? (
                  <>
                    <ReadingItem
                      id="v_psalm"
                      title={readingsLang === "cop" ? tx("vespersPsalm2") : tx("vespersPsalm")}
                      content={currentReadings.v_psalm}
                      fontSize={fontSize}
                      isPlaying={playingKey === "v_psalm"}
                      isLoadingAudio={audioLoading === "v_psalm"}
                      isBookmarked={!!bookmarkedSections["v_psalm"]}
                      onPlay={() => playNarration("v_psalm", currentReadings.v_psalm)}
                      onBookmark={() => toggleBookmark("v_psalm", tx("vespersPsalm"))}
                    />
                    <ReadingItem
                      id="v_gospel"
                      title={readingsLang === "cop" ? tx("vespersGospel2") : tx("vespersGospel")}
                      content={currentReadings.v_gospel}
                      fontSize={fontSize}
                      isPlaying={playingKey === "v_gospel"}
                      isLoadingAudio={audioLoading === "v_gospel"}
                      isBookmarked={!!bookmarkedSections["v_gospel"]}
                      onPlay={() => playNarration("v_gospel", currentReadings.v_gospel)}
                      onBookmark={() => toggleBookmark("v_gospel", tx("vespersGospel"))}
                      highlight
                    />
                  </>
                ) : (
                  <div className="text-center py-2 bg-white dark:bg-zinc-900 rounded-2xl border border-stone-200 dark:border-zinc-800 text-stone-500 text-sm">
                    {tx("thereIsNoVespersOnThis")}
                  </div>
                )}
              </TabsContent>

              {/* Matins Tab */}
              <TabsContent value="matins" className="space-y-4 mt-4">
                <ReadingItem
                  id="m_psalm"
                  title={readingsLang === "cop" ? tx("matinsPsalm2") : tx("matinsPsalm")}
                  content={currentReadings.m_psalm}
                  fontSize={fontSize}
                  isPlaying={playingKey === "m_psalm"}
                  isLoadingAudio={audioLoading === "m_psalm"}
                  isBookmarked={!!bookmarkedSections["m_psalm"]}
                  onPlay={() => playNarration("m_psalm", currentReadings.m_psalm)}
                  onBookmark={() => toggleBookmark("m_psalm", tx("matinsPsalm"))}
                />
                <ReadingItem
                  id="m_gospel"
                  title={readingsLang === "cop" ? tx("matinsGospel2") : tx("matinsGospel")}
                  content={currentReadings.m_gospel}
                  fontSize={fontSize}
                  isPlaying={playingKey === "m_gospel"}
                  isLoadingAudio={audioLoading === "m_gospel"}
                  isBookmarked={!!bookmarkedSections["m_gospel"]}
                  onPlay={() => playNarration("m_gospel", currentReadings.m_gospel)}
                  onBookmark={() => toggleBookmark("m_gospel", tx("matinsGospel"))}
                  highlight
                />
              </TabsContent>

              {/* Epistles Tab */}
              <TabsContent value="epistles" className="space-y-4 mt-4">
                <ReadingItem
                  id="pauline"
                  title={readingsLang === "cop" ? tx("paulineEpistle2") : tx("paulineEpistle")}
                  content={currentReadings.pauline}
                  fontSize={fontSize}
                  isPlaying={playingKey === "pauline"}
                  isLoadingAudio={audioLoading === "pauline"}
                  isBookmarked={!!bookmarkedSections["pauline"]}
                  onPlay={() => playNarration("pauline", currentReadings.pauline)}
                  onBookmark={() => toggleBookmark("pauline", tx("thePaulineEpistle"))}
                />
                <ReadingItem
                  id="catholic"
                  title={readingsLang === "cop" ? tx("catholicEpistle2") : tx("catholicEpistle")}
                  content={currentReadings.catholic}
                  fontSize={fontSize}
                  isPlaying={playingKey === "catholic"}
                  isLoadingAudio={audioLoading === "catholic"}
                  isBookmarked={!!bookmarkedSections["catholic"]}
                  onPlay={() => playNarration("catholic", currentReadings.catholic)}
                  onBookmark={() => toggleBookmark("catholic", tx("theCatholicEpistle"))}
                />
                <ReadingItem
                  id="acts"
                  title={readingsLang === "cop" ? tx("praxis") : tx("praxisActs")}
                  content={currentReadings.acts}
                  fontSize={fontSize}
                  isPlaying={playingKey === "acts"}
                  isLoadingAudio={audioLoading === "acts"}
                  isBookmarked={!!bookmarkedSections["acts"]}
                  onPlay={() => playNarration("acts", currentReadings.acts)}
                  onBookmark={() => toggleBookmark("acts", tx("thePraxis"))}
                />
              </TabsContent>

              {/* Synaxarium Tab */}
              <TabsContent value="synaxarium" className="space-y-4 mt-4">
                {data.synaxarium && data.synaxarium.length > 0 ? (
                  <div className="space-y-12">
                    {data.synaxarium.map((item, idx) => (
                      <SynaxariumCard
                        key={idx}
                        item={item}
                        fontSize={fontSize}
                        isPlaying={playingKey === `synax_${idx}`}
                        isLoadingAudio={audioLoading === `synax_${idx}`}
                        onPlay={() => playNarration(`synax_${idx}`, item.textAr || item.textEn)}
                      />
                    ))}
                  </div>
                ) : (
                  <div className="text-center py-6 text-stone-500">{tx("noSynaxariumEntriesForThisDay")}</div>
                )}
              </TabsContent>

              {/* Liturgy Tab */}
              <TabsContent value="liturgy" className="space-y-4 mt-4">
                <ReadingItem
                  id="l_psalm"
                  title={readingsLang === "cop" ? tx("liturgyPsalm2") : tx("liturgyPsalm")}
                  content={currentReadings.l_psalm}
                  fontSize={fontSize}
                  isPlaying={playingKey === "l_psalm"}
                  isLoadingAudio={audioLoading === "l_psalm"}
                  isBookmarked={!!bookmarkedSections["l_psalm"]}
                  onPlay={() => playNarration("l_psalm", currentReadings.l_psalm)}
                  onBookmark={() => toggleBookmark("l_psalm", tx("liturgyPsalm"))}
                />
                <ReadingItem
                  id="l_gospel"
                  title={readingsLang === "cop" ? tx("liturgyGospel2") : tx("liturgyGospel")}
                  content={currentReadings.l_gospel}
                  fontSize={fontSize}
                  isPlaying={playingKey === "l_gospel"}
                  isLoadingAudio={audioLoading === "l_gospel"}
                  isBookmarked={!!bookmarkedSections["l_gospel"]}
                  onPlay={() => playNarration("l_gospel", currentReadings.l_gospel)}
                  onBookmark={() => toggleBookmark("l_gospel", tx("theLiturgyGospel"))}
                  highlight
                />
              </TabsContent>
            </Tabs>
              );
            })()}
          </>
        ) : (
          <div className="text-center py-10 bg-white dark:bg-zinc-900 rounded-2xl border border-stone-200 dark:border-zinc-800 space-y-2">
            <BookOpen className="w-12 h-12 text-stone-300 dark:text-zinc-700 mx-auto" />
            <h3 className="text-base font-bold text-stone-700 dark:text-zinc-300">{tx("noReadingsAreRecordedForThis")}</h3>
            <p className="text-xs text-stone-500 max-w-sm mx-auto">
              {tx("chooseAnotherDayInTheCalendar")}
            </p>
          </div>
        )}
      </div>
    </div>
  );
}

function SectionBlock({ title, icon, children }: { title: string; icon: React.ReactNode; children: React.ReactNode }) {
  return (
    <div className="space-y-2 pt-2">
      <div className="flex items-center gap-2 border-b border-stone-200/80 dark:border-zinc-800 pb-2">
        {icon}
        <h3 className="text-sm font-bold text-stone-800 dark:text-zinc-200">{title}</h3>
      </div>
      <div className="space-y-2">{children}</div>
    </div>
  );
}

function ReadingItem({
  title,
  content,
  fontSize,
  isPlaying,
  isLoadingAudio,
  isBookmarked,
  onPlay,
  onBookmark,
  highlight = false,
}: {
  id: string;
  title: string;
  content: string;
  fontSize: number;
  isPlaying: boolean;
  isLoadingAudio: boolean;
  isBookmarked: boolean;
  onPlay: () => void;
  onBookmark: () => void;
  highlight?: boolean;
}) {
  const tx = useTranslations("ReadingsUi");
  const [copied, setCopied] = useState(false);

  if (!content) return null;

  const handleCopy = async () => {
    if (!(await copyWithToast(`${title}\n\n${content}`, tx("textCopied")))) return;
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <Card
      className={cn(
        "rounded-2xl transition-all border overflow-hidden bg-white dark:bg-zinc-900 shadow-xs",
        highlight
          ? "border-amber-700/40 dark:border-amber-500/30 ring-1 ring-amber-700/10"
          : "border-stone-200 dark:border-zinc-800"
      )}
    >
      <CardHeader className="py-2 px-2 bg-stone-50/70 dark:bg-zinc-800/40 border-b border-stone-100 dark:border-zinc-800 flex flex-row items-center justify-between">
        <CardTitle className="text-sm font-bold text-amber-950 dark:text-amber-400 flex items-center gap-6">
          <BookOpen className="w-8 h-8 text-amber-700 dark:text-amber-400" />
          {title}
        </CardTitle>
        <div className="flex items-center gap-1">
          {/* Audio Narrator */}
          <Button
            variant="ghost"
            onClick={onPlay}
            disabled={isLoadingAudio}
            className={cn(
              "h-8 w-8 p-0 rounded-lg",
              isPlaying ? "text-amber-700 bg-amber-100 dark:bg-amber-950/60" : "text-stone-500"
            )}
            title={isPlaying ? tx("stopReadingAloud") : tx("listen")}
          >
            {isLoadingAudio ? (
              <Loader2 className="w-8 h-8 animate-spin" />
            ) : isPlaying ? (
              <VolumeX className="w-8 h-8" />
            ) : (
              <Volume2 className="w-8 h-8" />
            )}
          </Button>

          {/* Copy Text */}
          <Button
            variant="ghost"
            onClick={handleCopy}
            className="h-8 w-8 p-0 rounded-lg text-stone-500"
            title={tx("copyText")}
          >
            {copied ? <Check className="w-8 h-8 text-green-600" /> : <Copy className="w-8 h-8" />}
          </Button>

          {/* Bookmark */}
          <Button
            variant="ghost"
            onClick={onBookmark}
            className={cn(
              "h-8 w-8 p-0 rounded-lg",
              isBookmarked ? "text-amber-700" : "text-stone-400"
            )}
            title={isBookmarked ? tx("savedToFavourites") : tx("saveToFavourites")}
          >
            {isBookmarked ? <BookmarkCheck className="w-8 h-8" /> : <Bookmark className="w-8 h-8" />}
          </Button>
        </div>
      </CardHeader>
      <CardContent className="p-4">
        {content ? (
          <p
            lang={/[\u2C80-\u2CFF]/.test(content) ? "cop" : "ar"}
            dir="auto"
            className="text-stone-800 dark:text-zinc-200 leading-relaxed font-serif text-justify"
            style={{ fontSize: `${fontSize}px`, lineHeight: `${fontSize * 1.8}px` }}
          >
            {content}
          </p>
        ) : (
          <div className="p-8 bg-amber-500/10 border border-dashed border-amber-500/30 rounded-2xl text-center">
            <p className="text-xs text-amber-800 dark:text-amber-300 font-semibold leading-relaxed">
              {tx("theConversionFailedPleaseLetThe")}
            </p>
          </div>
        )}
      </CardContent>
    </Card>
  );
}

function SynaxariumCard({
  item,
  fontSize,
  isPlaying,
  isLoadingAudio,
  onPlay,
}: {
  item: SynaxariumEntry;
  fontSize: number;
  isPlaying: boolean;
  isLoadingAudio: boolean;
  onPlay: () => void;
}) {
  const tx = useTranslations("ReadingsUi");
  const [expanded, setExpanded] = useState(false);

  return (
    <Card className="rounded-2xl border-stone-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 shadow-xs overflow-hidden">
      <CardHeader className="py-2 px-4 bg-amber-50/40 dark:bg-amber-950/20 border-b border-stone-100 dark:border-zinc-800 flex flex-row items-center justify-between">
        <CardTitle className="text-sm font-bold text-amber-900 dark:text-amber-400 flex items-center gap-2">
          <Flame className="w-8 h-8 text-red-500 shrink-0" />
          <span lang="ar" dir="auto">{item.titleAr || item.titleEn}</span>
        </CardTitle>
        <div className="flex items-center gap-2">
          <Button
            variant="ghost"
            onClick={onPlay}
            disabled={isLoadingAudio}
            className={cn(
              "h-8 w-8 p-0 rounded-lg",
              isPlaying ? "text-amber-700 bg-amber-100 dark:bg-amber-950/60" : "text-stone-500"
            )}
            title={isPlaying ? tx("stop") : tx("listenToTheSaintSStory")}
          >
            {isLoadingAudio ? (
              <Loader2 className="w-8 h-8 animate-spin" />
            ) : isPlaying ? (
              <VolumeX className="w-8 h-8" />
            ) : (
              <Volume2 className="w-8 h-8" />
            )}
          </Button>
        </div>
      </CardHeader>
      <CardContent className="p-4 space-y-2">
        <div
          className={cn(
            "text-stone-800 dark:text-zinc-200 leading-relaxed font-serif text-justify transition-all",
            !expanded && "line-clamp-4"
          )}
          style={{ fontSize: `${fontSize}px`, lineHeight: `${fontSize * 1.8}px` }}
          lang="ar" dir="auto"
          dangerouslySetInnerHTML={{ __html: sanitizeHtml(item.textAr || item.textEn) }}
        />
        {(item.textAr || item.textEn).length > 200 && (
          <button
            onClick={() => setExpanded(!expanded)}
            className="text-xs font-bold text-amber-800 dark:text-amber-400 hover:underline pt-4 block"
          >
            {expanded ? tx("showLess") : tx("readTheFullStory")}
          </button>
        )}
      </CardContent>
    </Card>
  );
}
