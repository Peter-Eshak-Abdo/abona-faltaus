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
  ChevronDown,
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
import { readingsOnDevice } from "@/lib/katameros/client";
import type { DayTexts, HourReadings, Label, Passages, Slot } from "@/lib/katameros/text";

interface SynaxariumEntry {
  titleAr: string;
  titleEn: string;
  textAr: string;
  textEn: string;
}

interface KatamarosResponse extends DayTexts {
  title: string;
  season: string;
  titleEn?: string;
  dayTune: string;
  synaxarium: SynaxariumEntry[];
}

const LANGS = ["ar", "en", "cop"] as const;
type ReadingsLang = (typeof LANGS)[number];
const isLang = (v: string | null): v is ReadingsLang => LANGS.some((l) => l === v);

/** Heading of each reading in ReadingsUi; Coptic has a heading of its own. */
const SLOT_TITLES = {
  v_psalm: ["vespersPsalm", "vespersPsalm2"],
  v_gospel: ["vespersGospel", "vespersGospel2"],
  m_psalm: ["matinsPsalm", "matinsPsalm2"],
  m_gospel: ["matinsGospel", "matinsGospel2"],
  pauline: ["paulineEpistle", "paulineEpistle2"],
  catholic: ["catholicEpistle", "catholicEpistle2"],
  acts: ["praxisActs", "praxis"],
  l_psalm: ["liturgyPsalm", "liturgyPsalm2"],
  l_gospel: ["liturgyGospel", "liturgyGospel2"],
} as const satisfies Record<Slot, readonly [string, string]>;

/** How long the server may keep silent before the device's own copy of the readings is shown. */
const SERVER_PATIENCE_MS = 4000;
const isoOf = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

