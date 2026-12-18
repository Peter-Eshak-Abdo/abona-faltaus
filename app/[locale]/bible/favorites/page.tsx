"use client";
import PageSkeleton from "@/components/loading/PageSkeleton";
import PageHeader from "@/components/shell/PageHeader";
import { PageShell } from "@/components/shell/PageShell";
import { EmptyState } from "@/components/shell/States";
import { Button } from "@/components/ui/button";
import { Bookmark } from "lucide-react";
import ArLabel from "@/components/ArLabel";
import { useTranslations } from "next-intl";

import { Link, useRouter } from "@/i18n/navigation";
import { useState, useEffect } from "react";
import localforage from "@/lib/kv-store";
import { FaTrash, FaBookOpen } from "react-icons/fa";
import { flushOutbox, pendingEntries, sendOrQueue } from "@/lib/offline/background-sync";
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
        // While a change waits to be sent, this device's list is the newer one.
        if (navigator.onLine) await flushOutbox({ force: true }).catch(() => undefined);
        const waiting = (await pendingEntries().catch(() => [])).some((e) => e.kind === "bookmark");
        if (session?.session && !waiting) {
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
      await sendOrQueue({ kind: "bookmark", url: "/api/account", body: { action: "favorites", remove: [{ book: bIdx, chapter: cIdx, verse: vNum }] } });
    }
  };

  if (isLoading) return <PageSkeleton variant="list" title={tx("favouriteVerses")} backHref="/bible" width="md" />;

  return (
    <>
      <PageHeader title={tx("favouriteVerses")} backHref="/bible" width="md" />
      <PageShell width="md">
        {favorites.length === 0 ? (
          <EmptyState
            icon={<Bookmark />}
            title={tx("noFavouriteVersesYet")}
            action={
              <Button asChild>
                <Link href="/bible">{tx("read")}</Link>
              </Button>
            }
          />
        ) : (
          <div className="space-y-2">
            {favorites.map((fav, i) => {
              const book = books[fav.bIdx];
              const verseObj = book?.chapters[fav.cIdx]?.find((v) => v.verse === fav.vNum);
              if (!book || !verseObj) return null;

              return (
                <div key={i} className="bg-card p-4 rounded-2xl shadow-sm border flex flex-col md:flex-row gap-4 justify-between items-start md:items-center">
                  <div>
                    <div className="text-primary-readable font-bold text-sm mb-2">
                      <ArLabel>{book.name}</ArLabel> {fav.cIdx + 1} : {fav.vNum}
                    </div>
                    <p className="font-heading text-lg leading-loose">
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
                      className="flex-1 md:flex-none flex items-center justify-center gap-2 min-h-11 px-4 bg-primary/10 hover:bg-primary/15 text-primary-readable rounded-lg transition font-bold text-sm"
                    >
                      <FaBookOpen aria-hidden /> {tx("read")}
                    </button>
                    <button
                      onClick={() => removeFavorite(fav.bIdx, fav.cIdx, fav.vNum)}
                      className="flex-1 md:flex-none flex items-center justify-center gap-2 min-h-11 px-4 bg-danger/10 hover:bg-danger/15 text-danger rounded-lg transition font-bold text-sm"
                    >
                      <FaTrash aria-hidden /> {tx("remove")}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </PageShell>
    </>
  );
}
