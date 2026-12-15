"use client";
import { fetchWithTimeout } from "@/lib/fetch-timeout";
import ReadingSkeleton from "@/components/ReadingSkeleton";
import LoadFailed from "@/components/LoadFailed";
import { copyWithToast } from "@/lib/share";
import ArLabel from "@/components/ArLabel";
import { Link } from "@/i18n/navigation";
import { speak, stop as stopTts } from "@/lib/audio/tts-player";
import { useTts } from "@/lib/audio/use-tts";

import React, { useRef, useState, useEffect, useEffectEvent, useMemo } from "react";
import { sanitizeHtml } from "@/lib/sanitize-html";
import BackButton from "@/components/navigation/BackButton";
import {
  Flame,
  Search,
  Calendar as CalendarIcon,
  BookOpen,
  Loader2,
  Volume2,
  VolumeX,
  Bookmark,
  BookmarkCheck,
  ChevronLeft,
  ChevronRight,
  ZoomIn,
  ZoomOut,
  Copy,
  Check,
  Users,
  Cross,
  Sparkles,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import { getCopticDate, COPTIC_MONTHS } from "@/lib/coptic-date";
import { toast } from "sonner";
import { useLocale, useTranslations } from "next-intl";
import { isRtlLocale } from "@/i18n/routing";
import { htmlToPlainText } from "@/lib/strip-tags";
import { egyptToday } from "@/lib/egypt-date";
import { useModalA11y } from "@/lib/use-modal-a11y";

interface SynaxariumStory {
  id: string;
  month: number;
  monthNameAr: string;
  day: number;
  titleAr: string;
  titleEn: string;
  textAr: string;
  textEn: string;
  category: "martyrs" | "monastics" | "patriarchs" | "biblical" | "feasts" | "general";
}

export default function SynaxariumPage() {
  const tx = useTranslations("SynaxariumUi");
  const t = useTranslations("Synaxarium");
  const locale = useLocale();
  const isRtl = isRtlLocale(locale);

  const CATEGORIES = useMemo(
    () => [
      { id: "all", label: t("categories.all"), icon: Sparkles },
      { id: "martyrs", label: t("categories.martyrs"), icon: Flame },
      { id: "monastics", label: t("categories.monastics"), icon: Cross },
      { id: "patriarchs", label: t("categories.patriarchs"), icon: Users },
      { id: "biblical", label: t("categories.biblical"), icon: BookOpen },
      { id: "feasts", label: t("categories.feasts"), icon: CalendarIcon },
    ],
    [t],
  );

  // Current today coptic info
  const todayCoptic = useMemo(() => getCopticDate(egyptToday()), []);

  // Selection states
  const [selectedMonth, setSelectedMonth] = useState<number>(todayCoptic.month);
  const [selectedDay, setSelectedDay] = useState<number>(todayCoptic.day);
  const [searchQuery, setSearchQuery] = useState<string>("");
  const [selectedCategory, setSelectedCategory] = useState<string>("all");
  const [viewMode, setViewMode] = useState<"day" | "month" | "search">("day");

  // Data & loading
  const [stories, setStories] = useState<SynaxariumStory[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const latestRequest = useRef(0);
  const [failed, setFailed] = useState(false);
  const [totalCount, setTotalCount] = useState<number>(0);

  // Font size & audio & bookmarks
  const [fontSize, setFontSize] = useState<number>(18);
  const [bookmarkedIds, setBookmarkedIds] = useState<Record<string, boolean>>({});
  // Read-aloud uses the shared player (chunked neural voice, offline cache, one sound at a time).
  const tts = useTts();
  const ttsActive = tts.key?.startsWith("synax:") ? tts.key.slice(6) : null;
  const playingId = ttsActive && (tts.status === "playing" || tts.status === "paused") ? ttsActive : null;
  const audioLoadingId = ttsActive && tts.status === "loading" ? ttsActive : null;
  const ttsFailed = ttsActive !== null && tts.status === "error";
  useEffect(() => {
    if (ttsFailed) toast.error(tx("audioIsNotAvailableRightNow"));
  }, [ttsFailed, tx]);

  // Selected story for expanded reading modal / detail view
  const [activeModalStory, setActiveModalStory] = useState<SynaxariumStory | null>(null);
  const storyDialogRef = useModalA11y(() => setActiveModalStory(null), tx("aSynaxariumStory"));

  useEffect(() => {
    const savedSize = localStorage.getItem("synaxarium-font-size");
    if (savedSize) setFontSize(Number(savedSize));

    const savedBookmarks = localStorage.getItem("synaxarium-bookmarks");
    if (savedBookmarks) {
      try {
        setBookmarkedIds(JSON.parse(savedBookmarks));
      } catch { }
    }
  }, []);

  const updateFontSize = (delta: number) => {
    setFontSize((prev) => {
      const next = Math.min(Math.max(prev + delta, 14), 28);
      localStorage.setItem("synaxarium-font-size", String(next));
      return next;
    });
  };

  const toggleBookmark = (id: string, title: string) => {
    setBookmarkedIds((prev) => {
      const updated = { ...prev, [id]: !prev[id] };
      localStorage.setItem("synaxarium-bookmarks", JSON.stringify(updated));
      if (updated[id]) {
        toast.success(tx("savedTitle", { title }));
      } else {
        toast.info(tx("removed"));
      }
      return updated;
    });
  };

  const stopAudio = () => stopTts();

  const playStoryNarration = (id: string, text: string) => {
    if (playingId === id || audioLoadingId === id) {
      stopTts();
      return;
    }
    if (!text?.trim()) {
      toast.error(tx("thereIsNoTextToRead"));
      return;
    }
    speak(text, { key: `synax:${id}` });
  };

  const fetchStories = async () => {
    const request = ++latestRequest.current; // only the last request may write to the screen
    const isLatest = () => request === latestRequest.current;
    setFailed(false);
    setLoading(true);
    stopAudio();
    let shown = false; // a saved copy is on the screen

    try {
      const params = new URLSearchParams();
      if (searchQuery.trim()) {
        params.set("q", searchQuery.trim());
      } else {
        if (selectedMonth) params.set("month", String(selectedMonth));
        if (viewMode === "day" && selectedDay) params.set("day", String(selectedDay));
      }

      if (selectedCategory && selectedCategory !== "all") {
        params.set("category", selectedCategory);
      }

      const cacheKey = `synaxarium_${selectedMonth}_${selectedDay}_${viewMode}_${selectedCategory}_${searchQuery.trim()}`;
      const cached = localStorage.getItem(cacheKey);
      if (cached) {
        try {
          const parsed = JSON.parse(cached);
          if (parsed.stories && parsed.stories.length > 0) {
            setStories(parsed.stories);
            setTotalCount(parsed.total || parsed.stories.length);
            shown = true;
            setLoading(false);
          }
        } catch {}
      }

      const res = await fetchWithTimeout(`/api/synaxarium?${params.toString()}`);
      if (!isLatest()) return;
      if (res.ok) {
        const json = await res.json();
        if (!isLatest()) return;
        setStories(json.stories || []);
        setTotalCount(json.total || 0);
        try {
          localStorage.setItem(cacheKey, JSON.stringify({ stories: json.stories || [], total: json.total || 0 }));
        } catch {}
      } else if (!shown) {
        setStories([]);
        setTotalCount(0);
        setFailed(true);
      }
    } catch {
      if (isLatest() && !shown) setFailed(true);
    } finally {
      if (isLatest()) setLoading(false);
    }
  };

  const fetchStoriesEvent = useEffectEvent(fetchStories);
  useEffect(() => {
    fetchStoriesEvent();
  }, [selectedMonth, selectedDay, selectedCategory, viewMode]);

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (searchQuery.trim()) {
      setViewMode("search");
    }
    fetchStories();
  };

  const clearSearch = () => {
    setSearchQuery("");
    setViewMode("day");
  };

  const handleTodayClick = () => {
    setSelectedMonth(todayCoptic.month);
    setSelectedDay(todayCoptic.day);
    setViewMode("day");
    setSearchQuery("");
  };

  const handlePrevDay = () => {
    if (selectedDay > 1) {
      setSelectedDay(selectedDay - 1);
    } else {
      const prevMonth = selectedMonth === 1 ? 13 : selectedMonth - 1;
      const maxDays = prevMonth === 13 ? 6 : 30;
      setSelectedMonth(prevMonth);
      setSelectedDay(maxDays);
    }
  };

  const handleNextDay = () => {
    const maxDays = selectedMonth === 13 ? 6 : 30;
    if (selectedDay < maxDays) {
      setSelectedDay(selectedDay + 1);
    } else {
      const nextMonth = selectedMonth === 13 ? 1 : selectedMonth + 1;
      setSelectedMonth(nextMonth);
      setSelectedDay(1);
    }
  };

  const currentMonthMeta = COPTIC_MONTHS.find((m) => m.id === selectedMonth) || COPTIC_MONTHS[0];

  return (
    <div className="min-h-screen pb-4 bg-stone-50/60 dark:bg-zinc-950 text-stone-900 dark:text-zinc-100" dir={isRtl ? "rtl" : "ltr"}>

      {/* Sticky Hero Bar */}
      <div className="border-b border-amber-900/10 dark:border-amber-500/10 bg-white/80 dark:bg-zinc-900/80 backdrop-blur-md sticky top-0 z-30 shadow-xs">
        <div className="mx-auto px-2 py-2 max-w-8xl flex flex-col md:flex-row items-center justify-between gap-2">
          {/* Header title */}
          <div className="flex items-center gap-2">
            <BackButton
              className="p-2 bg-zinc-200 dark:bg-zinc-800 rounded-full hover:bg-zinc-300 dark:hover:bg-zinc-700 transition self-baseline inline-flex"
              iconSize={18}
              title={t("back")}
            />
            <div className="w-12 h-12 rounded-xl bg-red-700/10 dark:bg-red-500/10 text-red-700 dark:text-red-400 flex items-center justify-center font-bold">
              <Flame className="w-8 h-8" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-lg font-bold text-amber-950 dark:text-amber-400">{t("title")}</h1>
                <Badge variant="outline" className="text-amber-800 border-amber-700/30 dark:text-amber-300 text-xs font-semibold px-2">
                  {locale === "ar" ? todayCoptic.formattedAr : todayCoptic.formattedEn}
                </Badge>
              </div>
              <div className="flex items-center gap-2 flex-wrap">
                <p className="text-xs text-stone-500 dark:text-zinc-400 font-medium">
                  {t("subtitle")}
                </p>
                <Badge variant="outline" className="bg-amber-50 dark:bg-amber-950/50 text-amber-800 dark:text-amber-300 border-amber-300 dark:border-amber-700/60 text-[10px] font-bold">
                  {tx("completeEditionOfTheSyrianMonastery")}
                </Badge>
              </div>
            </div>
          </div>

          {/* Top Controls: Font size, Today, Katamaros link */}
          <div className="flex items-center gap-2 flex-wrap justify-center">
            {/* Font size */}
            <div className="flex items-center bg-stone-100 dark:bg-zinc-800 rounded-lg p-2 border border-stone-200 dark:border-zinc-700">
              <button
                onClick={() => updateFontSize(-1)}
                className="p-2 hover:bg-stone-200 dark:hover:bg-zinc-700 rounded-md text-stone-600 dark:text-zinc-300 transition"
                title="Zoom Out"
              >
                <ZoomOut className="w-8 h-8" />
              </button>
              <span className="px-2 text-xs font-bold text-stone-700 dark:text-zinc-300 font-mono">{fontSize}</span>
              <button
                onClick={() => updateFontSize(1)}
                className="p-2 hover:bg-stone-200 dark:hover:bg-zinc-700 rounded-md text-stone-600 dark:text-zinc-300 transition"
                title="Zoom In"
              >
                <ZoomIn className="w-8 h-8" />
              </button>
            </div>

            {/* <Button
              onClick={handleTodayClick}
              variant="outline"
              className="h-8 text-xs font-bold border-amber-700/30 text-amber-900 dark:text-amber-300 hover:bg-amber-50 dark:hover:bg-amber-950/30 rounded-lg"
            >
              {t("todaySynaxarium")}
            </Button> */}

            <Link
              href="/readings"
              className="h-8 text-xs font-semibold px-2 rounded-lg flex items-center gap-2 border border-stone-200 dark:border-zinc-700 text-stone-700 dark:text-zinc-300 hover:bg-stone-100 dark:hover:bg-zinc-800"
            >
              <BookOpen className="w-8 h-8 text-amber-700" />
              <span>{t("dailyKatamaros")}</span>
            </Link>
          </div>
        </div>
      </div>

      <div className="container mx-auto px-2 py-4 max-w-8xl space-y-4">
        {/* Search & Month Selector Card */}
        <Card className="rounded-2xl border-stone-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 shadow-xs overflow-hidden">
          <CardContent className="p-4 space-y-2">
            {/* Search Bar */}
            <form onSubmit={handleSearchSubmit} className="flex gap-2">
              <div className="relative flex-1">
                <Search className="absolute right-2 top-1/3 -translate-y-1/2 text-stone-400 w-6 h-6" />
                <Input
                  type="text"
                  placeholder={t("searchPlaceholder")}
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="ps-12 pe-8 bg-stone-50 dark:bg-zinc-800/80 border-stone-200 dark:border-zinc-700 rounded-xl text-xs sm:text-sm h-14"
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={clearSearch}
                    className="absolute left-2 top-1/2 -translate-y-1/2 text-stone-400 hover:text-stone-600"
                  >
                    <X className="w-8 h-8" />
                  </button>
                )}
              </div>
              <Button
                type="submit"
                className="bg-amber-700 hover:bg-amber-800 text-white rounded-xl text-xs font-bold px-4 h-8"
              >
                {tx("search")}
              </Button>
            </form>

            {/* Month Carousel / Buttons */}
            <div className="space-y-2 pt-2 border-t border-stone-100 dark:border-zinc-800">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-bold text-stone-600 dark:text-zinc-400">{t("copticMonths")}</span>
                <span className="text-[11px] font-semibold text-amber-800 dark:text-amber-400">
                  {locale === "en" ? currentMonthMeta.nameEn : locale === "cop" ? <span lang="cop" dir="ltr">{currentMonthMeta.nameCop}</span> : currentMonthMeta.nameAr}
                </span>
              </div>

              <div className="flex items-center gap-2 overflow-x-auto pb-2 scrollbar-thin">
                {COPTIC_MONTHS.map((m) => (
                  <button
                    key={m.id}
                    onClick={() => {
                      setSelectedMonth(m.id);
                      if (selectedDay > m.days) setSelectedDay(m.days);
                      if (viewMode === "search") setViewMode("day");
                    }}
                    className={cn(
                      "px-2 py-2 rounded-xl text-xs font-bold whitespace-nowrap transition border",
                      selectedMonth === m.id
                        ? "bg-amber-700 text-white border-amber-700 shadow-xs"
                        : "bg-stone-50 dark:bg-zinc-800/60 text-stone-700 dark:text-zinc-300 border-stone-200 dark:border-zinc-700 hover:bg-stone-100"
                    )}
                  >
                    {locale === "en" ? m.nameEn : locale === "cop" ? <span lang="cop" dir="ltr">{m.nameCop}</span> : m.nameAr}
                  </button>
                ))}
              </div>
            </div>

            {/* Day Selector Numbers */}
            <div className="space-y-2 pt-2 border-t border-stone-100 dark:border-zinc-800">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <span className="text-[11px] font-bold text-stone-600 dark:text-zinc-400">
                    {t("copticDays", { month: locale === "ar" ? currentMonthMeta.nameAr : currentMonthMeta.nameEn })}
                  </span>
                  <div className="flex items-center gap-1">
                    <button
                      onClick={handlePrevDay}
                      className="p-1 hover:bg-stone-200 dark:hover:bg-zinc-800 rounded text-stone-600 dark:text-zinc-300"
                      title="Previous Day"
                    >
                      <ChevronRight className="ltr:rotate-180 w-10 h-10" />
                    </button>
                    <button
                      onClick={handleNextDay}
                      className="p-1 hover:bg-stone-200 dark:hover:bg-zinc-800 rounded text-stone-600 dark:text-zinc-300"
                      title="Next Day"
                    >
                      <ChevronLeft className="ltr:rotate-180 w-10 h-10" />
                    </button>
                  </div>
                </div>
                <div className="flex gap-2">
                  <button
                    onClick={() => setViewMode(viewMode === "month" ? "day" : "month")}
                    className={cn(
                      "min-h-9 text-xs font-bold px-2 py-1 rounded-md border",
                      viewMode === "month"
                        ? "bg-amber-100 text-amber-900 border-amber-300 dark:bg-amber-950/60 dark:text-amber-300"
                        : "text-stone-600 hover:text-stone-800 dark:text-stone-300"
                    )}
                  >
                    {viewMode === "month" ? t("viewDay") : t("viewMonth")}
                  </button>
                </div>
              </div>

              {viewMode !== "month" && (
                <div className="grid grid-cols-10 sm:grid-cols-15 gap-1">
                  {Array.from({ length: currentMonthMeta.days }, (_, i) => i + 1).map((d) => (
                    <button
                      key={d}
                      onClick={() => {
                        setSelectedDay(d);
                        setViewMode("day");
                      }}
                      className={cn(
                        "h-8 rounded-lg text-xs font-bold flex items-center justify-center transition border",
                        selectedDay === d && viewMode === "day"
                          ? "bg-amber-700 text-white border-amber-700 shadow-xs"
                          : "bg-stone-50 dark:bg-zinc-800/60 text-stone-700 dark:text-zinc-300 border-stone-200 dark:border-zinc-700 hover:bg-stone-100"
                      )}
                    >
                      {d}
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* Category Filter Pills */}
            <div className="pt-2 border-t border-stone-100 dark:border-zinc-800 flex items-center gap-2 overflow-x-auto pb-2 scrollbar-thin">
              {CATEGORIES.map((cat) => {
                const Icon = cat.icon;
                const active = selectedCategory === cat.id;
                return (
                  <button
                    key={cat.id}
                    onClick={() => setSelectedCategory(cat.id)}
                    className={cn(
                      "px-2 py-1 rounded-lg text-xs font-semibold whitespace-nowrap flex items-center gap-1 border transition",
                      active
                        ? "bg-amber-900 text-white border-amber-900 dark:bg-amber-500 dark:text-zinc-950"
                        : "bg-stone-50 dark:bg-zinc-800/60 text-stone-600 dark:text-zinc-400 border-stone-200 dark:border-zinc-700 hover:bg-stone-100"
                    )}
                  >
                    <Icon className="w-8 h-8" />
                    <span>{cat.label}</span>
                  </button>
                );
              })}
            </div>
          </CardContent>
        </Card>

        {/* Header for Current Selection */}
        <div className="flex items-center justify-between px-2">
          <div>
            <h2 className="text-base font-bold text-amber-950 dark:text-amber-300 flex items-center gap-2">
              <Flame className="w-10 h-10 text-red-500" />
              {searchQuery ? (
                <span>{t("searchResults", { query: searchQuery })}</span>
              ) : viewMode === "month" ? (
                <span>{t("monthCommemorations", { month: locale === "ar" ? currentMonthMeta.nameAr : currentMonthMeta.nameEn })}</span>
              ) : (
                <span>{t("dayCommemorations", { day: selectedDay, month: locale === "ar" ? currentMonthMeta.nameAr : currentMonthMeta.nameEn })}</span>
              )}
            </h2>
            <p className="text-xs text-stone-500 dark:text-stone-300">{t("foundCount", { count: totalCount })}</p>
          </div>
        </div>

        {/* Stories List */}
        {loading ? (
          <ReadingSkeleton label={t("loadingStories")} />
        ) : failed ? (
          <LoadFailed onRetry={() => void fetchStories()} />
        ) : stories.length > 0 ? (
          <div className="space-y-2">
            {stories.map((story) => (
              <StoryCard
                key={story.id}
                story={story}
                fontSize={fontSize}
                isPlaying={playingId === story.id}
                isLoadingAudio={audioLoadingId === story.id}
                isBookmarked={!!bookmarkedIds[story.id]}
                onPlay={() => playStoryNarration(story.id, story.textAr || story.textEn)}
                onBookmark={() => toggleBookmark(story.id, story.titleAr || story.titleEn)}
                onExpand={() => setActiveModalStory(story)}
              />
            ))}
          </div>
        ) : (
          <div className="text-center py-8 px-4 bg-white/70 dark:bg-zinc-900/70 backdrop-blur-md rounded-3xl border border-stone-200/60 dark:border-zinc-800 space-y-2">
            <Flame className="w-12 h-12 text-amber-500/40 mx-auto" />
            <div className="space-y-2">
              <h3 className="text-lg font-bold text-stone-700 dark:text-zinc-200">
                {t("noStoriesFound")}
              </h3>
              <p className="text-xs text-stone-500 dark:text-stone-300 max-w-md mx-auto leading-relaxed">
                {t("noStoriesHint")}
              </p>
            </div>
            <div className="flex items-center justify-center gap-2 pt-2">
              <Button
                variant="outline"
                size="sm"
                onClick={handleTodayClick}
                className="rounded-xl text-xs font-bold"
              >
                {t("todaySynaxarium")}
              </Button>
              <Button
                variant="outline"
                size="sm"
                onClick={fetchStories}
                className="rounded-xl text-xs font-bold"
              >
                {t("refresh") || tx("tryAgain")}
              </Button>
            </div>
          </div>
        )}
      </div>

      {/* Full Story Dialog / Expanded View */}
      {activeModalStory && (
        <div ref={storyDialogRef} className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-2">
          <div
            className="bg-white dark:bg-zinc-900 rounded-3xl max-w-3xl w-full max-h-[90vh] flex flex-col shadow-2xl border border-amber-900/20 overflow-hidden"
            dir={isRtl ? "rtl" : "ltr"}
          >
            <div className="p-4 border-b border-stone-100 dark:border-zinc-800 flex items-center justify-between bg-amber-50/50 dark:bg-zinc-800/50">
              <div className="flex items-center gap-2">
                <Flame className="w-10 h-10 text-red-500" />
                <div>
                  <h3 lang="ar" dir="auto" className="text-sm font-bold text-amber-950 dark:text-amber-300">
                    {activeModalStory.titleAr || activeModalStory.titleEn}
                  </h3>
                  <Badge variant="outline" className="text-[10px] text-amber-800 border-amber-700/30">
                    {activeModalStory.day} <ArLabel>{activeModalStory.monthNameAr}</ArLabel>
                  </Badge>
                </div>
              </div>
              <button
                onClick={() => setActiveModalStory(null)}
                className="p-2 rounded-full hover:bg-stone-200 dark:hover:bg-zinc-700 text-stone-500 dark:text-stone-300"
              >
                <X className="w-10 h-10" />
              </button>
            </div>

            <div className="p-6 overflow-y-auto space-y-4">
              <div
                className="text-stone-800 dark:text-zinc-200 leading-relaxed font-serif text-justify"
                style={{ fontSize: `${fontSize}px`, lineHeight: `${fontSize * 1.9}px` }}
                lang="ar" dir="auto"
                dangerouslySetInnerHTML={{ __html: sanitizeHtml(activeModalStory.textAr || activeModalStory.textEn) }}
              />
            </div>

            <div className="p-4 border-t border-stone-100 dark:border-zinc-800 bg-stone-50 dark:bg-zinc-800/40 flex items-center justify-between">
              <Button
                variant="outline"
                onClick={() => playStoryNarration(activeModalStory.id, activeModalStory.textAr || activeModalStory.textEn)}
                className="text-xs font-semibold flex items-center gap-1"
              >
                {playingId === activeModalStory.id ? (
                  <>
                    <VolumeX className="w-10 h-10 text-red-600" />
                    <span>{t("stopAudio")}</span>
                  </>
                ) : (
                  <>
                    <Volume2 className="w-10 h-10 text-amber-700" />
                    <span>{t("listen")}</span>
                  </>
                )}
              </Button>

              <Button
                onClick={() => setActiveModalStory(null)}
                className="bg-amber-700 hover:bg-amber-800 text-white rounded-xl text-xs font-bold"
              >
                {t("categories.all") === "All" ? "Close" : tx("close")}
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function StoryCard({
  story,
  fontSize,
  isPlaying,
  isLoadingAudio,
  isBookmarked,
  onPlay,
  onBookmark,
  onExpand,
}: {
  story: SynaxariumStory;
  fontSize: number;
  isPlaying: boolean;
  isLoadingAudio: boolean;
  isBookmarked: boolean;
  onPlay: () => void;
  onBookmark: () => void;
  onExpand: () => void;
}) {
  const t = useTranslations("Synaxarium");
  const [copied, setCopied] = useState(false);
  const [expanded, setExpanded] = useState(false);

  const handleCopy = async () => {
    const clean = htmlToPlainText(story.textAr || story.textEn);
    if (!(await copyWithToast(`${story.titleAr || story.titleEn}\n\n${clean}`, t("copySuccess")))) return;
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <Card className="rounded-2xl border-stone-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 shadow-xs overflow-hidden">
      <CardHeader className="py-2 px-4 bg-linear-to-r from-amber-50/60 to-transparent dark:from-amber-950/20 border-b border-stone-100 dark:border-zinc-800 flex flex-row items-center justify-between">
        <div className="flex items-center gap-2 flex-1 min-w-0">
          <div className="w-10 h-10 rounded-lg bg-amber-700/10 text-amber-800 dark:text-amber-300 flex items-center justify-center shrink-0 font-bold text-[10px]">
            {story.day}
          </div>
          <CardTitle lang="ar" dir="auto" className="text-xs sm:text-sm font-bold text-amber-950 dark:text-amber-400 truncate">
            {story.titleAr || story.titleEn}
          </CardTitle>
          <Badge variant="outline" className="text-[10px] hidden sm:inline-flex border-amber-700/30 text-amber-800 dark:text-amber-300">
            <ArLabel>{story.monthNameAr}</ArLabel>
          </Badge>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          {/* Audio */}
          <Button
            variant="ghost"
            onClick={onPlay}
            disabled={isLoadingAudio}
            className={cn(
              "h-8 w-8 px-2 rounded-lg",
              isPlaying ? "text-amber-700 bg-amber-100 dark:bg-amber-950/60" : "text-stone-500 dark:text-stone-300"
            )}
            title={isPlaying ? t("stopAudio") : t("listen")}
          >
            {isLoadingAudio ? (
              <Loader2 className="w-6 h-6 animate-spin" />
            ) : isPlaying ? (
              <VolumeX className="w-6 h-6" />
            ) : (
              <Volume2 className="w-6 h-6" />
            )}
          </Button>

          {/* Copy */}
          <Button
            variant="ghost"
            onClick={handleCopy}
            className="h-8 w-8 px-2 rounded-lg text-stone-500 dark:text-stone-300"
            title={t("copySuccess")}
          >
            {copied ? <Check className=" text-green-600" size={14} /> : <Copy className="" size={14} />}
          </Button>

          {/* Bookmark */}
          <Button
            variant="ghost"
            onClick={onBookmark}
            className={cn(
              "h-8 w-8 px-2 rounded-lg",
              isBookmarked ? "text-amber-700" : "text-stone-400"
            )}
            title={isBookmarked ? t("bookmarkSaved", { title: story.titleAr || story.titleEn }) : "Bookmark"}
          >
            {isBookmarked ? <BookmarkCheck className="w-6 h-6" /> : <Bookmark className="w-6 h-6" />}
          </Button>
        </div>
      </CardHeader>

      <CardContent className="p-2 space-y-2">
        <div
          className={cn(
            "text-stone-800 dark:text-zinc-200 leading-relaxed font-serif text-justify transition-all",
            !expanded && "line-clamp-4"
          )}
          style={{ fontSize: `${fontSize}px`, lineHeight: `${fontSize * 1.8}px` }}
          lang="ar" dir="auto"
          dangerouslySetInnerHTML={{ __html: sanitizeHtml(story.textAr || story.textEn) }}
        />

        <div className="flex items-center justify-between pt-2 border-t border-stone-50 dark:border-zinc-800/60">
          <button
            onClick={() => setExpanded(!expanded)}
            className="text-xs font-bold text-amber-800 dark:text-amber-400 hover:underline"
          >
            {expanded ? t("collapseInline") : t("expandInline")}
          </button>

          <Button
            variant="ghost"
            onClick={onExpand}
            className="text-xs text-stone-600 dark:text-zinc-400 hover:text-amber-800 pe-12 left-4"
          >
            {t("showMore")}
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}
