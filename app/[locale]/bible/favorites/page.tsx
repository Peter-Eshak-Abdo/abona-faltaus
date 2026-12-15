"use client";
import ArLabel from "@/components/ArLabel";
import { useTranslations } from "next-intl";

import { useRouter } from "@/i18n/navigation";
import { useState, useEffect } from "react";
import localforage from "@/lib/kv-store";
import BackButton from "@/components/navigation/BackButton";
import { FaTrash, FaBookOpen } from "react-icons/fa";
import { supabase } from "@/lib/supabase";
import { loadBibleSkeleton, loadBibleBook, type BookObj } from "@/lib/bible-utils";

type FavItem = { bIdx: number; cIdx: number; vNum: number };
type FavRow = { book_idx: number; chapter_idx: number; verse_num: number };

/** Loads only the books that hold favorites (indices match the reader's skeleton order). */
async function loadFavoriteBooks(favs: FavItem[]): Promise<Record<number, BookObj>> {
  const skeleton = await loadBibleSkeleton("ar");
  const indices = [...new Set(favs.map((f) => f.bIdx))].filter((i) => skeleton[i]);
  const loaded = await Promise.all(
    indices.map(async (i) => [i, await loadBibleBook("ar", skeleton[i].abbrev)] as const),
  );
  return Object.fromEntries(loaded);
}

export default function FavoritesPage() {
  const tx = useTranslations("BibleUi");
  const router = useRouter();
  const [favorites, setFavorites] = useState<FavItem[]>([]);
  const [books, setBooks] = useState<Record<number, BookObj>>({});
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    const loadData = async () => {
      try {
        // 1. المفضلة من الأوفلاين أولاً للسرعة
        let favs = (await localforage.getItem<FavItem[]>("bible_favorites")) || [];
        setFavorites(favs);

        // 2. مزامنة مع Supabase لو المستخدم مسجل دخول
        const { data: session } = await supabase.auth.getSession();
        if (session?.session) {
          const { data: onlineFavs } = await supabase.from("bible_favorites").select("book_idx, chapter_idx, verse_num").limit(5000);
          if (onlineFavs) {
            favs = (onlineFavs as FavRow[]).map((f) => ({ bIdx: f.book_idx, cIdx: f.chapter_idx, vNum: f.verse_num }));
            setFavorites(favs);
            await localforage.setItem("bible_favorites", favs); // تحديث الأوفلاين
          }
        }

        // 3. نص الآيات: الأسفار المطلوبة فقط من ملفات الكتاب المقدس (مخزنة offline بالـ service worker).
        //    (كانت الصفحة تقرأ نسخة كاملة من IndexedDB لم تعد موجودة.)
        setBooks(await loadFavoriteBooks(favs));
      } catch (err) {
        console.error("Failed to load favorites:", err);
      } finally {
        setIsLoading(false);
      }
    };
    loadData();
  }, []);

  const removeFavorite = async (bIdx: number, cIdx: number, vNum: number) => {
    // 1. مسح من الـ State
    const newFavs = favorites.filter(f => !(f.bIdx === bIdx && f.cIdx === cIdx && f.vNum === vNum));
    setFavorites(newFavs);

    // 2. مسح من الأوفلاين
    await localforage.setItem("bible_favorites", newFavs);

    // 3. مسح من Supabase
    const { data: session } = await supabase.auth.getSession();
    if (session?.session) {
      await supabase.from("bible_favorites")
        .delete()
        .match({ book_idx: bIdx, chapter_idx: cIdx, verse_num: vNum, user_id: session.session.user.id });
    }
  };

  if (isLoading) return <div className="p-6 text-center text-xs text-stone-500 dark:text-stone-300">{tx("loadingFavourites")}</div>;

  return (
    <div className="min-h-screen bg-zinc-50 dark:bg-zinc-950 p-4 text-zinc-900 dark:text-zinc-100">
      <div className="max-w-8xl mx-auto">
        <div className="flex items-center gap-2 mb-4">
          <BackButton fallbackUrl="/bible" />
          <h1 className="text-3xl font-extrabold text-blue-800 dark:text-blue-400">{tx("favouriteVerses")}</h1>
        </div>

        {favorites.length === 0 ? (
          <div className="text-center py-4 text-zinc-500 dark:text-zinc-300 bg-white dark:bg-zinc-900 rounded-2xl shadow-sm border dark:border-zinc-800">
            <FaBookOpen size={48} className="mx-auto mb-8 opacity-20" />
            <p>{tx("noFavouriteVersesYet")}</p>
          </div>
        ) : (
          <div className="space-y-2">
            {favorites.map((fav, i) => {
              const book = books[fav.bIdx];
              const verseObj = book?.chapters[fav.cIdx]?.find((v) => v.verse === fav.vNum);
              if (!book || !verseObj) return null;

              return (
                <div key={i} className="bg-white dark:bg-zinc-900 p-2 rounded-2xl shadow-sm border dark:border-zinc-800 flex flex-col md:flex-row gap-4 justify-between items-start md:items-center">
                  <div>
                    <div className="text-blue-600 dark:text-blue-400 font-bold text-sm mb-2">
                      <ArLabel>{book.name}</ArLabel> {fav.cIdx + 1} : {fav.vNum}
                    </div>
                    <p className="font-arabic text-lg text-justify leading-loose">
                      {verseObj.text_vocalized}
                    </p>
                  </div>

                  <div className="flex gap-2 w-full md:w-auto md:mt-0">
                    {/* زرار الذهاب للآية بيحفظ المكان في localStorage ويوديه لصفحة الكتاب */}
                    <button
                      onClick={() => {
                        localStorage.setItem("bible_last_read", JSON.stringify({ bIdx: fav.bIdx, cIdx: fav.cIdx }));
                        router.push("/bible");
                      }}
                      className="flex-1 md:flex-none flex items-center justify-center gap-2 p-2 bg-blue-100 hover:bg-blue-200 text-blue-700 rounded-lg transition font-bold text-sm"
                    >
                      <FaBookOpen aria-hidden /> {tx("read")}
                    </button>
                    <button
                      onClick={() => removeFavorite(fav.bIdx, fav.cIdx, fav.vNum)}
                      className="flex-1 md:flex-none flex items-center justify-center gap-2 p-2 bg-red-100 hover:bg-red-200 text-red-700 rounded-lg transition font-bold text-sm"
                    >
                      <FaTrash aria-hidden /> {tx("remove")}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
