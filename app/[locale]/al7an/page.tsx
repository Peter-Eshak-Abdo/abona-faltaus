"use client";
import ActionableErrorCard from "@/components/errors/ActionableErrorCard";
import type { ErrorCode } from "@/lib/errors/error-catalog";
import PageHeader from "@/components/shell/PageHeader";
import PillTabs from "@/components/shell/PillTabs";
import { Input } from "@/components/ui/input";
import { Loader2, Music } from "lucide-react";
import { toast } from "@/lib/toast";
import { shareOrCopy } from "@/lib/share";
import { findCachedAudioUrl } from "@/lib/audio-cache";
import { useState, useMemo, useRef, TouchEvent } from "react";
import { motion, AnimatePresence } from "framer-motion";
import Image from "next/image";
import al7anData from "@/public/al7an-all.json";
import OfflineAudioButton from "@/components/al7an/OfflineAudioButton";
import CopticFontPreload from "@/components/CopticFontPreload";
import { useTranslations } from "next-intl";
import { useModalA11y } from "@/lib/use-modal-a11y";

type Verse = {
  ar?: string;
  copt?: string;
  ar_copt?: string;
};

type Hymn = {
  name: string;
  src: string;
  duration?: string;
  lyrics_ar?: string;
  lyrics_copt?: string;
  lyrics_ar_copt?: string;
  verses?: Verse[];
  /** hazatSrc, hazatSrc2, ...: optional score images */
  [key: `hazatSrc${string}`]: string | undefined;
};

type HymnMap = Record<string, Hymn[]>;
// al7an-all.json is a list of { [occasion]: Hymn[] } objects
const merged: HymnMap = Object.assign({}, ...(al7anData as unknown as HymnMap[]));
const monasbatList = Object.keys(merged);
const allHymnsFlat = Object.values(merged).flat();

const WAVEFORM_BARS = 120;
const waveHeights = Array.from({ length: WAVEFORM_BARS }, (_, i) =>
  Math.max(15, Math.round(Math.sin(i * 0.5) * 30 + Math.sin(i * 1.7) * 20 + 50))
);

const remote = (base: string, src: string) => `${base}${encodeURIComponent(`${src.trim()}.mp3`)}`;
/** Where a recording can be had, in order. The second host is tried when the first does not answer. */
const sourcesOf = (hymn: Hymn): string[] => [
  remote("https://pub-08244638454a477bbf9f9548b1fdb3b5.r2.dev/al7an/", hymn.src),
  remote("https://archive.org/download/abona-faltaus-audio/", hymn.src),
];

