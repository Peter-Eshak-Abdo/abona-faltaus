"use client";

import { useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { ChevronRight } from "lucide-react";
import ArLabel from "@/components/ArLabel";
import Modal from "@/components/shell/Modal";
import PillTabs from "@/components/shell/PillTabs";
import { Input } from "@/components/ui/input";
import { normalizeArabicSearch } from "@/lib/arabic-search";
import { chapterCount, isOldTestament, type Place, type ReaderBook } from "@/lib/bible-reader";
import { labelFor } from "@/lib/labels";

/** Testament → book → chapter, with thumb-sized targets. */
export default function ChapterPicker({ books, place, onPick, onClose }: { books: ReaderBook[]; place: Place; onPick: (place: Place) => void; onClose: () => void }) {
  const t = useTranslations("Bible");
  const tx = useTranslations("BibleUi");
  const locale = useLocale();
  const current = books[place.book];
  const [testament, setTestament] = useState<"old" | "new">(isOldTestament(current.abbrev) ? "old" : "new");
  const [query, setQuery] = useState("");
  const [bookIndex, setBookIndex] = useState<number | null>(null);
  const picked = bookIndex === null ? null : books[bookIndex];

  const q = normalizeArabicSearch(query).toLowerCase();
  const shown = books
    .map((book, index) => ({ book, index, label: labelFor(book.name, locale) }))
    .filter(({ book, label }) =>
      q ? normalizeArabicSearch(book.name).includes(q) || label.toLowerCase().includes(q) : isOldTestament(book.abbrev) === (testament === "old"),
    );
  const cell =
    "min-h-12 rounded-xl border border-border bg-card px-2 text-sm font-bold text-card-foreground transition-colors hover:bg-muted aria-[current=true]:border-primary aria-[current=true]:bg-primary aria-[current=true]:text-primary-foreground";

  return (
    <Modal title={tx("chooseChapter")} onClose={onClose} className="sm:max-w-2xl">
      {picked && bookIndex !== null ? (
        <div className="space-y-3">
          <button type="button" onClick={() => setBookIndex(null)} className="flex min-h-11 items-center gap-1 font-bold text-primary-readable">
            <ChevronRight aria-hidden className="size-5 ltr:rotate-180" /> {tx("allBooks")}
          </button>
          <p className="font-heading text-xl font-bold">
            <ArLabel>{picked.name}</ArLabel>
          </p>
          <div className="grid grid-cols-5 gap-2 sm:grid-cols-8">
            {Array.from({ length: chapterCount(picked) }, (_, i) => (
              <button
                key={i}
                type="button"
                aria-label={`${t("chapter")} ${i + 1}`}
                aria-current={bookIndex === place.book && i === place.chapter}
                onClick={() => onPick({ book: bookIndex, chapter: i })}
                className={cell}
              >
                {i + 1}
              </button>
            ))}
          </div>
        </div>
      ) : (
        <div className="space-y-3">
          <Input type="search" value={query} onChange={(e) => setQuery(e.target.value)} aria-label={tx("findBook")} placeholder={tx("findBook")} />
          {!q && (
            <PillTabs
              stretch
              label={t("book")}
              value={testament}
              onChange={setTestament}
              options={[
                { value: "old", label: t("filterOld") },
                { value: "new", label: t("filterNew") },
              ]}
            />
          )}
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
            {shown.map(({ book, index }) => (
              <button
                key={book.abbrev}
                type="button"
                aria-current={index === place.book}
                onClick={() => (chapterCount(book) === 1 ? onPick({ book: index, chapter: 0 }) : setBookIndex(index))}
                className={cell}
              >
                <ArLabel>{book.name}</ArLabel>
              </button>
            ))}
          </div>
          {shown.length === 0 && <p className="py-6 text-center text-muted-foreground">{tx("noBook")}</p>}
        </div>
      )}
    </Modal>
  );
}
