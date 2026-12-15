"use client";
import ArLabel from "@/components/ArLabel";

import { useState } from "react";
import { FaTimes, FaSearch } from "react-icons/fa";
import { useTranslations } from "next-intl";
import { useModalA11y } from "@/lib/use-modal-a11y";

type VerseObj = { verse: number; text_plain: string; text_vocalized: string };
type BookObj = { abbrev: string; name: string; chapters: VerseObj[][] };

interface BibleSearchProps {
  isOpen: boolean;
  onClose: () => void;
  bibleData: BookObj[];
  /** False while the remaining books are still being fetched (the reader loads books lazily). */
  ready?: boolean;
  onGoToVerse: (bookIdx: number, chapterIdx: number, verseNum: number) => void;
}

// دالة توحيد الحروف (null-safe: some verse objects have no text_plain)
const normalizeArabic = (text?: string | null) => {
  return (text || "")
    .replace(/[أإآٱ]/g, "ا")
    .replace(/ة/g, "ه")
    .replace(/ى/g, "ي")
    .replace(/[\u064B-\u065F\u0640]/g, "")
    .toLowerCase();
};

type SearchHit = { bookIdx: number; chapterIdx: number; verseNum: number; bookName: string; text: string };

export default function BibleSearch({ isOpen, onClose, bibleData, ready = true, onGoToVerse }: BibleSearchProps) {
  const tx = useTranslations("BibleUi");
  const dialogRef = useModalA11y(onClose, tx("searchTheBible"));
  const t = useTranslations('Bible');
  const [searchTerm, setSearchTerm] = useState("");
  const [filter, setFilter] = useState("all"); // 'all', 'old', 'new'
  const [results, setResults] = useState<SearchHit[]>([]);
  const [isSearching, setIsSearching] = useState(false);

  if (!isOpen) return null;

  const handleSearch = () => {
    if (!searchTerm.trim() || !ready) return;
    setIsSearching(true);
    setResults([]); // تفريغ النتائج القديمة أثناء البحث

    // استخدام setTimeout عشان الـ UI ميهنجش أثناء البحث في 31 ألف آية
    setTimeout(() => {
      const normalizedSearch = normalizeArabic(searchTerm);
      const found: SearchHit[] = [];

      bibleData.forEach((book, bIdx) => {
        // فلترة العهدين (بافتراض أول 46 سفر عهد قديم، والباقي جديد)
        if (filter === "old" && bIdx >= 46) return;
        if (filter === "new" && bIdx < 46) return;

        book.chapters.forEach((chapter, cIdx) => {
          chapter.forEach((verse) => {
            if (normalizeArabic(verse.text_plain || verse.text_vocalized).includes(normalizedSearch)) {
              found.push({
                bookIdx: bIdx,
                chapterIdx: cIdx,
                verseNum: verse.verse,
                bookName: book.name,
                text: verse.text_vocalized
              });
            }
          });
        });
      });

      setResults(found.slice(0, 100)); // عرض أول 100 نتيجة فقط للسرعة
      setIsSearching(false);
    }, 100);
  };

  return (
    <div ref={dialogRef} className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-2">
      <div className="bg-white dark:bg-zinc-900 w-full max-w-2xl rounded-2xl shadow-2xl flex flex-col max-h-[90vh]">
        {/* الهيدر */}
        <div className="flex justify-between items-center p-2 border-b dark:border-zinc-800">
          <h2 className="text-xl font-bold text-blue-600">{t('searchTitle')}</h2>
          <button onClick={onClose} className="p-2 text-zinc-500 hover:text-red-500 rounded-full transition">
            <FaTimes size={20} />
          </button>
        </div>

        {/* أدوات البحث */}
        <div className="p-2 space-y-2 border-b dark:border-zinc-800">
          <div className="flex gap-2">
            <input
              type="text"
              placeholder={t('searchPlaceholder')}
              className="flex-1 p-2 rounded-lg border dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800 focus:ring-2 focus:ring-blue-500 outline-none"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && handleSearch()}
            />
            <button
              onClick={handleSearch}
              disabled={!ready}
              className="px-2 bg-blue-600 hover:bg-blue-700 disabled:opacity-60 text-white rounded-lg font-bold transition flex items-center gap-2"
            >
              <FaSearch /> {t('searchBtn')}
            </button>
          </div>

          <div className="flex gap-2 text-sm font-bold justify-around">
            <label className="flex items-center gap-2 cursor-pointer">
              <input type="radio" name="filter" value="all" checked={filter === "all"} onChange={() => setFilter("all")} />
              {t('filterAll')}
            </label>
            <label className="flex items-center gap-2 cursor-pointer">
              <input type="radio" name="filter" value="old" checked={filter === "old"} onChange={() => setFilter("old")} />
              {t('filterOld')}
            </label>
            <label className="flex items-center gap-2 cursor-pointer">
              <input type="radio" name="filter" value="new" checked={filter === "new"} onChange={() => setFilter("new")} />
              {t('filterNew')}
            </label>
          </div>
        </div>

        {/* نتائج البحث */}
        <div className="flex-1 overflow-y-auto p-2 space-y-2">
          {!ready ? (
            <p role="status" className="text-center text-zinc-500 py-4">{tx("preparingBibleSearch")}</p>
          ) : isSearching ? (
            <p className="text-center text-zinc-500 py-4">{t('searchBtn')}...</p>
          ) : results.length > 0 ? (
            results.map((res, idx) => (
              <div
                key={idx}
                onClick={() => {
                  onGoToVerse(res.bookIdx, res.chapterIdx, res.verseNum);
                  onClose();
                }}
                className="p-2 rounded-lg border dark:border-zinc-800 hover:bg-blue-50 dark:hover:bg-zinc-800 cursor-pointer transition"
              >
                <div className="text-sm font-bold text-blue-600">
                  <ArLabel>{res.bookName}</ArLabel> {res.chapterIdx + 1} : {res.verseNum}
                </div>
                <div className="text-base text-zinc-800 dark:text-zinc-200 mt-1">
                  {res.text}
                </div>
              </div>
            ))
          ) : searchTerm ? (
            <p className="text-center text-zinc-500 py-4">{t('noResults')}</p>
          ) : null}
        </div>
      </div>
    </div>
  );
}
