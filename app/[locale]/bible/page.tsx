"use client";
import { saveLastReading } from "@/lib/last-reading";
import { useState, useEffect, useEffectEvent, useRef } from "react";
import ReadingComfortToolbar from "@/components/a11y/ReadingComfortToolbar";
import localforage from "@/lib/kv-store";
import { loadBible, loadCopticBible, loadBibleSkeleton, loadBibleBook, isBookLoaded } from "@/lib/bible-utils";
import { useTranslations } from "next-intl";
import { useOnlineStatus } from "@/lib/use-stored-state";

// Components
import BibleLoading from "@/components/bible/BibleLoading";
import BibleSearch from "@/components/bible/BibleSearch";
import SelectionToolbar from "@/components/bible/SelectionToolbar";
import DayModal from "@/components/bible/DayModal";
import ReadingControlsHeader from "@/components/bible/ReadingControlsHeader";
import VerseItem from "@/components/bible/VerseItem";
import VerseTranslationModal from "@/components/bible/VerseTranslationModal";

import type { BookObj } from "@/lib/bible-utils";

export default function BibleReaderPage() {
  const tx = useTranslations("BibleUi");
  const t = useTranslations('Bible');
  const [bibleData, setBibleData] = useState<BookObj[]>([]);
  const [language, setLanguage] = useState<"ar" | "cop">("ar");
  const [isLoading, setIsLoading] = useState(true);
  const isOnline = useOnlineStatus();
  const [loadingStatus, setLoadingStatus] = useState(t('connectingServer'));
  const [loadProgress, setLoadProgress] = useState(0);
  const [tipIndex] = useState(0);

  // Shared reading state (lifted up so all children stay in sync)
  const [currentBookIdx, setCurrentBookIdx] = useState(0);
  const [currentChapterIdx, setCurrentChapterIdx] = useState(0);
  const [fontSize, setFontSize] = useState(24);
  const [lineHeight, setLineHeight] = useState("2.3");
  const [selectedVerses, setSelectedVerses] = useState<number[]>([]);
  const [favorites, setFavorites] = useState<{ bIdx: number; cIdx: number; vNum: number }[]>([]);
  const [isDayModalOpen, setIsDayModalOpen] = useState(false);
  const [isSearchOpen, setIsSearchOpen] = useState(false);
  const [isTranslationModalOpen, setIsTranslationModalOpen] = useState(false);

  const isInitialized = useRef(false);

  // Per-book loading: the reader starts from a tiny skeleton (all books + chapter counts, no verses)
  // and fetches only the book being read. The whole Bible is fetched only when search is opened.
  const currentBook = bibleData[currentBookIdx];
  const currentBookKey = currentBook ? `${language}:${currentBook.abbrev}` : null;
  const [failedBookKey, setFailedBookKey] = useState<string | null>(null);
  const bookError = currentBookKey !== null && failedBookKey === currentBookKey;
  const bookLoading = !!currentBook && !isBookLoaded(currentBook) && !bookError;
  // Search needs every book's verses.
  const hasBibleData = bibleData.length > 0;
  const searchReady = hasBibleData && bibleData.every(isBookLoaded);

  /** Skeleton for a language; falls back to the full loader (which falls back to Supabase). */
  const getSkeleton = async (lang: "ar" | "cop"): Promise<BookObj[]> => {
    try {
      return await loadBibleSkeleton(lang);
    } catch {
      return lang === "cop" ? await loadCopticBible((p) => setLoadProgress(p)) : await loadBible((p) => setLoadProgress(p));
    }
  };

  const loadBibleByLanguage = async (targetLang: "ar" | "cop") => {
    try {
      setIsLoading(true);
      setLoadProgress(0);
      setLoadingStatus(targetLang === "cop" ? tx("loadingTheCopticBible") : t('loadingData'));

      const data = await getSkeleton(targetLang);
      setLoadProgress(100);

      if (data.length > 0) {
        setBibleData(data);
        setCurrentBookIdx((prev) => Math.min(prev, data.length - 1));
      }
      setIsLoading(false);
    } catch (error) {
      console.warn("Bible: could not load", targetLang, error);
      setIsLoading(false); // shows the retry card instead of an endless spinner
    }
  };

  // Fetch the book being read when it is still a skeleton.
  useEffect(() => {
    const book = bibleData[currentBookIdx];
    if (!book || isBookLoaded(book) || bookError) return;
    let cancelled = false;
    loadBibleBook(language, book.abbrev)
      .then((full) => {
        if (cancelled) return;
        setBibleData((prev) => prev.map((b, i) => (i === currentBookIdx && b.abbrev === full.abbrev ? full : b)));
      })
      .catch(() => {
        if (!cancelled) setFailedBookKey(`${language}:${book.abbrev}`);
      });
    return () => {
      cancelled = true;
    };
  }, [bibleData, currentBookIdx, language, bookError]);

  // Full-text search needs every book: load them (in parallel, SW-cached) only when search opens.
  useEffect(() => {
    if (!isSearchOpen || searchReady || !hasBibleData) return;
    let cancelled = false;
    (language === "cop" ? loadCopticBible() : loadBible())
      .then((full) => {
        if (cancelled || full.length === 0) return;
        setBibleData(full);
      })
      .catch(() => undefined); // search simply stays "not ready"
    return () => {
      cancelled = true;
    };
  }, [isSearchOpen, searchReady, hasBibleData, language]);

  const handleLanguageChange = (lang: "ar" | "cop") => {
    setLanguage(lang);
    localStorage.setItem("bible_reader_lang", lang);
    loadBibleByLanguage(lang);
  };

  const initData = useEffectEvent(async () => {
    try {
      setIsLoading(true);
      setLoadProgress(0);
      setLoadingStatus(t('checkingCache'));

      const savedLang = (localStorage.getItem("bible_reader_lang") as "ar" | "cop") || "ar";
      setLanguage(savedLang);

      // Older versions stored the WHOLE Bible (16 MB) in IndexedDB; the per-book files are now
      // cached by the service worker instead, so free that space.
      await Promise.all(
        ["offline_bible_data", "offline_coptic_bible_data", "offline_coptic_bible_data_v2"].map((k) =>
          localforage.removeItem(k).catch(() => undefined),
        ),
      );

      setLoadingStatus(savedLang === "cop" ? tx("loadingTheCopticBible") : t('loadingData'));
      const data = await getSkeleton(savedLang);
      setLoadProgress(100);

      if (data && data.length > 0) {
        setBibleData(data);

        const lastRead = localStorage.getItem("bible_last_read");
        if (lastRead) {
          try {
            const { bIdx, cIdx } = JSON.parse(lastRead);
            if (data[bIdx]?.chapters[cIdx]) {
              setCurrentBookIdx(bIdx);
              setCurrentChapterIdx(cIdx);
            }
          } catch (e) {
            console.error("Failed to parse last read:", e);
          }
        }
      }

      const favs = await localforage.getItem<{ bIdx: number; cIdx: number; vNum: number }[]>("bible_favorites");
      if (favs) setFavorites(favs);

      const savedSize = localStorage.getItem("bible_font_size");
      if (savedSize) setFontSize(parseInt(savedSize));

      const savedLineHeight = localStorage.getItem("bible_line_height");
      if (savedLineHeight) setLineHeight(savedLineHeight);

      setIsLoading(false);
      isInitialized.current = true;
    } catch (error) {
      console.warn("Bible: initialization failed", error);
      setIsLoading(false); // shows the retry card instead of an endless spinner
    }
  });

  useEffect(() => {
    initData();
  }, []);

  const currentBookName = bibleData[currentBookIdx]?.name;
  // Persist the last-read position so it's restored on next visit
  useEffect(() => {
    if (!isInitialized.current) return;
    localStorage.setItem("bible_last_read", JSON.stringify({ bIdx: currentBookIdx, cIdx: currentChapterIdx }));
    if (currentBookName) saveLastReading({ href: "/bible", title: currentBookName, detail: String(currentChapterIdx + 1) });
  }, [currentBookIdx, currentChapterIdx, currentBookName]);

  // Persist font size so it's restored on next visit
  useEffect(() => {
    if (!isInitialized.current) return;
    localStorage.setItem("bible_font_size", String(fontSize));
  }, [fontSize]);

  // Persist line height so it's restored on next visit
  useEffect(() => {
    if (!isInitialized.current) return;
    localStorage.setItem("bible_line_height", String(lineHeight));
  }, [lineHeight]);

  const toggleVerseSelection = (verseNum: number) => {
    setSelectedVerses(prev =>
      prev.includes(verseNum) ? prev.filter(v => v !== verseNum) : [...prev, verseNum]
    );
  };

  const handleGoToVerse = (bookIdx: number, chapterIdx: number, verseNum: number) => {
    setCurrentBookIdx(bookIdx);
    setCurrentChapterIdx(chapterIdx);
    setIsSearchOpen(false);

    // Wait for the chapter to render, then scroll to the verse
    setTimeout(() => {
      const canvas = document.getElementById("reading-canvas");
      const verseEl = document.getElementById(`verse-${verseNum}`);
      if (canvas && verseEl) {
        const canvasTop = canvas.getBoundingClientRect().top;
        const verseTop = verseEl.getBoundingClientRect().top;
        canvas.scrollTop += verseTop - canvasTop - canvas.clientHeight / 2 + verseEl.clientHeight / 2;
      } else {
        verseEl?.scrollIntoView({ behavior: "smooth", block: "center" });
      }
    }, 200);
  };

  if (isLoading) {
    return <BibleLoading loadingStatus={loadingStatus} loadProgress={loadProgress} tipIndex={tipIndex} tips={[tx("tipShare"),
      tx("tipSearch"),
      tx("tipResume"),
      tx("tipFavourite"),]} />;
  }

  if (!bibleData.length) {
    // Never a blank page: offline before the Bible was ever opened, or the data could not be loaded.
    return (
      <div className="min-h-[70vh] flex items-center justify-center p-4">
        <div role="alert" className="max-w-md w-full rounded-2xl border border-border bg-card text-card-foreground p-6 text-center shadow-md">
          <p className="text-lg font-bold mb-2">{tx("theBibleCouldNotBeLoaded")}</p>
          <p className="text-sm text-muted-foreground mb-4">
            {isOnline
              ? tx("loadingFailedPleaseTryAgain")
              : tx("youAreOfflineAndTheBible")}
          </p>
          <button
            type="button"
            onClick={() => loadBibleByLanguage(language)}
            className="rounded-full bg-primary text-primary-foreground px-6 py-2 font-bold hover:opacity-90"
          >
            {tx("tryAgain")}
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen relative flex flex-col overflow-hidden bg-zinc-50/70 dark:bg-zinc-950/70 text-zinc-900 dark:text-zinc-100">
      <ReadingComfortToolbar />
      <div data-page-main className="w-full pt-4 h-full">
        <div className="flex flex-col w-full relative h-full" id="bible-app">
          <div className="flex flex-col w-full bg-surface-container-low">
            <ReadingControlsHeader
              bibleData={bibleData}
              currentBookIdx={currentBookIdx}
              setCurrentBookIdx={setCurrentBookIdx}
              currentChapterIdx={currentChapterIdx}
              setCurrentChapterIdx={setCurrentChapterIdx}
              fontSize={fontSize}
              setFontSize={setFontSize}
              setIsSearchOpen={setIsSearchOpen}
              language={language}
              onLanguageChange={handleLanguageChange}
            />

            <section className="grow flex flex-col relative max-w-8xl mx-auto w-full">
              <article
                className={`p-1 sm:p-2 font-title-lg text-title-lg text-on-surface transition-all duration-300 overflow-y-auto max-h-[calc(100dvh-15px)] flex-1 -webkit-overflow-scrolling-touch ${
                  language === "cop" ? "font-coptic" : ""
                }`}
                id="reading-canvas"
                tabIndex={0}
                aria-label={tx("chapterText")}
                dir={language === "cop" ? "ltr" : "rtl"}
                style={{ fontSize: `${fontSize}px`, lineHeight: lineHeight || "2.3" }}
              >
                {!isBookLoaded(bibleData[currentBookIdx]) && (
                  <div role="status" aria-live="polite" className="flex flex-col items-center justify-center gap-3 py-16 text-base opacity-80">
                    {bookError ? (
                      <>
                        <p>{tx("thisBookCouldNotBeLoaded")}</p>
                        <button
                          type="button"
                          onClick={() => setFailedBookKey(null)}
                          className="px-4 py-2 rounded-xl bg-primary text-primary-foreground text-sm"
                        >
                          {tx("tryAgain")}
                        </button>
                      </>
                    ) : (
                      <p>{bookLoading ? tx("loadingTheBook") : ""}</p>
                    )}
                  </div>
                )}
                <VerseItem
                  bibleData={bibleData}
                  currentBookIdx={currentBookIdx}
                  setCurrentBookIdx={setCurrentBookIdx}
                  currentChapterIdx={currentChapterIdx}
                  setCurrentChapterIdx={setCurrentChapterIdx}
                  selectedVerses={selectedVerses}
                  toggleVerseSelection={toggleVerseSelection}
                  favorites={favorites}
                  fontSize={fontSize}
                  language={language}
                />
                <div className="h-96" />
              </article>
            </section>
          </div>
        </div>

        {/* Dynamic Toolbars with Handlers */}
        <SelectionToolbar
          bibleData={bibleData}
          currentBookIdx={currentBookIdx}
          currentChapterIdx={currentChapterIdx}
          selectedVerses={selectedVerses}
          setSelectedVerses={setSelectedVerses}
          favorites={favorites}
          setFavorites={setFavorites}
          isDayModalOpen={isDayModalOpen}
          setIsDayModalOpen={setIsDayModalOpen}
          onOpenTranslation={() => setIsTranslationModalOpen(true)}
          language={language}
        />

        <VerseTranslationModal
          isOpen={isTranslationModalOpen}
          onClose={() => setIsTranslationModalOpen(false)}
          bibleData={bibleData}
          currentBookIdx={currentBookIdx}
          currentChapterIdx={currentChapterIdx}
          selectedVerses={selectedVerses}
          language={language}
        />

        {isDayModalOpen && (
          <DayModal
            bibleData={bibleData}
            currentBookIdx={currentBookIdx}
            currentChapterIdx={currentChapterIdx}
            selectedVerses={selectedVerses}
            setSelectedVerses={setSelectedVerses}
            onClose={() => setIsDayModalOpen(false)}
          />
        )}

        <BibleSearch
          isOpen={isSearchOpen}
          onClose={() => setIsSearchOpen(false)}
          bibleData={bibleData}
          ready={searchReady}
          onGoToVerse={handleGoToVerse}
        />
      </div>
    </div>
  );
}
