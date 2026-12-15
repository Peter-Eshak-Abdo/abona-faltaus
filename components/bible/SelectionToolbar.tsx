import { copyWithToast, shareOrCopy } from "@/lib/share";
import { useRouter } from "@/i18n/navigation";
import { supabase } from "@/lib/supabase";
import { motion, AnimatePresence } from "framer-motion";
import { FaCopy, FaShareAlt, FaStar, FaTimes, FaPlusSquare, FaComments, FaBookOpen, FaLanguage } from "react-icons/fa";
import localforage from "@/lib/kv-store";
import { shortBookNames } from "@/lib/books";
import { toast } from "sonner";
import { useTranslations } from "next-intl";

type VerseObj = { verse: number; text_plain: string; text_vocalized: string };
type BookObj = { abbrev: string; name: string; chapters: VerseObj[][] };

type SelectionToolbarProps = {
  bibleData: BookObj[];
  currentBookIdx: number;
  currentChapterIdx: number;
  selectedVerses: number[];
  setSelectedVerses: (verses: number[]) => void;
  favorites: { bIdx: number; cIdx: number; vNum: number }[];
  setFavorites: (favs: { bIdx: number; cIdx: number; vNum: number }[]) => void;
  isDayModalOpen: boolean;
  setIsDayModalOpen: (open: boolean) => void;
  onOpenTranslation?: () => void;
  language?: "ar" | "cop";
};

