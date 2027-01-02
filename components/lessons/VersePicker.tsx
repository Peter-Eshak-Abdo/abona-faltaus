"use client";

import { useEffect, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { Select } from "@/components/shell/Field";
import Modal from "@/components/shell/Modal";
import { ErrorState } from "@/components/shell/States";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { chapterCount, loadReaderBooks, verseRanges, type ReaderBook } from "@/lib/bible-reader";
import { loadBibleBook, type VerseObj } from "@/lib/bible-utils";

/** Book, chapter, and a tap on each verse: the words come from the site's own Bible. */
export default function VersePicker({ onPick, onClose }: { onPick: (text: string) => void; onClose: () => void }) {
  const t = useTranslations("Lessons");
  const locale = useLocale();
  const english = locale === "en";
  const [books, setBooks] = useState<ReaderBook[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [at, setAt] = useState({ book: "", chapter: 1 });
  const [verses, setVerses] = useState<VerseObj[] | null>(null);
  const [picked, setPicked] = useState<number[]>([]);
  const book = books?.find((b) => b.abbrev === at.book);
  const lang = english && book?.en ? "en" : "ar";

  useEffect(() => {
    let live = true;
    loadReaderBooks().then((b) => live && setBooks(b), () => live && setFailed(true));
    return () => {
      live = false;
    };
  }, [attempt]);
  useEffect(() => {
    if (!at.book) return;
    let live = true;
    loadBibleBook(lang, at.book).then((b) => live && setVerses(b.chapters[at.chapter - 1] ?? []), () => live && setFailed(true));
    return () => {
      live = false;
    };
  }, [at, lang, attempt]);
  const go = (next: typeof at) => {
    setAt(next);
    setVerses(null);
    setPicked([]);
  };
  const nameOf = (b: ReaderBook) => (english && b.nameEn) || b.name;
  const add = () => {
    const chosen = (verses ?? []).filter((v) => picked.includes(v.verse));
    const words = chosen.map((v) => v.text_vocalized || v.text_plain).join(" ");
    onPick(`«${words}» (${nameOf(book!)} ${at.chapter}: ${verseRanges(chosen.map((v) => v.verse), english ? ", " : "، ")})`);
  };
  return (
    <Modal
      title={t("pickVerse")}
      onClose={onClose}
      footer={<Button type="button" className="min-h-11 w-full sm:w-auto" disabled={!picked.length} onClick={add}>{t("addVerses", { count: picked.length })}</Button>}
    >
      {failed ? (
        <ErrorState onRetry={() => { setFailed(false); setAttempt((n) => n + 1); }} />
      ) : !books ? (
        <Skeleton className="h-40 w-full" />
      ) : (
        <div className="grid grid-cols-[minmax(0,1fr)] gap-3">
          <div className="grid grid-cols-[minmax(0,2fr)_minmax(0,1fr)] gap-2">
            <Select aria-label={t("book")} value={at.book} onChange={(e) => go({ book: e.target.value, chapter: 1 })}>
              <option value="">{t("chooseBook")}</option>
              {books.map((b) => <option key={b.abbrev} value={b.abbrev}>{nameOf(b)}</option>)}
            </Select>
            <Select aria-label={t("chapter")} disabled={!book} value={at.chapter} onChange={(e) => go({ ...at, chapter: Number(e.target.value) })}>
              {Array.from({ length: book ? chapterCount(book) : 1 }, (_, i) => <option key={i} value={i + 1}>{t("chapterN", { n: i + 1 })}</option>)}
            </Select>
          </div>
          {at.book && !verses && <Skeleton className="h-40 w-full" />}
          <ul className="grid gap-1" data-testid="verse-list">
            {verses?.map((v) => (
              <li key={v.verse}>
                <button type="button" aria-pressed={picked.includes(v.verse)} onClick={() => setPicked((p) => (p.includes(v.verse) ? p.filter((x) => x !== v.verse) : [...p, v.verse]))} className="min-h-11 w-full rounded-xl px-3 py-2 text-start leading-loose hover:bg-muted aria-pressed:bg-primary/15 aria-pressed:ring-1 aria-pressed:ring-primary">
                  <b className="me-2 text-primary-readable">{v.verse.toLocaleString(locale)}</b>{v.text_vocalized || v.text_plain}
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
    </Modal>
  );
}
