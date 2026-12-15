"use client";
import { labelFor } from "@/lib/labels";
import { Link } from "@/i18n/navigation";
import BackButton from "@/components/navigation/BackButton";
import { FaPlay, FaStop, FaSearch, FaStar, FaPlusSquare, FaSpinner } from "react-icons/fa";
import { useEffect } from "react";
import { speak, stop as stopTts } from "@/lib/audio/tts-player";
import { useTts } from "@/lib/audio/use-tts";
import { useLocale, useTranslations } from "next-intl";
import type { BookObj } from "@/lib/bible-utils";

type ReadingControlsHeaderProps = {
  bibleData: BookObj[];
  currentBookIdx: number;
  setCurrentBookIdx: (idx: number) => void;
  currentChapterIdx: number;
  setCurrentChapterIdx: (idx: number) => void;
  fontSize: number;
  setFontSize: (fn: (prev: number) => number) => void;
  setIsSearchOpen: (open: boolean) => void;
  language?: "ar" | "cop";
  onLanguageChange?: (lang: "ar" | "cop") => void;
};

export default function ReadingControlsHeader({
  bibleData,
  currentBookIdx,
  setCurrentBookIdx,
  currentChapterIdx,
  setCurrentChapterIdx,
  setFontSize,
  setIsSearchOpen,
  language = "ar",
  onLanguageChange,
}: ReadingControlsHeaderProps) {
  const tx = useTranslations("Misc");
  const ta = useTranslations("A11y");
  const locale = useLocale();
  const t = useTranslations('Bible');
  // Read-aloud goes through the shared player: chunked neural voice, cached for offline, one sound at a time.
  const tts = useTts();
  const ttsKey = `bible:${currentBookIdx}:${currentChapterIdx}`;
  const active = tts.key === ttsKey;
  const isAudioLoading = active && tts.status === "loading";
  const isPlaying = active && (tts.status === "playing" || tts.status === "paused");

  useEffect(() => {
    stopTts();
  }, [currentBookIdx, currentChapterIdx]);

  const toggleAudio = () => {
    if (isPlaying || isAudioLoading) {
      stopTts();
      return;
    }
    const activeBook = bibleData[currentBookIdx];
    const activeChapter = activeBook?.chapters?.[currentChapterIdx] || [];
    const textToRead = `${activeBook?.name || ""}، ${t('chapter')} ${currentChapterIdx + 1}. ` + activeChapter.map((v) => v.text_vocalized).join(". ");
    speak(textToRead, { key: ttsKey });
  };

  if (!bibleData.length) return null;

  const activeBook = bibleData[currentBookIdx];

  return (
    <header className="sticky bg-surface-container-low/95 backdrop-blur-xl z-30 px-4 flex items-center justify-between border-b border-surface-variant/30 flex-col md:flex-row shadow-2xl rounded-4xl pb-2">
      <div className="flex gap-2 w-full md:w-auto items-center">
        <BackButton title={tx("backToThePreviousPage")} />
        <select
          aria-label={tx("book")}
          className="flex-1 md:flex-none p-2 rounded-md bg-zinc-100 dark:bg-zinc-800 border border-zinc-300 dark:border-zinc-700 font-bold focus:ring-2 focus:ring-blue-500 outline-none"
          value={currentBookIdx}
          onChange={(e) => {
            setCurrentBookIdx(Number(e.target.value));
            setCurrentChapterIdx(0);
          }}
        >
          {bibleData.map((book, idx) => (
            <option key={`book-opt-${idx}`} value={idx}>
              {labelFor(book.name, locale)}
            </option>
          ))}
        </select>

        <select
          aria-label={tx("chapter")}
          className="w-20 p-2 rounded-md bg-zinc-100 dark:bg-zinc-800 border border-zinc-300 dark:border-zinc-700 font-bold focus:ring-2 focus:ring-blue-500 outline-none"
          value={currentChapterIdx}
          onChange={(e) => setCurrentChapterIdx(Number(e.target.value))}
        >
          {activeBook.chapters.map((_, idx) => (
            <option key={`ch-opt-${idx}`} value={idx}>
              {idx + 1}
            </option>
          ))}
        </select>
      </div>

      <div className="flex flex-wrap gap-2 mt-2 px-2 z-20 justify-around">
        {onLanguageChange && (
          <div className="flex bg-zinc-200 dark:bg-zinc-800 p-2 rounded-lg text-xs font-bold">
            <button
              onClick={() => onLanguageChange("ar")}
              aria-pressed={language === "ar"}
                className={`min-h-9 px-2 py-1 rounded-md transition ${language === "ar" ? "bg-blue-600 text-white shadow" : "text-zinc-600 dark:text-zinc-300"}`}
            >
              {tx("arabic")}
            </button>
            <button
              onClick={() => onLanguageChange("cop")}
              aria-pressed={language === "cop"}
                className={`min-h-9 px-2 py-1 rounded-md transition ${language === "cop" ? "bg-amber-600 text-white shadow" : "text-zinc-600 dark:text-zinc-300"}`}
            >
              {tx("coptic")}
            </button>
          </div>
        )}

        <button type="button" aria-label={`A+ ${ta("fontLarger")}`} onClick={() => setFontSize(prev => prev + 2)} className="p-2 min-h-11 min-w-11 bg-cyan-200 text-cyan-950 text-xl rounded-lg font-bold">A+</button>
        <button type="button" aria-label={`A- ${ta("fontSmaller")}`} onClick={() => setFontSize(prev => prev - 2)} className="p-2 min-h-11 min-w-11 bg-cyan-200 text-cyan-950 text-sm rounded-lg font-bold">A-</button>

        <Link href="/bible/favorites" className="p-2 bg-yellow-100 text-yellow-600 rounded-lg font-bold flex items-center" title={t('favorites')}>
          <FaStar size={18} />
        </Link>

        <Link href="/bible/day" className="p-2 bg-amber-200 text-blue-600 rounded-lg font-bold flex items-center" title={t('addToDay')}>
          <FaPlusSquare size={18} />
        </Link>

        <button onClick={() => setIsSearchOpen(true)} className="p-2 bg-blue-100 text-blue-600 rounded-lg font-bold flex items-center" title={t('searchBtn')}>
          <FaSearch size={18} />
        </button>

        <button
          onClick={toggleAudio}
          aria-pressed={isPlaying}
          className={`flex-1 sm:flex-none flex items-center gap-0.5 p-0.5 rounded-full font-bold transition-all disabled:opacity-50 text-sm
          ${isPlaying ? 'bg-red-600 text-white' : 'bg-blue-600 text-white shadow-md hover:shadow-lg'}`}
        >
          {isAudioLoading ? <FaSpinner size={18} className="animate-spin" /> : isPlaying ? <FaStop size={18} /> : <FaPlay size={18} />}
          {isAudioLoading ? t('listening') : isPlaying ? t('stop') : t('listen')}
        </button>
      </div>
    </header>
  );
}
