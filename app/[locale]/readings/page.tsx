"use client";
import PageHeader from "@/components/shell/PageHeader";
import TodayPage from "@/components/shell/TodayPage";
import { PageShell } from "@/components/shell/PageShell";
import PillTabs from "@/components/shell/PillTabs";
import ReadingComfortToolbar from "@/components/a11y/ReadingComfortToolbar";
import { fetchWithTimeout } from "@/lib/fetch-timeout";
import { SectionSkeleton } from "@/components/loading/PageSkeleton";
import LoadFailed from "@/components/LoadFailed";
import { copyWithToast } from "@/lib/share";
import { speak, stop as stopTts } from "@/lib/audio/tts-player";
import { useTts } from "@/lib/audio/use-tts";

import React, { useRef, useState, useEffect, useEffectEvent } from "react";
import { sanitizeHtml } from "@/lib/sanitize-html";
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
import { toast } from "@/lib/toast";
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

function Katamaros() {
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
    const savedLang = localStorage.getItem("katamaros-lang");
    if (savedLang === "ar" || savedLang === "cop") setReadingsLang(savedLang);

    const savedBookmarks = localStorage.getItem("katamaros-bookmarks");
    if (savedBookmarks) {
      try {
        setBookmarkedSections(JSON.parse(savedBookmarks));
      } catch {}
    }
  }, []);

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
    <div className="text-foreground" dir={isRtl ? "rtl" : "ltr"}>

      <PageHeader
        title={t('title')}
        subtitle={copticInfo ? (locale === "ar" ? copticInfo.formattedAr : copticInfo.formattedEn) : t('subtitle')}
        actions={<ReadingComfortToolbar />}
      >
        <div className="flex flex-wrap items-center gap-2">
            <PillTabs
              size="sm"
              label={tx("arabic") + " / " + tx("coptic")}
              value={readingsLang}
              onChange={(v) => {
                setReadingsLang(v);
                localStorage.setItem("katamaros-lang", v);
              }}
              options={[
                { value: "ar", label: tx("arabic") },
                { value: "cop", label: tx("coptic") },
              ]}
            />

            {/* Prev / Next Date Navigation */}
            <div className="flex items-center rounded-full bg-muted p-1">
              <button
                onClick={() => changeDateByDays(1)}
                className="grid size-9 place-items-center rounded-full text-foreground hover:bg-card"
                title={t('nextDay')}
              >
                <ChevronRight className="ltr:rotate-180 size-6" />
              </button>
              <button
                onClick={() => setDate(new Date())}
                className="min-h-9 px-2 text-sm font-bold text-primary-readable hover:underline"
              >
                {t('todayBtn')}
              </button>
              <button
                onClick={() => changeDateByDays(-1)}
                className="grid size-9 place-items-center rounded-full text-foreground hover:bg-card"
                title={t('prevDay')}
              >
                <ChevronLeft className="ltr:rotate-180 size-6" />
              </button>
            </div>

            {/* Gregorian Date Picker */}
            <Popover>
              <PopoverTrigger asChild>
                <Button
                  variant="outline"
                  className="h-11 rounded-full px-3"
                >
                  <CalendarIcon className="size-4 text-primary-readable" />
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
                  className="h-11 rounded-full px-3"
                >
                  {t('copticConverter')}
                </Button>
              </PopoverTrigger>
              <PopoverContent className="w-72 p-3 space-y-2 rounded-2xl shadow-sm bg-card border-primary/30" align="end">
                <div className="space-y-2">
                  <h4 className="text-xs font-bold text-primary-readable">{t('chooseCopticDate')}</h4>
                  <p className="text-xs text-muted-foreground">{t('copticDateHint')}</p>
                </div>
                <div className="grid grid-cols-3 gap-2">
                  <div className="space-y-2">
                    <label className="text-xs font-semibold text-muted-foreground">{t('copticDay')}</label>
                    <select
                      value={selectedCopticDay}
                      onChange={(e) => setSelectedCopticDay(Number(e.target.value))}
                      className="w-full text-xs p-2 rounded-lg border border-border bg-muted"
                    >
                      {Array.from({ length: selectedCopticMonth === 13 ? 6 : 30 }, (_, i) => i + 1).map((d) => (
                        <option key={d} value={d}>
                          {d}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="space-y-2">
                    <label className="text-xs font-semibold text-muted-foreground">{t('copticMonth')}</label>
                    <select
                      value={selectedCopticMonth}
                      onChange={(e) => setSelectedCopticMonth(Number(e.target.value))}
                      className="w-full text-xs p-2 rounded-lg border border-border bg-muted"
                    >
                      {COPTIC_MONTHS.map((m) => (
                        <option key={m.id} value={m.id}>
                          {locale === "ar" ? m.nameAr : m.nameEn}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="space-y-2">
                    <label className="text-xs font-semibold text-muted-foreground">{t('copticYear')}</label>
                    <select
                      value={selectedCopticYear}
                      onChange={(e) => setSelectedCopticYear(Number(e.target.value))}
                      className="w-full text-xs p-2 rounded-lg border border-border bg-muted"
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
                  className="w-full h-10 text-xs bg-primary hover:bg-primary/90 text-primary-foreground rounded-lg font-bold"
                >
                  {t('applyDate')}
                </Button>
              </PopoverContent>
            </Popover>
        </div>
      </PageHeader>

      <PageShell className="space-y-3">
        {loading ? (
          <SectionSkeleton variant="reader" label={t('loading')} />
        ) : failed ? (
          <LoadFailed onRetry={() => void fetchReadings(date)} />
        ) : data ? (
          <>
            {/* Header Banner with Season / Day Name */}
            <Card className="border-primary/30 bg-primary/10 to-transparent rounded-2xl shadow-sm overflow-hidden">
              <CardContent className="p-4 flex flex-col md:flex-row items-center justify-between gap-2 text-center md:text-right">
                <div className="space-y-2">
                  <div className="flex items-center justify-center md:justify-start gap-2 flex-wrap">
                    <h2 className="text-lg md:text-xl font-bold text-primary-readable">
                      {(locale === "ar" ? data.title : data.titleEn) || t('todayReadings')}
                    </h2>
                    {data.dayTune && (
                      <Badge className="bg-primary/10 text-primary-readable hover:bg-primary/15 border-0 text-xs">
                        {getTranslatedTune(data.dayTune)}
                      </Badge>
                    )}
                  </div>
                  {data.season && (
                    <p className="text-xs text-muted-foreground">
                      {t('seasonLabel')}: <span className="font-semibold text-primary-readable">{getTranslatedSeason(data.season)}</span>
                    </p>
                  )}
                </div>
                <div className="text-xs text-muted-foreground font-medium">
                  {format(date, "EEEE d MMMM yyyy", { locale: locale === "ar" ? arEG : enGB })}
                </div>
              </CardContent>
            </Card>

            {/* Category Navigation Tabs */}
            {(() => {
              const currentReadings = (readingsLang === "cop" && data.coptic_readings) ? data.coptic_readings : data.readings;
              return (
            <Tabs value={activeTab} onValueChange={setActiveTab} dir={isRtl ? "rtl" : "ltr"} className="w-full">
              <TabsList className="w-full flex flex-wrap h-auto gap-2 bg-muted p-2 rounded-xl border border-border">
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
                  <SectionBlock title={tx("vespersRaisingOfIncense")} icon={<Moon className="size-5 text-primary-readable" />}>
                    <ReadingItem
                      id="v_psalm"
                      title={readingsLang === "cop" ? tx("vespersPsalm2") : tx("vespersPsalm")}
                      content={currentReadings.v_psalm}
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
                  <SectionBlock title={tx("matinsRaisingOfIncense")} icon={<Sun className="size-5 text-primary-readable" />}>
                    <ReadingItem
                      id="m_psalm"
                      title={readingsLang === "cop" ? tx("matinsPsalm2") : tx("matinsPsalm")}
                      content={currentReadings.m_psalm}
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
                  <SectionBlock title={tx("epistlesAndActs")} icon={<Scroll className="size-5 text-success" />}>
                    <ReadingItem
                      id="pauline"
                      title={readingsLang === "cop" ? tx("paulineEpistle2") : tx("paulineEpistle")}
                      content={currentReadings.pauline}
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
                  <SectionBlock title={tx("synaxariumSaintsAndMartyrs")} icon={<Flame className="size-5 text-danger" />}>
                    <div className="space-y-4">
                      {data.synaxarium.map((item, idx) => (
                        <SynaxariumCard
                          key={idx}
                          item={item}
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
                  <SectionBlock title={tx("divineLiturgyReadings")} icon={<Church className="size-5 text-primary-readable" />}>
                    <ReadingItem
                      id="l_psalm"
                      title={readingsLang === "cop" ? tx("liturgyPsalm2") : tx("liturgyPsalm")}
                      content={currentReadings.l_psalm}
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
                      isPlaying={playingKey === "v_gospel"}
                      isLoadingAudio={audioLoading === "v_gospel"}
                      isBookmarked={!!bookmarkedSections["v_gospel"]}
                      onPlay={() => playNarration("v_gospel", currentReadings.v_gospel)}
                      onBookmark={() => toggleBookmark("v_gospel", tx("vespersGospel"))}
                      highlight
                    />
                  </>
                ) : (
                  <div className="text-center py-2 bg-card rounded-2xl border border-border text-muted-foreground text-sm">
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
                  <div className="space-y-4">
                    {data.synaxarium.map((item, idx) => (
                      <SynaxariumCard
                        key={idx}
                        item={item}
                        isPlaying={playingKey === `synax_${idx}`}
                        isLoadingAudio={audioLoading === `synax_${idx}`}
                        onPlay={() => playNarration(`synax_${idx}`, item.textAr || item.textEn)}
                      />
                    ))}
                  </div>
                ) : (
                  <div className="text-center py-6 text-muted-foreground">{tx("noSynaxariumEntriesForThisDay")}</div>
                )}
              </TabsContent>

              {/* Liturgy Tab */}
              <TabsContent value="liturgy" className="space-y-4 mt-4">
                <ReadingItem
                  id="l_psalm"
                  title={readingsLang === "cop" ? tx("liturgyPsalm2") : tx("liturgyPsalm")}
                  content={currentReadings.l_psalm}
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
          <div className="text-center py-10 bg-card rounded-2xl border border-border space-y-2">
            <BookOpen className="size-5 text-foreground mx-auto" />
            <h3 className="text-base font-bold text-foreground">{tx("noReadingsAreRecordedForThis")}</h3>
            <p className="text-xs text-muted-foreground max-w-sm mx-auto">
              {tx("chooseAnotherDayInTheCalendar")}
            </p>
          </div>
        )}
      </PageShell>
    </div>
  );
}

function SectionBlock({ title, icon, children }: { title: string; icon: React.ReactNode; children: React.ReactNode }) {
  return (
    <div className="space-y-2 pt-2">
      <div className="flex items-center gap-2 border-b border-border pb-2">
        {icon}
        <h3 className="text-sm font-bold text-foreground">{title}</h3>
      </div>
      <div className="space-y-2">{children}</div>
    </div>
  );
}

function ReadingItem({
  title,
  content,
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
        "rounded-2xl transition-all border overflow-hidden bg-card shadow-xs",
        highlight
          ? "border-primary/30 ring-1 ring-ring"
          : "border-border"
      )}
    >
      <CardHeader className="py-2 px-2 bg-muted border-b border-border flex flex-row items-center justify-between">
        <CardTitle className="text-sm font-bold text-primary-readable flex items-center gap-6">
          <BookOpen className="size-5 text-primary-readable" />
          {title}
        </CardTitle>
        <div className="flex items-center gap-1">
          {/* Audio Narrator */}
          <Button
            variant="ghost"
            onClick={onPlay}
            disabled={isLoadingAudio}
            className={cn(
              "size-11 p-0 rounded-xl",
              isPlaying ? "text-primary-readable bg-primary/10" : "text-muted-foreground"
            )}
            title={isPlaying ? tx("stopReadingAloud") : tx("listen")}
          >
            {isLoadingAudio ? (
              <Loader2 className="size-5 animate-spin" />
            ) : isPlaying ? (
              <VolumeX className="size-5" />
            ) : (
              <Volume2 className="size-5" />
            )}
          </Button>

          {/* Copy Text */}
          <Button
            variant="ghost"
            onClick={handleCopy}
            className="h-8 w-8 p-0 rounded-lg text-muted-foreground"
            title={tx("copyText")}
          >
            {copied ? <Check className="size-5 text-success" /> : <Copy className="size-5" />}
          </Button>

          {/* Bookmark */}
          <Button
            variant="ghost"
            onClick={onBookmark}
            className={cn(
              "size-11 p-0 rounded-xl",
              isBookmarked ? "text-primary-readable" : "text-muted-foreground"
            )}
            title={isBookmarked ? tx("savedToFavourites") : tx("saveToFavourites")}
          >
            {isBookmarked ? <BookmarkCheck className="size-5" /> : <Bookmark className="size-5" />}
          </Button>
        </div>
      </CardHeader>
      <CardContent className="p-4">
        {content ? (
          <p
            lang={/[\u2C80-\u2CFF]/.test(content) ? "cop" : "ar"}
            dir="auto"
            className="text-foreground leading-relaxed font-serif text-justify"
            style={{ fontSize: "1.1875rem", lineHeight: 2 }}
          >
            {content}
          </p>
        ) : (
          <div className="p-8 bg-primary/10 border border-dashed border-primary/30 rounded-2xl text-center">
            <p className="text-xs text-primary-readable font-semibold leading-relaxed">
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
  isPlaying,
  isLoadingAudio,
  onPlay,
}: {
  item: SynaxariumEntry;
  isPlaying: boolean;
  isLoadingAudio: boolean;
  onPlay: () => void;
}) {
  const tx = useTranslations("ReadingsUi");
  const [expanded, setExpanded] = useState(false);

  return (
    <Card className="rounded-2xl border-border bg-card shadow-xs overflow-hidden">
      <CardHeader className="py-2 px-4 bg-primary/10 border-b border-border flex flex-row items-center justify-between">
        <CardTitle className="text-sm font-bold text-primary-readable flex items-center gap-2">
          <Flame className="size-5 text-danger shrink-0" />
          <span lang="ar" dir="auto">{item.titleAr || item.titleEn}</span>
        </CardTitle>
        <div className="flex items-center gap-2">
          <Button
            variant="ghost"
            onClick={onPlay}
            disabled={isLoadingAudio}
            className={cn(
              "size-11 p-0 rounded-xl",
              isPlaying ? "text-primary-readable bg-primary/10" : "text-muted-foreground"
            )}
            title={isPlaying ? tx("stop") : tx("listenToTheSaintSStory")}
          >
            {isLoadingAudio ? (
              <Loader2 className="size-5 animate-spin" />
            ) : isPlaying ? (
              <VolumeX className="size-5" />
            ) : (
              <Volume2 className="size-5" />
            )}
          </Button>
        </div>
      </CardHeader>
      <CardContent className="p-4 space-y-2">
        <div
          className={cn(
            "text-foreground leading-relaxed font-serif text-justify transition-all",
            !expanded && "line-clamp-4"
          )}
          style={{ fontSize: "1.1875rem", lineHeight: 2 }}
          lang="ar" dir="auto"
          dangerouslySetInnerHTML={{ __html: sanitizeHtml(item.textAr || item.textEn) }}
        />
        {(item.textAr || item.textEn).length > 200 && (
          <button
            onClick={() => setExpanded(!expanded)}
            className="text-xs font-bold text-primary-readable hover:underline pt-4 block"
          >
            {expanded ? tx("showLess") : tx("readTheFullStory")}
          </button>
        )}
      </CardContent>
    </Card>
  );
}

export default function KatamarosPage() {
  const t = useTranslations("Readings");
  return (
    <TodayPage title={t("title")} variant="reader">
      <Katamaros />
    </TodayPage>
  );
}