/** Nasie, the little month, has 6 days in the year before a Coptic leap year and 5 in the others. */
const daysInMonth = (year: number, month: number) => (month < 13 ? 30 : year % 4 === 3 ? 6 : 5);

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
  const [readingsLang, setReadingsLang] = useState<ReadingsLang>(locale === "en" ? "en" : "ar");

  // Settings: Font Size & Audio & Bookmarks
  const [activeTab, setActiveTab] = useState<string>("all");
  const [bookmarkedSections, setBookmarkedSections] = useState<Record<string, boolean>>({});

  // Audio narration state
  // Read-aloud uses the shared player (chunked neural voice, offline cache, one sound at a time).
  const tts = useTts();
  const ttsActive = tts.key?.startsWith("readings:") ? tts.key.slice(9) : null;
  const playingKey = ttsActive && (tts.status === "playing" || tts.status === "paused") ? ttsActive : null;
  const audioLoading = ttsActive && tts.status === "loading" ? ttsActive : null;

  // Coptic Date selector states
  const [showCopticPicker, setShowCopticPicker] = useState(false);
  const [selectedCopticYear, setSelectedCopticYear] = useState<number>(() => getCopticDate(date).year);
  const [selectedCopticMonth, setSelectedCopticMonth] = useState<number>(1);
  const [selectedCopticDay, setSelectedCopticDay] = useState<number>(1);

  // Load saved preferences
  useEffect(() => {
    const savedLang = localStorage.getItem("katamaros-lang");
    if (isLang(savedLang)) setReadingsLang(savedLang);

    // Copies kept by earlier versions under the Coptic day alone: in the movable seasons they were another year's readings.
    for (const key of Object.keys(localStorage)) if (key.startsWith("katamaros_")) localStorage.removeItem(key);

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
    const cDate = getCopticDate(targetDate);
    setCopticInfo(cDate);
    setSelectedCopticYear(cDate.year);
    setSelectedCopticMonth(cDate.month);
    setSelectedCopticDay(cDate.day);
    // A server that keeps silent does not keep the reader waiting: after a moment the device's own copy is shown, and
    // the server's answer (it adds the synaxarium) takes its place if it still comes.
    let answered = false;
    let device: ReturnType<typeof readingsOnDevice> | undefined;
    const fromDevice = () => (device ??= readingsOnDevice(targetDate)).catch(() => null);
    const silence = setTimeout(async () => {
      const saved = await fromDevice();
      if (!saved || answered || !isLatest()) return;
      setData(saved);
      setLoading(false);
    }, SERVER_PATIENCE_MS);
    try {
      // The server derives the liturgical day from the civil date; the service worker keeps the answer. A date never
      // opened before is built on the device when there is no connection.
      const res = await fetchWithTimeout(`/api/readings?date=${isoOf(targetDate)}`);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const json = (await res.json()) as KatamarosResponse;
      answered = true;
      if (isLatest()) setData(json);
    } catch {
      const saved = await fromDevice();
      if (!isLatest()) return;
      setData(saved);
      setFailed(!saved);
    } finally {
      clearTimeout(silence);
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
    const lastDay = daysInMonth(selectedCopticYear, selectedCopticMonth);
    const gregDate = copticToGregorian(selectedCopticYear, selectedCopticMonth, Math.min(selectedCopticDay, lastDay));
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
              label={tx("textLanguage")}
              value={readingsLang}
              onChange={(v) => {
                setReadingsLang(v);
                localStorage.setItem("katamaros-lang", v);
              }}
              options={[
                { value: "ar", label: tx("arabic") },
                { value: "en", label: tx("english") },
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
                onClick={() => setDate(egyptToday())}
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
                      {Array.from({ length: daysInMonth(selectedCopticYear, selectedCopticMonth) }, (_, i) => i + 1).map((d) => (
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
                      {Array.from({ length: 15 }, (_, i) => (copticInfo?.year ?? selectedCopticYear) - 5 + i).map((yr) => (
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

            <DayReadings data={data} lang={readingsLang} date={date} tab={activeTab} onTab={setActiveTab} bookmarks={bookmarkedSections} onBookmark={toggleBookmark} playingKey={playingKey} loadingKey={audioLoading} onPlay={playNarration} />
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

const textIn = (p: Passages, lang: ReadingsLang) => p[lang] || p.ar;

function DayReadings({
  data,
  lang,
  date,
  tab,
  onTab,
  bookmarks,
  onBookmark,
  playingKey,
  loadingKey,
  onPlay,
}: {
  data: KatamarosResponse;
  lang: ReadingsLang;
  date: Date;
  tab: string;
  onTab: (tab: string) => void;
  bookmarks: Record<string, boolean>;
  onBookmark: (key: string, title: string) => void;
  playingKey: string | null;
  loadingKey: string | null;
  onPlay: (id: string, text: string) => void;
}) {
  const tx = useTranslations("ReadingsUi");
  const t = useTranslations("Readings");
  const locale = useLocale();
  const texts = { ar: data.readings, en: data.english_readings, cop: data.coptic_readings }[lang] ?? data.readings;
  const refIn = (label: Label | undefined) => label?.[locale === "ar" ? "ar" : "en"];
  const audio = (id: string, text: string) => ({ isPlaying: playingKey === id, isLoadingAudio: loadingKey === id, onPlay: () => onPlay(id, text) });

  const items = (...slots: Slot[]) =>
    slots.map((slot) => {
      const content = texts[slot] || data.readings[slot];
      const title = tx(SLOT_TITLES[slot][lang === "cop" ? 1 : 0]);
      return (
        <ReadingItem
          key={slot}
          title={title}
          reference={refIn(data.refs?.[slot])}
          content={content}
          {...audio(slot, content)}
          isBookmarked={!!bookmarks[slot]}
          onBookmark={() => onBookmark(slot, title)}
          highlight={slot.endsWith("gospel")}
        />
      );
    });
  const passages = (id: string, title: string, list: Passages[] | undefined, highlight = false) =>
    (list ?? []).map((p, i) => {
      const content = textIn(p, lang);
      return <ReadingItem key={`${id}-${i}`} title={title} reference={refIn(p.ref)} content={content} {...audio(`${id}-${i}`, content)} highlight={highlight} />;
    });
  const synaxarium = data.synaxarium?.map((item, i) => <SynaxariumCard key={i} item={item} {...audio(`synax_${i}`, item.textAr || item.textEn)} />) ?? [];

  const vespers = data.readings.v_psalm || data.vespers_prophecies?.length ? [...passages("vp", tx("prophecy"), data.vespers_prophecies), ...items("v_psalm", "v_gospel")] : null;
  const matins = data.readings.m_gospel ? [...passages("p", tx("prophecy"), data.prophecies), ...items("m_psalm", "m_gospel")] : null;
  const epistles = data.readings.pauline ? items("pauline", "catholic", "acts") : null;
  const liturgy = data.readings.l_gospel ? items("l_psalm", "l_gospel") : null;

  const weekday = (offset: number) => format(new Date(date.getFullYear(), date.getMonth(), date.getDate() + offset), "EEEE", { locale: locale === "ar" ? arEG : enGB });
  const hourTitle = (h: HourReadings) => {
    if (h.service) return tx(h.service === "basin" ? "basinService" : "divineLiturgyReadings");
    const hour = tx(`hours.${h.hour}`);
    return h.eve ? tx("hourOfEve", { hour, day: weekday(1) }) : tx("hourOfDay", { hour, day: weekday(0) });
  };
  const hours = data.hours?.length ? data.hours.map((h, n) => (
    <details key={n} className="group rounded-2xl border border-border bg-card" open={n === 0}>
      <summary className="flex min-h-12 cursor-pointer items-center gap-2 px-4 py-2 text-sm font-bold text-foreground">
        <ChevronDown className="size-5 shrink-0 text-primary-readable transition-transform group-open:rotate-180 motion-reduce:transition-none" />
        {hourTitle(h)}
      </summary>
      <div className="space-y-2 p-2">
        {passages(`h${n}-ot`, tx("prophecy"), h.prophecies)}
        {passages(`h${n}-nt`, tx("epistle"), h.epistles)}
        {passages(`h${n}-ps`, tx("psalm"), h.psalms)}
        {passages(`h${n}-go`, tx("gospel"), h.gospels, true)}
      </div>
    </details>
  )) : null;

  const none = (text: string) => <div className="rounded-2xl border border-border bg-card px-2 py-4 text-center text-sm text-muted-foreground">{text}</div>;
  const tabs = [
    { value: "all", label: t("tabs.all") },
    ...(hours ? [{ value: "hours", label: tx("holyWeekHours"), body: hours }] : []),
    { value: "vespers", label: t("tabs.vespers"), body: vespers ?? none(tx("thereIsNoVespersOnThis")) },
    { value: "matins", label: t("tabs.matins"), body: matins ?? none(tx("noReadingsAreRecordedForThis")) },
    { value: "epistles", label: t("tabs.epistles"), body: epistles ?? none(tx("noReadingsAreRecordedForThis")) },
    { value: "synaxarium", label: t("tabs.synaxarium", { count: synaxarium.length }), body: synaxarium.length ? synaxarium : none(tx("noSynaxariumEntriesForThisDay")) },
    { value: "liturgy", label: t("tabs.liturgy"), body: liturgy ?? none(tx("noReadingsAreRecordedForThis")) },
  ].filter(({ value }) => !hours || liturgy || value === "all" || value === "hours" || value === "synaxarium"); // Holy Week has only the hours

  return (
    <Tabs value={tabs.some((x) => x.value === tab) ? tab : "all"} onValueChange={onTab} dir={isRtlLocale(locale) ? "rtl" : "ltr"} className="w-full">
      <TabsList className="flex h-auto w-full flex-wrap gap-2 rounded-xl border border-border bg-muted p-2">
        {tabs.map(({ value, label }) => (
          <TabsTrigger key={value} value={value} className="min-w-[70px] flex-1 rounded-lg py-2 text-xs font-semibold">
            {label}
          </TabsTrigger>
        ))}
      </TabsList>
      <TabsContent value="all" className="mt-2 space-y-1">
        {hours && <SectionBlock title={tx("holyWeekHours")} icon={<BookOpen className="size-5 text-primary-readable" />}>{hours}</SectionBlock>}
        {vespers && <SectionBlock title={tx("vespersRaisingOfIncense")} icon={<Moon className="size-5 text-primary-readable" />}>{vespers}</SectionBlock>}
        {matins && <SectionBlock title={tx("matinsRaisingOfIncense")} icon={<Sun className="size-5 text-primary-readable" />}>{matins}</SectionBlock>}
        {epistles && <SectionBlock title={tx("epistlesAndActs")} icon={<Scroll className="size-5 text-success" />}>{epistles}</SectionBlock>}
        {synaxarium.length > 0 && <SectionBlock title={tx("synaxariumSaintsAndMartyrs")} icon={<Flame className="size-5 text-danger" />}>{synaxarium}</SectionBlock>}
        {liturgy && <SectionBlock title={tx("divineLiturgyReadings")} icon={<Church className="size-5 text-primary-readable" />}>{liturgy}</SectionBlock>}
      </TabsContent>
      {tabs.slice(1).map(({ value, body }) => (
        <TabsContent key={value} value={value} className="mt-4 space-y-4">
          {body}
        </TabsContent>
      ))}
    </Tabs>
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
  reference,
  content,
  isPlaying,
  isLoadingAudio,
  isBookmarked,
  onPlay,
  onBookmark,
  highlight = false,
}: {
  title: string;
  /** e.g. "Romans 3:1-31" */
  reference?: string;
  content: string;
  isPlaying: boolean;
  isLoadingAudio: boolean;
  isBookmarked?: boolean;
  onPlay: () => void;
  onBookmark?: () => void;
  highlight?: boolean;
}) {
  const tx = useTranslations("ReadingsUi");
  const [copied, setCopied] = useState(false);

  if (!content) return null;

  const handleCopy = async () => {
    if (!(await copyWithToast(`${reference ? `${title} (${reference})` : title}\n\n${content}`, tx("textCopied")))) return;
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
        <CardTitle className="text-sm font-bold text-primary-readable flex items-center gap-2">
          <BookOpen className="size-5 shrink-0 text-primary-readable" />
          <span>
            {title}
            {reference && <span className="block text-xs font-normal text-muted-foreground"><bdi>{reference}</bdi></span>}
          </span>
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

          {onBookmark && (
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
          )}
        </div>
      </CardHeader>
      <CardContent className="p-4">
        {content.split("\n\n").map((text, i) => (
          <p
            key={i}
            lang={/[\u2C80-\u2CFF]/.test(text) ? "cop" : /[\u0600-\u06FF]/.test(text) ? "ar" : "en"}
            dir="auto"
            className="mb-4 text-justify font-serif leading-relaxed text-foreground last:mb-0"
            style={{ fontSize: "1.1875rem", lineHeight: 2 }}
          >
            {text}
          </p>
        ))}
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
