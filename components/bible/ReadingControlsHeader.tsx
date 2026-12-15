"use client";
import Link from "next/link";
import BackButton from "@/components/navigation/BackButton";
import { FaPlay, FaStop, FaSearch, FaStar, FaPlusSquare, FaSpinner } from "react-icons/fa";
import { useState, useRef, useEffect } from "react";
import localforage from "@/lib/kv-store";
import { useTranslations } from "next-intl";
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

/** Narrations are 1–3 MB each: keep only the most recent few so IndexedDB never hits its quota. */
const NARRATION_INDEX_KEY = "audio_offline_index";
const MAX_NARRATIONS = 15;
async function rememberNarration(key: string, blob: Blob): Promise<void> {
  try {
    const index = ((await localforage.getItem<string[]>(NARRATION_INDEX_KEY)) ?? []).filter((k) => k !== key);
    index.push(key);
    while (index.length > MAX_NARRATIONS) {
      const evicted = index.shift();
      if (evicted) await localforage.removeItem(evicted);
    }
    await localforage.setItem(key, blob);
    await localforage.setItem(NARRATION_INDEX_KEY, index);
  } catch (err) {
    // QuotaExceededError & co: playing still works, it just is not kept for offline.
    console.warn("Narration not cached:", err);
  }
}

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
  const t = useTranslations('Bible');
  const [isPlaying, setIsPlaying] = useState(false);
  const [isAudioLoading, setIsAudioLoading] = useState(false);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const audioUrlRef = useRef<string | null>(null);

  const stopAudio = () => {
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.currentTime = 0;
      audioRef.current = null;
    }
    if (audioUrlRef.current) {
      URL.revokeObjectURL(audioUrlRef.current);
      audioUrlRef.current = null;
    }
    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      window.speechSynthesis.cancel();
    }
    setIsPlaying(false);
    setIsAudioLoading(false);
  };

  useEffect(() => {
    stopAudio();
  }, [currentBookIdx, currentChapterIdx]);

  const toggleAudio = async () => {
    if (isPlaying || isAudioLoading) {
      stopAudio();
      return;
    }

    setIsAudioLoading(true);

    const activeBook = bibleData[currentBookIdx];
    const activeChapter = activeBook?.chapters?.[currentChapterIdx] || [];
    let textToRead = `${activeBook?.name || ""}، ${t('chapter')} ${currentChapterIdx + 1}. `;
    textToRead += activeChapter.map(v => v.text_vocalized).join(". ");

    const cacheKey = `audio_offline_${currentBookIdx}_${currentChapterIdx}`;

    try {
      let audioBlob = await localforage.getItem<Blob>(cacheKey);
      if (audioBlob && audioBlob.size === 0) audioBlob = null; // never replay a broken entry

      if (!audioBlob) {
        const response = await fetch('/api/tts', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ text: textToRead }),
        });

        if (!response.ok) {
          throw new Error('TTS server unavailable');
        }

        audioBlob = await response.blob();
        if (audioBlob.size === 0) throw new Error('TTS returned no audio');
        await rememberNarration(cacheKey, audioBlob);
      }

      const url = URL.createObjectURL(audioBlob);
      audioUrlRef.current = url;
      const audio = new Audio(url);
      audioRef.current = audio;

      audio.onended = () => stopAudio();

      await audio.play();
      setIsPlaying(true);
    } catch (err) {
      console.warn("Server TTS failed, falling back to Web Speech API...", err);
      if (typeof window !== "undefined" && "speechSynthesis" in window) {
        window.speechSynthesis.cancel();
        const utterance = new SpeechSynthesisUtterance(textToRead);
        utterance.lang = "ar-EG";

        const voices = window.speechSynthesis.getVoices();
        const arabicVoice = voices.find(v => v.lang.startsWith("ar"));
        if (arabicVoice) utterance.voice = arabicVoice;

        utterance.onend = () => setIsPlaying(false);
        utterance.onerror = () => stopAudio();

        window.speechSynthesis.speak(utterance);
        setIsPlaying(true);
      } else {
        alert(t('audioNotSupported'));
      }
    } finally {
      setIsAudioLoading(false);
    }
  };

  if (!bibleData.length) return null;

  const activeBook = bibleData[currentBookIdx];

  return (
    <header className="sticky bg-surface-container-low/95 backdrop-blur-xl z-30 px-4 flex items-center justify-between border-b border-surface-variant/30 flex-col md:flex-row shadow-2xl rounded-4xl pb-2">
      <div className="flex gap-2 w-full md:w-auto items-center">
        <BackButton title="الرجوع للصفحة السابقة" />
        <select
          aria-label="السفر"
          className="flex-1 md:flex-none p-2 rounded-md bg-zinc-100 dark:bg-zinc-800 border border-zinc-300 dark:border-zinc-700 font-bold focus:ring-2 focus:ring-blue-500 outline-none"
          value={currentBookIdx}
          onChange={(e) => {
            setCurrentBookIdx(Number(e.target.value));
            setCurrentChapterIdx(0);
          }}
        >
          {bibleData.map((book, idx) => (
            <option key={`book-opt-${idx}`} value={idx}>
              {book.name}
            </option>
          ))}
        </select>

        <select
          aria-label="الأصحاح"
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
              عربي
            </button>
            <button
              onClick={() => onLanguageChange("cop")}
              aria-pressed={language === "cop"}
                className={`min-h-9 px-2 py-1 rounded-md transition ${language === "cop" ? "bg-amber-600 text-white shadow" : "text-zinc-600 dark:text-zinc-300"}`}
            >
              ⲘⲉⲧⲢⲉⲙⲛ̀ⲭⲏⲙⲓ (قبطي)
            </button>
          </div>
        )}

        <button onClick={() => setFontSize(prev => prev + 2)} className="p-2 bg-cyan-200 text-on-surface text-xl rounded-lg font-bold">A+</button>
        <button onClick={() => setFontSize(prev => prev - 2)} className="p-2 bg-cyan-200 text-on-surface text-sm rounded-lg font-bold">A-</button>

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
          disabled={isAudioLoading}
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