export default function SelectionToolbar({
  bibleData,
  currentBookIdx,
  currentChapterIdx,
  selectedVerses,
  setSelectedVerses,
  favorites,
  setFavorites,
  isDayModalOpen,
  setIsDayModalOpen,
  onOpenTranslation,
}: SelectionToolbarProps) {
  const tx = useTranslations("BibleUi");
  const router = useRouter();
  const t = useTranslations('Bible');

  const formatCitation = () => {
    const activeBook = bibleData[currentBookIdx];
    if (!activeBook) return "";
    const shortName = shortBookNames[activeBook.abbrev as keyof typeof shortBookNames] || activeBook.name;
    const chapterNum = currentChapterIdx + 1;

    const sorted = [...selectedVerses].sort((a, b) => a - b);
    const blocks: number[][] = [];
    let temp = [sorted[0]];

    for (let i = 1; i < sorted.length; i++) {
      if (sorted[i] === sorted[i - 1] + 1) {
        temp.push(sorted[i]);
      } else {
        blocks.push(temp);
      }
      temp = [sorted[i]];
    }
    if (temp.length > 0) blocks.push(temp);

    const parts = blocks.map(b => {
      if (b.length >= 3) return `${b[0]}-${b[b.length - 1]}`;
      if (b.length === 2) return `${b[1]}،${b[0]}`;
      return `${b[0]}`;
    });

    return `(${shortName} ${chapterNum} : ${parts.join(" ، ")})`;
  };

  const getSelectedText = () => {
    const activeChapter = bibleData[currentBookIdx]?.chapters?.[currentChapterIdx] || [];
    const sortedVerses = [...selectedVerses].sort((a, b) => a - b);
    const textArr = sortedVerses.map(vNum => {
      const vObj = activeChapter.find(v => v.verse === vNum);
      return vObj ? `(${vNum}) ${vObj.text_vocalized}` : "";
    });
    return `${textArr.join(" ")}\n${formatCitation()}`;
  };

  const handleCopy = () => {
    void copyWithToast(getSelectedText(), t('copied'));
    setSelectedVerses([]);
  };

  const handleShare = async () => {
    const outcome = await shareOrCopy({ title: t('title'), text: getSelectedText() });
    if (outcome === "copied") toast.success(t('copied'));
  };

  const handleExplain = () => {
    const text = getSelectedText();
    const prompt = `${tx("explainPrompt")}\n${text}`;
    router.push(`/chat?prompt=${encodeURIComponent(prompt)}`);
  };

  const handleAddToPrep = () => {
    const text = getSelectedText();
    try {
      const currentDraft = localStorage.getItem("prep_draft_content") || "";
      const updated = currentDraft ? `${currentDraft}\n\n📌 **${tx("bibleReference")}**\n${text}` : `📌 **${tx("bibleReference")}**\n${text}`;
      localStorage.setItem("prep_draft_content", updated);
      toast.success(t('prepSuccess'));
      setSelectedVerses([]);
    } catch {
      toast.error(t('prepError'));
    }
  };

  const toggleFavorite = async () => {
    let newFavs = [...favorites];
    const addedFavs: { book_idx: number; chapter_idx: number; verse_num: number; user_id?: string }[] = [];
    const removedFavs: number[] = [];

    const { data: session } = await supabase.auth.getSession();
    const userId = session?.session?.user?.id;

    selectedVerses.forEach(vNum => {
      const exists = newFavs.some(f => f.bIdx === currentBookIdx && f.cIdx === currentChapterIdx && f.vNum === vNum);

      if (exists) {
        newFavs = newFavs.filter(f => !(f.bIdx === currentBookIdx && f.cIdx === currentChapterIdx && f.vNum === vNum));
        removedFavs.push(vNum);
      } else {
        newFavs.push({ bIdx: currentBookIdx, cIdx: currentChapterIdx, vNum });
        if (userId) {
          addedFavs.push({ book_idx: currentBookIdx, chapter_idx: currentChapterIdx, verse_num: vNum, user_id: userId });
        }
      }
    });

    setFavorites(newFavs);
    await localforage.setItem("bible_favorites", newFavs);
    setSelectedVerses([]);

    if (userId) {
      if (addedFavs.length > 0) {
        await supabase.from("bible_favorites").upsert(addedFavs, { onConflict: 'user_id, book_idx, chapter_idx, verse_num' });
      }
      for (const vNum of removedFavs) {
        await supabase.from("bible_favorites")
          .delete()
          .match({ book_idx: currentBookIdx, chapter_idx: currentChapterIdx, verse_num: vNum, user_id: userId });
      }
    }
  };

  if (selectedVerses.length === 0 || isDayModalOpen) return null;

  return (
    <AnimatePresence>
      <motion.div
        initial={{ opacity: 0, y: 50, scale: 0.9 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        exit={{ opacity: 0, y: 50, scale: 0.9 }}
        className="fixed bottom-[calc(env(safe-area-inset-bottom,0px)+16px)] left-1/2 -translate-x-1/2 bg-[#2d1b18]/95 backdrop-blur-xl px-2 py-2 rounded-2xl shadow-2xl z-50 flex items-center origin-bottom border border-amber-500/20 gap-4 max-w-[95vw] overflow-x-auto"
      >
        {onOpenTranslation && (
          <button
            onClick={onOpenTranslation}
            className="px-2 py-2 flex flex-col items-center justify-center rounded-xl text-emerald-300 hover:bg-white/10 transition-colors"
            title={tx("translationsAndMeanings")}
          >
            <FaLanguage size={16} />
            <span className="text-[10px] font-bold mt-2 whitespace-nowrap">{tx("translate")}</span>
          </button>
        )}
        <button onClick={handleExplain} className="px-2 py-2 flex flex-col items-center justify-center rounded-xl text-cyan-300 hover:bg-white/10 transition-colors" title={t('explain')}>
          <FaComments size={16} />
          <span className="text-[10px] font-bold mt-2 whitespace-nowrap">{t('explain')}</span>
        </button>
        <button onClick={handleAddToPrep} className="px-2 py-2 flex flex-col items-center justify-center rounded-xl text-amber-300 hover:bg-white/10 transition-colors" title={t('prepNote')}>
          <FaBookOpen size={16} />
          <span className="text-[10px] font-bold mt-2 whitespace-nowrap">{t('prepNote')}</span>
        </button>
        <button onClick={() => setIsDayModalOpen(true)} className="px-2 py-2 flex flex-col items-center justify-center rounded-xl text-stone-200 hover:bg-white/10 transition-colors" title={t('meeting')}>
          <FaPlusSquare size={16} />
          <span className="text-[10px] font-bold mt-2 whitespace-nowrap">{t('meeting')}</span>
        </button>
        <button onClick={handleShare} className="px-2 py-2 flex flex-col items-center justify-center rounded-xl text-stone-200 hover:bg-white/10 transition-colors" title={t('share')}>
          <FaShareAlt size={16} />
          <span className="text-[10px] font-bold mt-2 whitespace-nowrap">{t('share')}</span>
        </button>
        <button onClick={handleCopy} className="px-2 py-2 flex flex-col items-center justify-center rounded-xl text-stone-200 hover:bg-white/10 transition-colors" title={t('copy')}>
          <FaCopy size={16} />
          <span className="text-[10px] font-bold mt-2 whitespace-nowrap">{t('copy')}</span>
        </button>
        <button onClick={toggleFavorite} className="px-2 py-2 flex flex-col items-center justify-center rounded-xl text-yellow-400 hover:bg-white/10 transition-colors" title={t('favorites')}>
          <FaStar size={16} />
          <span className="text-[10px] font-bold mt-2 whitespace-nowrap">{t('favorites')}</span>
        </button>
        <div className="w-px h-24 bg-white/20 mx-2"></div>
        <button onClick={() => setSelectedVerses([])} className="px-2 py-2 flex flex-col items-center justify-center rounded-xl text-red-400 hover:bg-white/10 transition-colors" title={t('cancelSelection')}>
          <FaTimes size={16} />
          <span className="text-[10px] font-bold mt-2 whitespace-nowrap">{t('cancelSelection')}</span>
        </button>
      </motion.div>
    </AnimatePresence>
  );
}
