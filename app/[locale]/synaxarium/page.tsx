"use client";
import PageHeader from "@/components/shell/PageHeader";
import TodayPage from "@/components/shell/TodayPage";
import { PageShell } from "@/components/shell/PageShell";
import ReadingComfortToolbar from "@/components/a11y/ReadingComfortToolbar";
import { fetchWithTimeout } from "@/lib/fetch-timeout";
import { SectionSkeleton } from "@/components/loading/PageSkeleton";
import LoadFailed from "@/components/LoadFailed";
import { copyWithToast } from "@/lib/share";
import ArLabel from "@/components/ArLabel";
import { Link } from "@/i18n/navigation";
import { speak, stop as stopTts } from "@/lib/audio/tts-player";
import { useTts } from "@/lib/audio/use-tts";

import React, { useRef, useState, useEffect, useEffectEvent, useMemo } from "react";
import { sanitizeHtml } from "@/lib/sanitize-html";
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
  Copy,
  Check,
  Users,
  Cross,
  Sparkles,
  X
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import { getCopticDate, COPTIC_MONTHS } from "@/lib/coptic-date";
import { toast } from "@/lib/toast";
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

function Synaxarium() {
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
    const savedBookmarks = localStorage.getItem("synaxarium-bookmarks");
    if (savedBookmarks) {
      try {
        setBookmarkedIds(JSON.parse(savedBookmarks));
      } catch { }
    }
  }, []);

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
    <div className="text-foreground" dir={isRtl ? "rtl" : "ltr"}>

      <PageHeader
        title={t("title")}
        subtitle={locale === "ar" ? todayCoptic.formattedAr : todayCoptic.formattedEn}
        actions={
          <>
            <Link
              href="/readings"
              title={t("dailyKatamaros")}
              className="flex size-11 items-center justify-center gap-2 rounded-full text-sm font-bold hover:bg-muted md:w-auto md:px-4"
            >
              <BookOpen aria-hidden className="size-5" />
              <span className="sr-only md:not-sr-only">{t("dailyKatamaros")}</span>
            </Link>
            <ReadingComfortToolbar />
          </>
        }
      />

      <PageShell className="space-y-4">
        <p className="text-sm text-muted-foreground">
          {t("subtitle")} · {tx("completeEditionOfTheSyrianMonastery")}
        </p>
        {/* Search & Month Selector Card */}
        <Card className="rounded-2xl border-border bg-card shadow-xs overflow-hidden">
          <CardContent className="p-4 space-y-2">
            {/* Search Bar */}
            <form onSubmit={handleSearchSubmit} className="flex gap-2">
              <div className="relative flex-1">
                <Search className="pointer-events-none absolute start-3 top-1/2 -translate-y-1/2 text-muted-foreground size-5" />
                <Input
                  type="text"
                  placeholder={t("searchPlaceholder")}
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="ps-11 pe-11"
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={clearSearch}
                    className="absolute end-0 top-0 grid size-11 place-items-center text-muted-foreground hover:text-foreground"
                  >
                    <X className="size-5" />
                  </button>
                )}
              </div>
              <Button
                type="submit"
                className="bg-primary hover:bg-primary/90 text-primary-foreground px-5"
              >
                {tx("search")}
              </Button>
            </form>

            {/* Month Carousel / Buttons */}
            <div className="space-y-2 pt-2 border-t border-border">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-muted-foreground">{t("copticMonths")}</span>
                <span className="text-xs font-semibold text-primary-readable">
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
                      "min-h-11 px-4 rounded-full text-sm font-bold whitespace-nowrap transition border",
                      selectedMonth === m.id
                        ? "bg-primary text-primary-foreground border-transparent shadow-xs"
                        : "bg-muted text-foreground border-border hover:bg-muted"
                    )}
                  >
                    {locale === "en" ? m.nameEn : locale === "cop" ? <span lang="cop" dir="ltr">{m.nameCop}</span> : m.nameAr}
                  </button>
                ))}
              </div>
            </div>

            {/* Day Selector Numbers */}
            <div className="space-y-2 pt-2 border-t border-border">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <span className="text-xs font-bold text-muted-foreground">
                    {t("copticDays", { month: locale === "ar" ? currentMonthMeta.nameAr : currentMonthMeta.nameEn })}
                  </span>
                  <div className="flex items-center gap-1">
                    <button
                      onClick={handlePrevDay}
                      className="grid size-11 place-items-center rounded-full text-muted-foreground hover:bg-muted"
                      title="Previous Day"
                    >
                      <ChevronRight className="ltr:rotate-180 size-5" />
                    </button>
                    <button
                      onClick={handleNextDay}
                      className="grid size-11 place-items-center rounded-full text-muted-foreground hover:bg-muted"
                      title="Next Day"
                    >
                      <ChevronLeft className="ltr:rotate-180 size-5" />
                    </button>
                  </div>
                </div>
                <div className="flex gap-2">
                  <button
                    onClick={() => setViewMode(viewMode === "month" ? "day" : "month")}
                    className={cn(
                      "min-h-9 text-xs font-bold px-2 py-1 rounded-md border",
                      viewMode === "month"
                        ? "bg-primary/10 text-primary-readable border-primary/30"
                        : "text-muted-foreground hover:text-foreground"
                    )}
                  >
                    {viewMode === "month" ? t("viewDay") : t("viewMonth")}
                  </button>
                </div>
              </div>

              {viewMode !== "month" && (
                <div className="grid grid-cols-6 gap-1.5 sm:grid-cols-10 lg:grid-cols-15">
                  {Array.from({ length: currentMonthMeta.days }, (_, i) => i + 1).map((d) => (
                    <button
                      key={d}
                      onClick={() => {
                        setSelectedDay(d);
                        setViewMode("day");
                      }}
                      className={cn(
                        "h-11 rounded-xl text-sm font-bold flex items-center justify-center transition border",
                        selectedDay === d && viewMode === "day"
                          ? "bg-primary text-primary-foreground border-transparent shadow-xs"
                          : "bg-muted text-foreground border-border hover:bg-muted"
                      )}
                    >
                      {d}
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* Category Filter Pills */}
            <div className="pt-2 border-t border-border flex items-center gap-2 overflow-x-auto pb-2 scrollbar-thin">
              {CATEGORIES.map((cat) => {
                const Icon = cat.icon;
                const active = selectedCategory === cat.id;
                return (
                  <button
                    key={cat.id}
                    onClick={() => setSelectedCategory(cat.id)}
                    className={cn(
                      "min-h-11 px-4 rounded-full text-sm font-bold whitespace-nowrap flex items-center gap-2 border transition",
                      active
                        ? "bg-primary text-primary-foreground border-transparent"
                        : "bg-muted text-muted-foreground border-border hover:bg-muted"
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
            <h2 className="text-base font-bold text-primary-readable flex items-center gap-2">
              <Flame className="size-5 text-danger" />
              {searchQuery ? (
                <span>{t("searchResults", { query: searchQuery })}</span>
              ) : viewMode === "month" ? (
                <span>{t("monthCommemorations", { month: locale === "ar" ? currentMonthMeta.nameAr : currentMonthMeta.nameEn })}</span>
              ) : (
                <span>{t("dayCommemorations", { day: selectedDay, month: locale === "ar" ? currentMonthMeta.nameAr : currentMonthMeta.nameEn })}</span>
              )}
            </h2>
            <p className="text-xs text-muted-foreground">{t("foundCount", { count: totalCount })}</p>
          </div>
        </div>

        {/* Stories List */}
        {loading ? (
          <SectionSkeleton variant="reader" label={t("loadingStories")} />
        ) : failed ? (
          <LoadFailed onRetry={() => void fetchStories()} />
        ) : stories.length > 0 ? (
          <div className="space-y-2">
            {stories.map((story) => (
              <StoryCard
                key={story.id}
                story={story}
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
          <div className="text-center py-8 px-4 bg-card rounded-2xl border border-border space-y-2">
            <Flame className="size-5 text-primary-readable mx-auto" />
            <div className="space-y-2">
              <h3 className="text-lg font-bold text-foreground">
                {t("noStoriesFound")}
              </h3>
              <p className="text-xs text-muted-foreground max-w-md mx-auto leading-relaxed">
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
      </PageShell>

      {/* Full Story Dialog / Expanded View */}
      {activeModalStory && (
        <div ref={storyDialogRef} className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-2">
          <div
            className="bg-card rounded-2xl max-w-3xl w-full max-h-[90vh] flex flex-col shadow-sm border border-primary/30 overflow-hidden"
            dir={isRtl ? "rtl" : "ltr"}
          >
            <div className="p-4 border-b border-border flex items-center justify-between bg-primary/10">
              <div className="flex items-center gap-2">
                <Flame className="size-5 text-danger" />
                <div>
                  <h3 lang="ar" dir="auto" className="text-sm font-bold text-primary-readable">
                    {activeModalStory.titleAr || activeModalStory.titleEn}
                  </h3>
                  <Badge variant="outline" className="text-xs text-primary-readable border-primary/30">
                    {activeModalStory.day} <ArLabel>{activeModalStory.monthNameAr}</ArLabel>
                  </Badge>
                </div>
              </div>
              <button
                onClick={() => setActiveModalStory(null)}
                className="p-2 rounded-full hover:bg-muted text-muted-foreground"
              >
                <X className="size-5" />
              </button>
            </div>

            <div className="p-6 overflow-y-auto space-y-4">
              <div
                className="text-foreground leading-relaxed font-serif text-justify"
                style={{ fontSize: "1.1875rem", lineHeight: 2 }}
                lang="ar" dir="auto"
                dangerouslySetInnerHTML={{ __html: sanitizeHtml(activeModalStory.textAr || activeModalStory.textEn) }}
              />
            </div>

            <div className="p-4 border-t border-border bg-muted flex items-center justify-between">
              <Button
                variant="outline"
                onClick={() => playStoryNarration(activeModalStory.id, activeModalStory.textAr || activeModalStory.textEn)}
                className="text-xs font-semibold flex items-center gap-1"
              >
                {playingId === activeModalStory.id ? (
                  <>
                    <VolumeX className="size-5 text-danger" />
                    <span>{t("stopAudio")}</span>
                  </>
                ) : (
                  <>
                    <Volume2 className="size-5 text-primary-readable" />
                    <span>{t("listen")}</span>
                  </>
                )}
              </Button>

              <Button
                onClick={() => setActiveModalStory(null)}
                className="bg-primary hover:bg-primary/90 text-primary-foreground rounded-xl text-xs font-bold"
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
  isPlaying,
  isLoadingAudio,
  isBookmarked,
  onPlay,
  onBookmark,
  onExpand,
}: {
  story: SynaxariumStory;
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
    <Card className="rounded-2xl border-border bg-card shadow-xs overflow-hidden">
      <CardHeader className="py-2 px-4 bg-primary/10 to-transparent border-b border-border flex flex-row items-center justify-between">
        <div className="flex items-center gap-2 flex-1 min-w-0">
          <div className="w-10 h-10 rounded-lg bg-primary/10 text-primary-readable flex items-center justify-center shrink-0 font-bold text-xs">
            {story.day}
          </div>
          <CardTitle lang="ar" dir="auto" className="text-xs sm:text-sm font-bold text-primary-readable truncate">
            {story.titleAr || story.titleEn}
          </CardTitle>
          <Badge variant="outline" className="text-xs hidden sm:inline-flex border-primary/30 text-primary-readable">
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
              "size-11 p-0 rounded-xl",
              isPlaying ? "text-primary-readable bg-primary/10" : "text-muted-foreground"
            )}
            title={isPlaying ? t("stopAudio") : t("listen")}
          >
            {isLoadingAudio ? (
              <Loader2 className="size-6 animate-spin" />
            ) : isPlaying ? (
              <VolumeX className="size-6" />
            ) : (
              <Volume2 className="size-6" />
            )}
          </Button>

          {/* Copy */}
          <Button
            variant="ghost"
            onClick={handleCopy}
            className="h-8 w-8 px-2 rounded-lg text-muted-foreground"
            title={t("copySuccess")}
          >
            {copied ? <Check className=" text-success" size={14} /> : <Copy className="" size={14} />}
          </Button>

          {/* Bookmark */}
          <Button
            variant="ghost"
            onClick={onBookmark}
            className={cn(
              "size-11 p-0 rounded-xl",
              isBookmarked ? "text-primary-readable" : "text-muted-foreground"
            )}
            title={isBookmarked ? t("bookmarkSaved", { title: story.titleAr || story.titleEn }) : "Bookmark"}
          >
            {isBookmarked ? <BookmarkCheck className="size-6" /> : <Bookmark className="size-6" />}
          </Button>
        </div>
      </CardHeader>

      <CardContent className="p-2 space-y-2">
        <div
          className={cn(
            "text-foreground leading-relaxed font-serif text-justify transition-all",
            !expanded && "line-clamp-4"
          )}
          style={{ fontSize: "1.1875rem", lineHeight: 2 }}
          lang="ar" dir="auto"
          dangerouslySetInnerHTML={{ __html: sanitizeHtml(story.textAr || story.textEn) }}
        />

        <div className="flex items-center justify-between pt-2 border-t border-border">
          <button
            onClick={() => setExpanded(!expanded)}
            className="text-xs font-bold text-primary-readable hover:underline"
          >
            {expanded ? t("collapseInline") : t("expandInline")}
          </button>

          <Button
            variant="ghost"
            onClick={onExpand}
            className="text-xs text-muted-foreground hover:text-primary-readable pe-12 left-4"
          >
            {t("showMore")}
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}

export default function SynaxariumPage() {
  const t = useTranslations("Synaxarium");
  return (
    <TodayPage title={t("title")} variant="reader">
      <Synaxarium />
    </TodayPage>
  );
}