export default function UnifiedAl7anClient() {
  const tx = useTranslations("HymnPlayer");
  const t = useTranslations('Al7an');
  const [searchQuery, setSearchQuery] = useState("");
  const [activeMonasba, setActiveMonasba] = useState<string>(monasbatList[0] || "");
  const [selectedHymn, setSelectedHymn] = useState<Hymn | null>(null);

  const getMonasbaLabel = (key: string) => {
    try {
      return t(`seasons.${key}`);
    } catch {
      return key;
    }
  };

  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  /** Play was asked for and no sound has come yet. */
  const [isLoading, setIsLoading] = useState(false);
  const [failure, setFailure] = useState<ErrorCode | null>(null);
  /** The address being played and the ones still to try. */
  const source = useRef<{ queue: string[]; wanted: boolean }>({ queue: [], wanted: false });
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);

  const [showAr, setShowAr] = useState(true);
  const [showCopt, setShowCopt] = useState(true);
  const [showArCopt, setShowArCopt] = useState(true);

  const [layoutMode, setLayoutMode] = useState<"rows" | "cols">("cols");

  const [fullScreenImage, setFullScreenImage] = useState<string | null>(null);

  const [imageScale, setImageScale] = useState(1);
  const imageDialogRef = useModalA11y(() => { setFullScreenImage(null); setImageScale(1); }, tx("hymnSheetFullScreen"));
  const touchStartDist = useRef<number | null>(null);

  const [currentImageIndex, setCurrentImageIndex] = useState(0);

  // The sound goes straight from the <audio> element to the speakers. It used to pass through Web Audio for the moving
  // bars, and browsers replace a cross-site recording without CORS headers (the first host) by silence there.
  const playNow = () => {
    const el = audioRef.current;
    if (!el) return;
    source.current.wanted = true;
    setFailure(null);
    setIsLoading(true);
    el.play().catch((err: unknown) => {
      if (err instanceof DOMException && err.name === "NotAllowedError") {
        source.current.wanted = false;
        setIsLoading(false);
        setFailure("audio.blocked");
      }
      // Anything else also fires `error` on the element (next source) or is our own pause / change of hymn.
    });
  };

  const openHymn = (hymn: Hymn) => {
    const el = audioRef.current;
    setSelectedHymn(hymn);
    setIsPlaying(false);
    setIsLoading(false);
    setFailure(null);
    setCurrentTime(0);
    setDuration(0);
    if (!el) return;
    const urls = sourcesOf(hymn);
    source.current = { queue: urls.slice(1), wanted: false };
    // Set inside the tap, so that the Play button works at once; an offline copy replaces it when there is one.
    el.src = urls[0];
    void findCachedAudioUrl(urls).then((cached) => {
      const now = source.current;
      if (!cached || el.src !== urls[0] || cached === urls[0] || !el.paused) return;
      now.queue = urls.filter((u) => u !== cached);
      el.src = cached;
      if (now.wanted) playNow();
    });
  };

  const onAudioError = () => {
    const el = audioRef.current;
    if (!el?.getAttribute("src")) return; // emptied on purpose
    const next = source.current.queue.shift();
    if (next) {
      el.src = next;
      if (source.current.wanted) playNow();
      return;
    }
    setIsLoading(false);
    setIsPlaying(false);
    setFailure(navigator.onLine ? "audio.file" : "network.offline");
  };

  const closeHymn = () => {
    audioRef.current?.pause();
    audioRef.current?.removeAttribute("src");
    setSelectedHymn(null);
  };

  const retryHymn = () => {
    if (!selectedHymn) return;
    openHymn(selectedHymn);
    playNow();
  };

  const displayedHymns = useMemo(() => {
    if (searchQuery.trim()) {
      return allHymnsFlat.filter(h =>
        h.name.toLowerCase().includes(searchQuery.toLowerCase())
      );
    }
    return merged[activeMonasba] || [];
  }, [searchQuery, activeMonasba]);

  const togglePlay = () => {
    if (!audioRef.current) return;
    if (isPlaying || isLoading) {
      source.current.wanted = false;
      setIsLoading(false);
      audioRef.current.pause();
    } else if (audioRef.current.error) retryHymn(); // the hosts failed before Play was pressed: ask them again
    else playNow();
  };

  const skipTime = (amount: number) => {
    if (audioRef.current) {
      audioRef.current.currentTime = Math.min(Math.max(audioRef.current.currentTime + amount, 0), duration);
    }
  };

  const handleWaveClick = (e: React.MouseEvent<HTMLDivElement>) => {
    if (audioRef.current && duration) {
      const rect = e.currentTarget.getBoundingClientRect();
      const pos = (e.clientX - rect.left) / rect.width;
      audioRef.current.currentTime = pos * duration;
    }
  };

  const handleShare = async () => {
    if (!selectedHymn) return;
    const monasbaLabel = getMonasbaLabel(activeMonasba);
    const shareData = {
      title: `${selectedHymn.name} — ${monasbaLabel}`,
      text: `🎵 ${selectedHymn.name}\n📅 ${t('hymnOccasion')}: ${monasbaLabel}\n\n${t('listenFromApp')}`,
      url: window.location.href,
    };
    if ((await shareOrCopy(shareData)) === "copied") toast.success(t('shareSuccess'));
  };

  // تجميع النص لنسخه بضغطة واحدة
  const formatTime = (time: number) => {
    if (!time || isNaN(time)) return "0:00";
    const min = Math.floor(time / 60);
    const sec = Math.floor(time % 60);
    return `${min}:${sec < 10 ? "0" : ""}${sec}`;
  };

  const getImages = (hymn: Hymn) =>
    (Object.keys(hymn).filter((k) => k.startsWith("hazatSrc")) as `hazatSrc${string}`[])
      .map((k) => hymn[k])
      .filter((src): src is string => Boolean(src));

  // التعامل مع التكبير والتصغير باللمس بأصبعين (Pinch Zoom)
  const handleTouchStart = (e: TouchEvent<HTMLDivElement>) => {
    if (e.touches.length === 2) {
      const dist = Math.hypot(
        e.touches[0].clientX - e.touches[1].clientX,
        e.touches[0].clientY - e.touches[1].clientY
      );
      touchStartDist.current = dist;
    }
  };

  const handleTouchMove = (e: TouchEvent<HTMLDivElement>) => {
    if (e.touches.length === 2 && touchStartDist.current !== null) {
      const currentDist = Math.hypot(
        e.touches[0].clientX - e.touches[1].clientX,
        e.touches[0].clientY - e.touches[1].clientY
      );
      const factor = currentDist / touchStartDist.current;
      setImageScale((prev) => Math.min(Math.max(prev * factor, 0.5), 4));
      touchStartDist.current = currentDist;
    }
  };

  const handleTouchEnd = () => {
    touchStartDist.current = null;
  };

  const hasLyrics = selectedHymn && (
    (selectedHymn.verses && selectedHymn.verses.length > 0) ||
    selectedHymn.lyrics_ar ||
    selectedHymn.lyrics_copt ||
    selectedHymn.lyrics_ar_copt
  );

  return (
    <div className="flex h-[calc(100dvh-env(safe-area-inset-top)-env(safe-area-inset-bottom))] flex-col">
      <CopticFontPreload />
      <PageHeader title={t("title")} width="xl" />
      {/* Always mounted: an element that was started by a tap may start again later without one (iOS). */}
      <audio
        ref={audioRef}
        playsInline
        preload="metadata"
        className="hidden"
        onLoadedMetadata={(e) => setDuration(Number.isFinite(e.currentTarget.duration) ? e.currentTarget.duration : 0)}
        onDurationChange={(e) => setDuration(Number.isFinite(e.currentTarget.duration) ? e.currentTarget.duration : 0)}
        onWaiting={() => source.current.wanted && setIsLoading(true)}
        onPlaying={() => {
          setIsLoading(false);
          setIsPlaying(true);
        }}
        onPause={() => setIsPlaying(false)}
        onEnded={() => {
          source.current.wanted = false;
          setIsPlaying(false);
        }}
        onTimeUpdate={(e) => setCurrentTime(e.currentTarget.currentTime)}
        onError={onAudioError}
      />
      <div className="mx-auto flex min-h-0 w-full max-w-7xl flex-1 lg:gap-4 lg:p-4">
      <div className={`${selectedHymn ? "hidden lg:flex" : "flex"} min-h-0 w-full flex-col lg:w-2/5 xl:w-1/3`}>
        <div className="grid shrink-0 gap-2 p-3 lg:px-0 lg:pt-0">
          <Input type="search" aria-label={t("searchPlaceholder")} placeholder={t("searchPlaceholder")} value={searchQuery} onChange={(e) => setSearchQuery(e.target.value)} />
          {!searchQuery && (
            <PillTabs
              size="sm"
              label={t("seasonsLabel")}
              value={activeMonasba}
              onChange={setActiveMonasba}
              options={monasbatList.map((m) => ({ value: m, label: getMonasbaLabel(m) }))}
            />
          )}
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto px-3 pb-8 lg:px-0 lg:pb-0">
          <div className="grid grid-cols-1 gap-2">
            {displayedHymns.map((h, idx) => (
              <motion.button
                type="button"
                key={idx}
                aria-pressed={selectedHymn === h}
                onClick={() => openHymn(h)}
                className="group flex min-h-14 w-full cursor-pointer items-center justify-between gap-2 rounded-xl border border-border bg-card px-3 py-2 text-start text-card-foreground transition-colors hover:bg-muted aria-pressed:border-primary aria-pressed:bg-primary/10"
              >
                <div>
                  <span lang="ar" dir="rtl" className="block font-bold">{h.name}</span>
                  <p className="text-xs text-muted-foreground">
                    {searchQuery ? t('searchResults') : getMonasbaLabel(activeMonasba)}
                  </p>
                </div>
                {h.duration && (
                  <span className="text-xs bg-primary/10 text-primary px-2 py-1 rounded">
                    {typeof h.duration === "number" ? formatTime(h.duration) : h.duration}
                  </span>
                )}
              </motion.button>
            ))}
            {displayedHymns.length === 0 && (
              <p className="text-center text-muted-foreground text-sm mt-4">{t('noHymnsFound')}</p>
            )}
          </div>
        </div>
      </div>

      <AnimatePresence>
        {selectedHymn && (
          <motion.div
            initial={{ opacity: 0, x: -50 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: -50 }}
            className="relative flex h-full min-w-0 flex-1 flex-col overflow-hidden bg-card text-card-foreground lg:rounded-2xl lg:border lg:border-border"
          >
            <div className="absolute end-3 top-3 z-20 flex gap-1">
              <button type="button" onClick={handleShare} aria-label={tx("shareHymn")} className="size-11 bg-muted hover:bg-secondary rounded-full flex items-center justify-center">
                <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M4 12v8a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-8" /><polyline points="16 6 12 2 8 6" /><line x1="12" y1="2" x2="12" y2="15" /></svg>
              </button>
              <button type="button" onClick={closeHymn} aria-label={tx("closeHymn")} className="lg:hidden size-11 bg-muted hover:bg-secondary rounded-full flex items-center justify-center">
                <span aria-hidden>✕</span>
              </button>
            </div>

            <div className="relative z-10 flex flex-col h-full w-full p-2 lg:p-4">

              <div className="flex items-center gap-2 mb-2 justify-between pe-24 lg:pe-12">
                <div className="flex items-center gap-2 overflow-hidden flex-1">
                  <span aria-hidden className="grid size-11 shrink-0 place-items-center rounded-xl bg-primary/10 text-primary-readable">
                    <Music className="size-5" />
                  </span>
                  <div className="flex-1 overflow-hidden">
                    <h2 lang="ar" dir="rtl" className="text-2xl font-bold truncate">{selectedHymn.name}</h2>
                    <p className="text-sm text-foreground">{getMonasbaLabel(activeMonasba)}</p>
                  </div>
                </div>
                {selectedHymn.src && (
                  <div className="shrink-0 pl-4">
                    <OfflineAudioButton src={selectedHymn.src} title={selectedHymn.name} />
                  </div>
                )}
              </div>

              {failure && (
                <ActionableErrorCard
                  compact
                  className="mb-2 shrink-0"
                  key={failure}
                  code={failure}
                  hint={failure === "network.offline" ? tx("youAreOfflineAndThisHymn") : undefined}
                  onRetry={retryHymn}
                  component="al7an"
                  doing={`play ${selectedHymn.name}`}
                />
              )}
              <div className="w-full mb-2 rounded-2xl border border-border bg-muted p-3 relative shrink-0">

                <div className="flex justify-between text-xs font-mono text-foreground mb-1" dir="ltr">
                  <span>{formatTime(currentTime)}</span>
                  <span>{formatTime(duration)}</span>
                </div>

                <div
                  className="flex items-center gap-[2px] h-8 w-full cursor-pointer group rounded focus-visible:outline-2 focus-visible:outline-ring"
                  onClick={handleWaveClick}
                  onKeyDown={(e) => {
                    if (e.key === "ArrowRight" || e.key === "ArrowUp") { e.preventDefault(); skipTime(5); }
                    else if (e.key === "ArrowLeft" || e.key === "ArrowDown") { e.preventDefault(); skipTime(-5); }
                    else if (e.key === "Home" && audioRef.current) { e.preventDefault(); audioRef.current.currentTime = 0; }
                    else if (e.key === "End" && audioRef.current && duration) { e.preventDefault(); audioRef.current.currentTime = duration; }
                  }}
                  role="slider"
                  tabIndex={0}
                  aria-label={tx("playbackPosition")}
                  aria-valuemin={0}
                  aria-valuemax={Math.round(duration) || 0}
                  aria-valuenow={Math.round(currentTime)}
                  aria-valuetext={tx("timeOf", { now: formatTime(currentTime), total: formatTime(duration) })}
                  dir="ltr"
                >
                  {waveHeights.map((h, i) => {
                    const isActive = (i / WAVEFORM_BARS) <= (currentTime / (duration || 1));
                    return (
                      <div
                        key={i}
                        className={`flex-1 rounded-full transition-all duration-75 ${isActive ? 'bg-primary' : 'bg-muted-foreground/30'
                          }`}
                        style={{ height: `${h}%` }}
                      />
                    );
                  })}
                </div>

                <div className="flex items-center justify-center gap-2 mt-2" dir="ltr">
                  <button type="button" onClick={() => skipTime(-5)} aria-label={tx("back5Seconds")} className="grid size-11 place-items-center rounded-full text-foreground hover:text-foreground transition-colors">
                    <svg aria-hidden xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M21 3v18L11 12l10-9z" /><path d="M11 3v18L1 12l10-9z" /></svg>
                  </button>
                  <button
                    type="button"
                    onClick={togglePlay}
                    aria-label={isPlaying || isLoading ? tx("pause") : tx("play")}
                    aria-busy={isLoading}
                    data-testid="hymn-play"
                    className="w-12 h-12 rounded-full bg-primary flex items-center justify-center shadow-sm hover:scale-105 active:scale-95 transition-all text-primary-foreground disabled:opacity-50"
                  >
                    {isLoading ? (
                      <Loader2 aria-hidden className="size-6 animate-spin" />
                    ) : isPlaying ? (
                      <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="currentColor"><rect x="6" y="4" width="4" height="16" /><rect x="14" y="4" width="4" height="16" /></svg>
                    ) : (
                      <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="currentColor"><polygon points="5 3 19 12 5 21 5 3" /></svg>
                    )}
                  </button>
                  <button type="button" onClick={() => skipTime(5)} aria-label={tx("forward5Seconds")} className="grid size-11 place-items-center rounded-full text-foreground hover:text-foreground transition-colors">
                    <svg aria-hidden xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M3 3v18L13 12 3 3z" /><path d="M13 3v18l10-9-10-9z" /></svg>
                  </button>
                </div>
              </div>

              <div className="flex flex-wrap justify-center gap-2 mb-2 bg-muted py-1 px-2 rounded-lg shrink-0">
                <label className="flex items-center gap-1 cursor-pointer text-sm">
                  <input
                    type="checkbox"
                    checked={showAr}
                    onChange={e => {
                      const activeCount = [showAr, showCopt, showArCopt].filter(Boolean).length;
                      if (!e.target.checked && activeCount <= 1) return;
                      setShowAr(e.target.checked);
                    }}
                    className="accent-primary w-8 h-8"
                  />
                  {t('arabic')}
                </label>
                <label className="flex items-center gap-1 cursor-pointer text-sm font-coptic">
                  <input
                    type="checkbox"
                    checked={showCopt}
                    onChange={e => {
                      const activeCount = [showAr, showCopt, showArCopt].filter(Boolean).length;
                      if (!e.target.checked && activeCount <= 1) return;
                      setShowCopt(e.target.checked);
                    }}
                    className="accent-primary w-8 h-8"
                  />
                  {t('coptic')}
                </label>
                <label className="flex items-center gap-1 cursor-pointer text-sm">
                  <input
                    type="checkbox"
                    checked={showArCopt}
                    onChange={e => {
                      const activeCount = [showAr, showCopt, showArCopt].filter(Boolean).length;
                      if (!e.target.checked && activeCount <= 1) return;
                      setShowArCopt(e.target.checked);
                    }}
                    className="accent-primary w-8 h-8"
                  />
                  {t('copticArabic')}
                </label>
              </div>

              <div className="flex-1 overflow-y-auto scrollbar-hide px-2">
                {hasLyrics ? (
                  <div className="flex flex-col gap-1 pb-1 pt-1 text-center bg-muted rounded-xl p-1">
                    <div className="flex justify-center gap-1 my-1">
                      <button
                        onClick={() => setLayoutMode("rows")}
                        aria-pressed={layoutMode === "rows"}
                        className={`min-h-9 px-3 py-1 rounded-lg text-sm font-semibold transition ${layoutMode === "rows"
                          ? "bg-primary text-primary-foreground shadow-sm"
                          : "bg-muted hover:bg-muted text-foreground"
                          }`}
                      >
                        {t('rows')}
                      </button>
                      <button
                        onClick={() => setLayoutMode("cols")}
                        aria-pressed={layoutMode === "cols"}
                        className={`min-h-9 px-3 py-1 rounded-lg text-sm font-semibold transition ${layoutMode === "cols"
                          ? "bg-primary text-primary-foreground shadow-sm"
                          : "bg-muted hover:bg-muted text-foreground"
                          }`}
                      >
                        {t('cols')}
                      </button>
                    </div>

                    {(() => {
                      const activeLangsCount = [showAr, showCopt, showArCopt].filter(Boolean).length;
                      const colsClass = activeLangsCount === 3 ? "grid-cols-3" : activeLangsCount === 2 ? "grid-cols-2" : "grid-cols-1";

                      return selectedHymn.verses && selectedHymn.verses.length > 0 ? (
                        selectedHymn.verses.map((verse, index) => {
                          const bgClass = index % 2 === 0 ? "bg-muted" : "bg-muted";
                          return (
                            <div
                              key={index}
                              className={`p-0.25 rounded-lg transition-all ${bgClass} ${layoutMode === "cols"
                                ? `grid ${colsClass} divide-x divide-x-reverse divide-border items-stretch w-full gap-1`
                                : "flex flex-col gap-1 text-center"
                                }`}
                            >
                              {showAr && verse.ar && (
                                <div lang="ar" dir="rtl" className="flex items-center justify-center text-base font-bold text-foreground whitespace-pre-wrap leading-relaxed px-1">
                                  {verse.ar}
                                </div>
                              )}

                              {showArCopt && verse.ar_copt && (
                                <div lang="ar" dir="rtl" className="flex items-center justify-center text-base font-serif text-foreground whitespace-pre-wrap px-1">
                                  {verse.ar_copt}
                                </div>
                              )}

                              {showCopt && verse.copt && (
                                <div lang="cop" dir="ltr" className="flex items-center justify-center text-lg font-coptic text-foreground whitespace-pre-wrap px-1">
                                  {verse.copt}
                                </div>
                              )}
                            </div>
                          );
                        })
                      ) : (
                        <div className={`p-0.25 rounded-lg bg-muted ${layoutMode === "cols" ? `grid ${colsClass} divide-x divide-x-reverse divide-border items-stretch w-full gap-1` : "flex flex-col gap-1"}`}>
                          {showAr && selectedHymn.lyrics_ar && (
                            <div lang="ar" dir="rtl" className="flex items-center justify-center text-lg font-bold text-foreground whitespace-pre-wrap leading-relaxed px-1">
                              {selectedHymn.lyrics_ar}
                            </div>
                          )}
                          {showArCopt && selectedHymn.lyrics_ar_copt && (
                            <div lang="ar" dir="rtl" className="flex items-center justify-center text-lg font-serif text-foreground whitespace-pre-wrap px-1">
                              {selectedHymn.lyrics_ar_copt}
                            </div>
                          )}
                          {showCopt && selectedHymn.lyrics_copt && (
                            <div lang="cop" dir="ltr" className="flex items-center justify-center text-xl font-coptic text-foreground whitespace-pre-wrap px-1">
                              {selectedHymn.lyrics_copt}
                            </div>
                          )}
                        </div>
                      );
                    })()}
                  </div>
                ) : (
                  <div className="h-full flex flex-col items-center justify-center opacity-50 space-y-1">
                    <span className="text-4xl">📝</span>
                    <p>{t('noLyrics')}</p>
                  </div>
                )}
              </div>

              {/* قسم الهزات والمخطوطات */}
              {getImages(selectedHymn).length > 0 && (
                <div className="mt-2 shrink-0 flex justify-center">
                  <button
                    onClick={() => {
                      const imgs = getImages(selectedHymn);
                      setFullScreenImage(imgs[0]);
                      setCurrentImageIndex(0);
                      setImageScale(1);
                    }}
                    className="flex items-center gap-1 px-2 py-1 bg-primary/10 hover:bg-primary/15 text-primary-readable border border-primary/30 rounded-xl text-xs font-semibold transition shadow-sm"
                  >
                    {t('viewHazat', { count: getImages(selectedHymn).length })}
                  </button>
                </div>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
      </div>

      {/* نافذة المعرض والـ Slideshow للمخطوطات */}
      <AnimatePresence>
        {fullScreenImage && selectedHymn && (
          <motion.div ref={imageDialogRef}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-100 bg-black/95 backdrop-blur-md flex flex-col items-center justify-center touch-none"
            onTouchStart={handleTouchStart}
            onTouchMove={handleTouchMove}
            onTouchEnd={handleTouchEnd}
            onWheel={(e) => {
              if (e.deltaY < 0) setImageScale(prev => Math.min(prev + 0.15, 4));
              else setImageScale(prev => Math.max(prev - 0.15, 0.5));
            }}
          >
            {/* شريط أدوات النافذة */}
            <div className="absolute top-0 left-0 w-full p-4 flex justify-between items-center z-110 bg-linear-to-b from-black/80 to-transparent">
              <div className="flex items-center gap-8">
                <span className="text-white/80 text-xs bg-black/60 px-4 py-2 rounded-full border border-white/10">
                  {tx("sheetOf", { n: currentImageIndex + 1, total: getImages(selectedHymn).length })}
                </span>
                <div className="flex items-center gap-4 bg-black/60 px-8 py-4 rounded-full border border-white/10 text-white text-xs">
                  <button
                    onClick={(e) => { e.stopPropagation(); setImageScale(prev => Math.min(prev + 0.25, 4)); }}
                    className="px-8 py-2 hover:bg-white/20 rounded font-bold"
                    title={tx("zoomIn")}
                  >
                    +
                  </button>
                  <span className="font-mono text-[11px] px-4">{Math.round(imageScale * 100)}%</span>
                  <button
                    onClick={(e) => { e.stopPropagation(); setImageScale(prev => Math.max(prev - 0.25, 0.5)); }}
                    className="px-8 py-2 hover:bg-white/20 rounded font-bold"
                    title={tx("zoomOut")}
                  >
                    -
                  </button>
                  <button
                    onClick={(e) => { e.stopPropagation(); setImageScale(1); }}
                    className="px-8 py-2 hover:bg-white/20 rounded text-[10px]"
                    title={tx("reset")}
                  >
                    {tx("retry")}
                  </button>
                </div>
              </div>

              <button
                onClick={() => { setFullScreenImage(null); setImageScale(1); }}
                className="w-32 h-32 bg-white/10 hover:bg-white/30 rounded-full flex items-center justify-center text-white text-sm backdrop-blur-md transition"
                title={tx("closeEsc")}
              >
                ✕
              </button>
            </div>

            {/* أزرار التنقل (Slideshow) */}
            {getImages(selectedHymn).length > 1 && (
              <>
                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    const imgs = getImages(selectedHymn);
                    const nextIdx = (currentImageIndex - 1 + imgs.length) % imgs.length;
                    setCurrentImageIndex(nextIdx);
                    setFullScreenImage(imgs[nextIdx]);
                    setImageScale(1);
                  }}
                  className="absolute right-12 top-1/2 -translate-y-1/2 z-110 w-40 h-40 flex items-center justify-center bg-white/10 hover:bg-white/30 text-white rounded-full backdrop-blur-md transition text-lg"
                  title={tx("previousRightArrow")}
                >
                  ❯
                </button>
                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    const imgs = getImages(selectedHymn);
                    const nextIdx = (currentImageIndex + 1) % imgs.length;
                    setCurrentImageIndex(nextIdx);
                    setFullScreenImage(imgs[nextIdx]);
                    setImageScale(1);
                  }}
                  className="absolute left-12 top-1/2 -translate-y-1/2 z-110 w-40 h-40 flex items-center justify-center bg-white/10 hover:bg-white/30 text-white rounded-full backdrop-blur-md transition text-lg"
                  title={tx("nextLeftArrow")}
                >
                  ❮
                </button>
              </>
            )}

            {/* عرض الصورة والزوم */}
            <div
              className="w-full h-full overflow-auto flex items-center justify-center cursor-zoom-out p-8"
              onClick={() => { setFullScreenImage(null); setImageScale(1); }}
            >
              <motion.div
                animate={{ scale: imageScale }}
                transition={{ type: "spring", stiffness: 300, damping: 30 }}
                className="relative w-full h-full max-w-4xl max-h-[85vh]"
                onClick={(e) => e.stopPropagation()}
              >
                <Image
                  src={fullScreenImage}
                  alt="Manuscript"
                  fill
                  className="object-contain select-none pointer-events-none"
                  priority
                />
              </motion.div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
