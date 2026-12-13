"use client";
import { useState, useMemo, useRef, useEffect, TouchEvent } from "react";
import { motion, AnimatePresence } from "framer-motion";
import Image from "next/image";
import BackButton from "@/components/navigation/BackButton";
import al7anData from "@/public/al7an-all.json";
import OfflineAudioButton from "@/components/al7an/OfflineAudioButton";
import { useTranslations } from "next-intl";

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
  Math.max(15, Math.sin(i * 0.5) * 40 + Math.random() * 50 + 10)
);

export default function UnifiedAl7anClient() {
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
  const [isLoading, setIsLoading] = useState(false);
  const [hasError, setHasError] = useState(false);
  const [useFallback, setUseFallback] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);

  const [showAr, setShowAr] = useState(true);
  const [showCopt, setShowCopt] = useState(true);
  const [showArCopt, setShowArCopt] = useState(true);

  const [layoutMode, setLayoutMode] = useState<"rows" | "cols">("cols");

  const [fullScreenImage, setFullScreenImage] = useState<string | null>(null);
  const [imageScale, setImageScale] = useState(1);
  const touchStartDist = useRef<number | null>(null);

  const [currentImageIndex, setCurrentImageIndex] = useState(0);
  const [audioErrorDetails, setAudioErrorDetails] = useState<string>("");
  const [audioSrc, setAudioSrc] = useState<string>("");
  const [audioData, setAudioData] = useState<number[]>([]);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);

  // حساب الروابط
  const getArchiveSrc = (src: string) =>
    `https://archive.org/download/abona-faltaus-audio/${encodeURIComponent(src.trim() + ".mp3")}`;
  const getR2Src = (src: string) =>
    `https://pub-08244638454a477bbf9f9548b1fdb3b5.r2.dev/al7an/${encodeURIComponent(src.trim() + ".mp3")}`;

  // تحديد رابط الصوت (كاش أوفلاين أو السيرفر)
  useEffect(() => {
    let isMounted = true;
    let objectUrlToRevoke: string | null = null;

    const resolveAudioSrc = async () => {
      if (!selectedHymn?.src) {
        if (isMounted) setAudioSrc("");
        return;
      }

      const r2 = getR2Src(selectedHymn.src);
      const archive = getArchiveSrc(selectedHymn.src);

      // أولاً: فحص الكاش المحلي للأوفلاين
      if (typeof window !== "undefined" && "caches" in window) {
        try {
          const cache = await caches.open("archive-audio-cache");
          const cachedResponse = (await cache.match(r2)) || (await cache.match(archive));
          if (cachedResponse && isMounted) {
            const blob = await cachedResponse.blob();
            const blobUrl = URL.createObjectURL(blob);
            objectUrlToRevoke = blobUrl;
            setAudioSrc(blobUrl);
            return;
          }
        } catch (e) {
          console.warn("Cache match warning:", e);
        }
      }

      // إذا لم يكن مخزناً أو كان أونلاين
      if (isMounted) {
        setAudioSrc(useFallback ? archive : r2);
      }
    };

    resolveAudioSrc();

    return () => {
      isMounted = false;
      if (objectUrlToRevoke) {
        URL.revokeObjectURL(objectUrlToRevoke);
      }
    };
  }, [selectedHymn?.src, useFallback]);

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
    if (isPlaying) audioRef.current.pause();
    else audioRef.current.play();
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
    try {
      if (navigator.share) await navigator.share(shareData);
      else {
        await navigator.clipboard.writeText(`${shareData.text}\n${window.location.href}`);
        alert(t('shareSuccess'));
      }
    } catch (err) {
      console.error(err);
    }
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

  const setupAudioAnalyser = () => {
    if (!audioRef.current || audioCtxRef.current) return;
    try {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      const ctx = new AudioCtx();
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 64;
      const source = ctx.createMediaElementSource(audioRef.current);
      source.connect(analyser);
      analyser.connect(ctx.destination);

      audioCtxRef.current = ctx;
      analyserRef.current = analyser;

      const updateWaveform = () => {
        if (analyserRef.current) {
          const dataArray = new Uint8Array(analyserRef.current.frequencyBinCount);
          analyserRef.current.getByteFrequencyData(dataArray);
          const normalized = Array.from(dataArray).map(val => Math.max(15, (val / 255) * 100));
          setAudioData(normalized);
        }
        requestAnimationFrame(updateWaveform);
      };
      updateWaveform();
    } catch (e) {
      console.error(e);
    }
  };

  return (
    <div className="flex flex-col lg:flex-row w-full h-[calc(100dvh-10px)] max-h-[100dvh] overflow-hidden bg-surface" dir="rtl">
      <div className={`w-full ${selectedHymn ? 'hidden lg:flex' : 'flex'} lg:w-[35%] h-full flex-col bg-surface border-l border-outline-variant/30 z-10 overflow-hidden`}>
        <div className="p-2 shrink-0 flex flex-col gap-2">
          <div className="flex-none border-b border-[#dcc0c1]/20 bg-[#f6f3f2]/10 backdrop-blur-md flex items-center justify-between z-10 shadow-2xl rounded-b-4xl">

            <BackButton
              className="p-2 m-2 bg-zinc-200 dark:bg-zinc-800 rounded-full hover:bg-zinc-300 dark:hover:bg-zinc-700 transition self-baseline inline-flex"
              iconSize={18}
              title="الرجوع للصفحة السابقة"
            />
            <input
              type="text"
              placeholder={t('searchPlaceholder')}
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full p-2 rounded-lg border border-outline/30 bg-surface-container-highest text-on-surface focus:outline-primary"
            />
          </div>
          {!searchQuery && (
            <div className="flex gap-2 overflow-x-auto py-1 scrollbar-hide">
              {monasbatList.map((m) => (
                <button
                  key={m}
                  onClick={() => setActiveMonasba(m)}
                  aria-pressed={activeMonasba === m}
                  className={`min-h-9 px-3.5 py-1.5 rounded-full text-xs sm:text-sm font-semibold whitespace-nowrap transition-all ${activeMonasba === m ? "bg-primary text-primary-foreground shadow-md" : "bg-surface-container-high hover:bg-surface-variant"
                    }`}
                >
                  {getMonasbaLabel(m)}
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="flex-1 overflow-y-auto px-2 pb-8 lg:pb-2 custom-scrollbar">
          <div className="grid grid-cols-1 gap-1">
            {displayedHymns.map((h, idx) => (
              <motion.button
                type="button"
                key={idx}
                whileHover={{ scale: 1.01 }}
                aria-pressed={selectedHymn === h}
                onClick={() => {
                  setSelectedHymn(h);
                  setIsPlaying(false);
                  setIsLoading(true);
                  setHasError(false);
                  setCurrentTime(0);
                  setDuration(0);
                  setUseFallback(false);
                }}
                className="group w-full text-start cursor-pointer rounded-lg border bg-surface-container-lowest p-2 flex justify-between items-center hover:shadow-sm transition-all aria-pressed:border-primary"
              >
                <div>
                  <h3 className="font-bold text-sm">{h.name}</h3>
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
            className="w-full lg:w-[65%] h-full relative overflow-hidden bg-[#121212] text-white flex flex-col"
          >
            <div className="absolute top-4 left-4 z-50 flex gap-1">
              <button type="button" onClick={handleShare} aria-label="مشاركة اللحن" className="w-12 h-12 bg-white/10 hover:bg-white/20 rounded-full flex items-center justify-center backdrop-blur-md">
                <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M4 12v8a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-8" /><polyline points="16 6 12 2 8 6" /><line x1="12" y1="2" x2="12" y2="15" /></svg>
              </button>
              <button type="button" onClick={() => setSelectedHymn(null)} aria-label="إغلاق اللحن" className="lg:hidden w-12 h-12 bg-white/10 hover:bg-white/20 rounded-full flex items-center justify-center backdrop-blur-md">
                <span aria-hidden>✕</span>
              </button>
            </div>

            <div className="relative z-10 flex flex-col h-full w-full p-2 lg:p-4">

              <div className="flex items-center gap-2 mb-2 mt-4 lg:mt-0 justify-between">
                <div className="flex items-center gap-2 overflow-hidden flex-1">
                  <div className="w-12 h-12 rounded-xl bg-linear-to-br from-orange-500 to-red-600 flex items-center justify-center text-2xl shadow-lg shrink-0">
                    🎵
                  </div>
                  <div className="flex-1 overflow-hidden">
                    <h2 className="text-2xl font-bold truncate">{selectedHymn.name}</h2>
                    <p className="text-sm text-white/50">{getMonasbaLabel(activeMonasba)}</p>
                  </div>
                </div>
                {selectedHymn.src && (
                  <div className="shrink-0 pl-4">
                    <OfflineAudioButton src={selectedHymn.src} title={selectedHymn.name} />
                  </div>
                )}
              </div>

              <div className="w-full mb-2 bg-[#1e1e1e] p-2 rounded-xl shadow-inner relative shrink-0">

                {isLoading && (
                  <div className="absolute inset-0 bg-[#1e1e1e]/80 backdrop-blur-sm z-20 flex flex-col items-center justify-center rounded-xl">
                    <div aria-hidden className="size-10 border-4 border-orange-500 border-t-transparent rounded-full animate-spin mb-1"></div>
                    <span role="status" className="text-sm text-orange-500">{t('loadingHymn')}</span>
                  </div>
                )}
                {hasError && (
                  <div className="absolute inset-0 bg-[#1e1e1e]/95 backdrop-blur-sm z-20 flex flex-col items-center justify-center p-2 rounded-xl text-center">
                    <span role="alert" className="text-red-400 text-lg mb-1 font-bold">⚠️ {t('audioError')}</span>
                    <p className="text-sm text-red-200 mb-2 max-w-xs bg-black/40 p-2 rounded border border-red-500/20">
                      {audioErrorDetails || t('unknownError')}
                    </p>
                    <button
                      onClick={() => {
                        setHasError(false);
                        setIsLoading(true);
                        if (audioRef.current) {
                          audioRef.current.load();
                          audioRef.current.play().catch(() => { });
                        }
                      }}
                      className="min-h-10 px-4 py-1 bg-orange-600 hover:bg-orange-700 text-white rounded-full text-sm font-semibold transition"
                    >
                      {t('retry')}
                    </button>
                  </div>
                )}

                <div className="flex justify-between text-xs font-mono text-white/50 mb-1" dir="ltr">
                  <span>{formatTime(currentTime)}</span>
                  <span>{formatTime(duration)}</span>
                </div>

                <div
                  className="flex items-center gap-[2px] h-8 w-full cursor-pointer group rounded focus-visible:outline-2 focus-visible:outline-orange-400"
                  onClick={handleWaveClick}
                  onKeyDown={(e) => {
                    if (e.key === "ArrowRight" || e.key === "ArrowUp") { e.preventDefault(); skipTime(5); }
                    else if (e.key === "ArrowLeft" || e.key === "ArrowDown") { e.preventDefault(); skipTime(-5); }
                    else if (e.key === "Home" && audioRef.current) { e.preventDefault(); audioRef.current.currentTime = 0; }
                    else if (e.key === "End" && audioRef.current && duration) { e.preventDefault(); audioRef.current.currentTime = duration; }
                  }}
                  role="slider"
                  tabIndex={0}
                  aria-label="موضع التشغيل"
                  aria-valuemin={0}
                  aria-valuemax={Math.round(duration) || 0}
                  aria-valuenow={Math.round(currentTime)}
                  aria-valuetext={`${formatTime(currentTime)} من ${formatTime(duration)}`}
                  dir="ltr"
                >
                  {(audioData.length > 0 ? audioData : waveHeights).map((h, i) => {
                    const totalBars = audioData.length > 0 ? audioData.length : WAVEFORM_BARS;
                    const isActive = (i / totalBars) <= (currentTime / (duration || 1));
                    return (
                      <div
                        key={i}
                        className={`flex-1 rounded-full transition-all duration-75 ${isActive ? 'bg-linear-to-t from-orange-600 to-orange-400' : 'bg-white/20 group-hover:bg-white/30'
                          }`}
                        style={{ height: `${h}%` }}
                      />
                    );
                  })}
                </div>

                <div className="flex items-center justify-center gap-2 mt-2" dir="ltr">
                  <button type="button" onClick={() => skipTime(-5)} aria-label="رجوع 5 ثوانٍ" className="grid size-11 place-items-center rounded-full text-white/70 hover:text-white transition-colors">
                    <svg aria-hidden xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M21 3v18L11 12l10-9z" /><path d="M11 3v18L1 12l10-9z" /></svg>
                  </button>
                  <button
                    type="button"
                    onClick={togglePlay}
                    aria-label={isPlaying ? "إيقاف مؤقت" : "تشغيل"}
                    disabled={isLoading || hasError}
                    className="w-12 h-12 rounded-full bg-orange-500 flex items-center justify-center shadow-[0_0_15px_rgba(249,115,22,0.4)] hover:scale-105 active:scale-95 transition-all text-white disabled:opacity-50"
                  >
                    {isPlaying ? (
                      <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="currentColor"><rect x="6" y="4" width="4" height="16" /><rect x="14" y="4" width="4" height="16" /></svg>
                    ) : (
                      <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="currentColor"><polygon points="5 3 19 12 5 21 5 3" /></svg>
                    )}
                  </button>
                  <button type="button" onClick={() => skipTime(5)} aria-label="تقديم 5 ثوانٍ" className="grid size-11 place-items-center rounded-full text-white/70 hover:text-white transition-colors">
                    <svg aria-hidden xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M3 3v18L13 12 3 3z" /><path d="M13 3v18l10-9-10-9z" /></svg>
                  </button>
                </div>

                <audio
                  ref={audioRef}
                  src={audioSrc || undefined}
                  playsInline
                  preload="metadata"
                  onPlay={() => {
                    if (audioCtxRef.current?.state === 'suspended') {
                      audioCtxRef.current.resume().catch(() => { });
                    }
                    try {
                      setupAudioAnalyser();
                    } catch (e) {
                      console.warn("Audio analyser ignored on mobile:", e);
                    }
                  }}
                  onLoadStart={() => { setIsLoading(true); setHasError(false); setAudioErrorDetails(""); }}
                  onLoadedMetadata={(e) => {
                    setDuration(e.currentTarget.duration);
                    setIsLoading(false);
                  }}
                  onCanPlay={() => setIsLoading(false)}
                  onWaiting={() => setIsLoading(true)}
                  onPlaying={() => { setIsLoading(false); setIsPlaying(true); }}
                  onPause={() => setIsPlaying(false)}
                  onError={(e) => {
                    if (!useFallback && !audioSrc.startsWith("blob:")) {
                      setUseFallback(true);
                      setIsLoading(true);
                      setHasError(false);
                      return;
                    }
                    setIsLoading(false);
                    setHasError(true);
                    setIsPlaying(false);
                    const err = e.currentTarget.error;
                    if (err?.code === 1) setAudioErrorDetails("تم إلغاء تحميل الصوت بواسطة المستخدم (Aborted).");
                    else if (err?.code === 2) setAudioErrorDetails("خطأ في شبكة الاتصال أثناء تحميل الصوت (Network Error).");
                    else if (err?.code === 3) setAudioErrorDetails("خطأ في فك تشفير الملف الصوتي (Decode Error).");
                    else if (typeof navigator !== "undefined" && !navigator.onLine) setAudioErrorDetails("أنت غير متصل بالإنترنت، وهذا اللحن غير محفوظ على الجهاز. احفظه بزر «حفظ» وأنت متصل ليعمل دون اتصال.");
                    else if (err?.code === 4) setAudioErrorDetails("تعذر الوصول إلى ملف هذا اللحن على الخادم.");
                    else setAudioErrorDetails("تعذر الوصول لملف الصوت.");
                  }}
                  onTimeUpdate={() => {
                    if (audioRef.current) setCurrentTime(audioRef.current.currentTime);
                  }}
                  onEnded={() => setIsPlaying(false)}
                  className="hidden"
                />
              </div>

              <div className="flex flex-wrap justify-center gap-2 mb-2 bg-white/5 py-1 px-2 rounded-lg shrink-0">
                <label className="flex items-center gap-1 cursor-pointer text-sm">
                  <input
                    type="checkbox"
                    checked={showAr}
                    onChange={e => {
                      const activeCount = [showAr, showCopt, showArCopt].filter(Boolean).length;
                      if (!e.target.checked && activeCount <= 1) return;
                      setShowAr(e.target.checked);
                    }}
                    className="accent-orange-500 w-8 h-8"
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
                    className="accent-orange-500 w-8 h-8"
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
                    className="accent-orange-500 w-8 h-8"
                  />
                  {t('copticArabic')}
                </label>
              </div>

              <div className="flex-1 overflow-y-auto scrollbar-hide px-2">
                {hasLyrics ? (
                  <div className="flex flex-col gap-1 pb-1 pt-1 text-center bg-white/5 rounded-xl p-1">
                    <div className="flex justify-center gap-1 my-1">
                      <button
                        onClick={() => setLayoutMode("rows")}
                        aria-pressed={layoutMode === "rows"}
                        className={`min-h-9 px-3 py-1 rounded-lg text-sm font-semibold transition ${layoutMode === "rows"
                          ? "bg-orange-500 text-white shadow-md"
                          : "bg-white/10 hover:bg-white/20 text-white/70"
                          }`}
                      >
                        {t('rows')}
                      </button>
                      <button
                        onClick={() => setLayoutMode("cols")}
                        aria-pressed={layoutMode === "cols"}
                        className={`min-h-9 px-3 py-1 rounded-lg text-sm font-semibold transition ${layoutMode === "cols"
                          ? "bg-orange-500 text-white shadow-md"
                          : "bg-white/10 hover:bg-white/20 text-white/70"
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
                          const bgClass = index % 2 === 0 ? "bg-white/10" : "bg-white/5";
                          return (
                            <div
                              key={index}
                              className={`p-0.25 rounded-lg transition-all ${bgClass} ${layoutMode === "cols"
                                ? `grid ${colsClass} divide-x divide-x-reverse divide-white/20 items-stretch w-full gap-1`
                                : "flex flex-col gap-1 text-center"
                                }`}
                            >
                              {showAr && verse.ar && (
                                <div className="flex items-center justify-center text-base font-bold text-white whitespace-pre-wrap leading-relaxed px-1">
                                  {verse.ar}
                                </div>
                              )}

                              {showArCopt && verse.ar_copt && (
                                <div className="flex items-center justify-center text-base font-serif text-white/80 whitespace-pre-wrap px-1">
                                  {verse.ar_copt}
                                </div>
                              )}

                              {showCopt && verse.copt && (
                                <div lang="cop" dir="ltr" className="flex items-center justify-center text-lg font-coptic text-white/90 whitespace-pre-wrap px-1">
                                  {verse.copt}
                                </div>
                              )}
                            </div>
                          );
                        })
                      ) : (
                        <div className={`p-0.25 rounded-lg bg-white/5 ${layoutMode === "cols" ? `grid ${colsClass} divide-x divide-x-reverse divide-white/20 items-stretch w-full gap-1` : "flex flex-col gap-1"}`}>
                          {showAr && selectedHymn.lyrics_ar && (
                            <div className="flex items-center justify-center text-lg font-bold text-white whitespace-pre-wrap leading-relaxed px-1">
                              {selectedHymn.lyrics_ar}
                            </div>
                          )}
                          {showArCopt && selectedHymn.lyrics_ar_copt && (
                            <div className="flex items-center justify-center text-lg font-serif text-white/80 whitespace-pre-wrap px-1">
                              {selectedHymn.lyrics_ar_copt}
                            </div>
                          )}
                          {showCopt && selectedHymn.lyrics_copt && (
                            <div lang="cop" dir="ltr" className="flex items-center justify-center text-xl font-coptic text-white/90 whitespace-pre-wrap px-1">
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
                    className="flex items-center gap-1 px-2 py-1 bg-orange-500/20 hover:bg-orange-500/30 text-orange-300 border border-orange-500/30 rounded-xl text-xs font-semibold transition shadow-md"
                  >
                    {t('viewHazat', { count: getImages(selectedHymn).length })}
                  </button>
                </div>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* نافذة المعرض والـ Slideshow للمخطوطات */}
      <AnimatePresence>
        {fullScreenImage && selectedHymn && (
          <motion.div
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
            <div className="absolute top-0 left-0 w-full p-12 flex justify-between items-center z-110 bg-linear-to-b from-black/80 to-transparent">
              <div className="flex items-center gap-8">
                <span className="text-white/80 text-xs bg-black/60 px-12 py-4 rounded-full border border-white/10">
                  مخطوطة {currentImageIndex + 1} من {getImages(selectedHymn).length}
                </span>
                <div className="flex items-center gap-4 bg-black/60 px-8 py-4 rounded-full border border-white/10 text-white text-xs">
                  <button
                    onClick={(e) => { e.stopPropagation(); setImageScale(prev => Math.min(prev + 0.25, 4)); }}
                    className="px-8 py-2 hover:bg-white/20 rounded font-bold"
                    title="تكبير (+)"
                  >
                    +
                  </button>
                  <span className="font-mono text-[11px] px-4">{Math.round(imageScale * 100)}%</span>
                  <button
                    onClick={(e) => { e.stopPropagation(); setImageScale(prev => Math.max(prev - 0.25, 0.5)); }}
                    className="px-8 py-2 hover:bg-white/20 rounded font-bold"
                    title="تصغير (-)"
                  >
                    -
                  </button>
                  <button
                    onClick={(e) => { e.stopPropagation(); setImageScale(1); }}
                    className="px-8 py-2 hover:bg-white/20 rounded text-[10px]"
                    title="إعادة ضبط"
                  >
                    إعادة
                  </button>
                </div>
              </div>

              <button
                onClick={() => { setFullScreenImage(null); setImageScale(1); }}
                className="w-32 h-32 bg-white/10 hover:bg-white/30 rounded-full flex items-center justify-center text-white text-sm backdrop-blur-md transition"
                title="إغلاق (Esc)"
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
                  title="السابق (سهم يمين)"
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
                  title="التالي (سهم شمال)"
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
