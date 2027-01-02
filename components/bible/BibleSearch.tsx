"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { useTranslations } from "next-intl";
import { Search } from "lucide-react";
import ArLabel from "@/components/ArLabel";
import Modal from "@/components/shell/Modal";
import PillTabs from "@/components/shell/PillTabs";
import { ErrorState } from "@/components/shell/States";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { isOldTestament } from "@/lib/bible-reader";
import { type HeadingHit, loadHeadings, searchHeadings } from "@/lib/bible-headings";
import { loadBible, loadCopticBible, loadEnglishBible, type BibleLang, type BookObj } from "@/lib/bible-utils";

const MAX_HITS = 100;
type Filter = "all" | "old" | "new";
type Hit = { abbrev: string; chapter: number; verse: number; book: string; text: string };

// توحيد الحروف (null-safe: some verse objects have no text_plain)
const normalize = (text?: string | null) =>
  (text || "")
    .replace(/[أإآٱ]/g, "ا")
    .replace(/ة/g, "ه")
    .replace(/ى/g, "ي")
    .replace(/[ً-ٟـ̀-ͯ]/g, "")
    .toLowerCase();

/** Full-text search. The reader loads one book at a time; the rest is fetched only when this opens. */
export default function BibleSearch({
  text,
  loading,
  onClose,
  onGoTo,
}: {
  /** The text that is searched. */
  text: BibleLang;
  loading: ReactNode;
  onClose: () => void;
  onGoTo: (abbrev: string, chapter: number, verse: number) => void;
}) {
  const t = useTranslations("Bible");
  const tx = useTranslations("BibleUi");
  const input = useRef<HTMLInputElement>(null);
  const [books, setBooks] = useState<BookObj[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [term, setTerm] = useState("");
  const [filter, setFilter] = useState<Filter>("all");
  const [found, setFound] = useState<{ total: number; hits: Hit[]; titles: HeadingHit[] } | null>(null);

  useEffect(() => {
    let cancelled = false;
    ({ ar: loadBible, en: loadEnglishBible, cop: loadCopticBible })[text]().then(
      (all) => {
        if (cancelled) return;
        if (all.length) setBooks(all);
        else setFailed(true);
      },
      () => {
        if (!cancelled) setFailed(true);
      },
    );
    return () => {
      cancelled = true;
    };
  }, [text, attempt]);

  useEffect(() => {
    if (books) input.current?.focus();
  }, [books]);

  const search = async (where: Filter) => {
    const q = normalize(term.trim());
    if (!q || !books) return;
    // The titles are a help: without them the verses are searched all the same.
    const all = await loadHeadings(text === "en" ? "en" : "ar").catch(() => ({}));
    const titles = searchHeadings(all, (title) => normalize(title).includes(q), (book) => where === "all" || isOldTestament(book) === (where === "old")).slice(0, 30);
    const hits: Hit[] = [];
    let total = 0;
    for (const book of books) {
      if (where !== "all" && isOldTestament(book.abbrev) !== (where === "old")) continue;
      book.chapters.forEach((verses, chapter) => {
        for (const v of verses) {
          if (!normalize(v.text_plain || v.text_vocalized).includes(q)) continue;
          total++;
          if (hits.length < MAX_HITS) hits.push({ abbrev: book.abbrev, chapter, verse: v.verse, book: book.name, text: v.text_vocalized });
        }
      });
    }
    setFound({ total, hits, titles });
  };

  return (
    <Modal title={t("searchTitle")} onClose={onClose} className="sm:max-w-2xl">
      {failed ? (
        <ErrorState
          onRetry={() => {
            setFailed(false);
            setAttempt((n) => n + 1);
          }}
        />
      ) : !books ? (
        loading
      ) : (
        <div className="space-y-3">
          <form
            role="search"
            className="flex gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              void search(filter);
            }}
          >
            <Input ref={input} type="search" enterKeyHint="search" aria-label={t("searchTitle")} placeholder={t("searchPlaceholder")} value={term} onChange={(e) => setTerm(e.target.value)} />
            <Button type="submit">
              <Search aria-hidden /> {t("searchBtn")}
            </Button>
          </form>
          <PillTabs
            size="sm"
            stretch
            label={t("searchTitle")}
            value={filter}
            onChange={(f) => {
              setFilter(f);
              if (found) void search(f);
            }}
            options={[
              { value: "all", label: t("filterAll") },
              { value: "old", label: t("filterOld") },
              { value: "new", label: t("filterNew") },
            ]}
          />
          <p role="status" className="text-sm text-muted-foreground empty:hidden">
            {found && (found.total || found.titles.length ? t("foundCount", { count: found.total + found.titles.length }) : t("noResults"))}
          </p>
          {found && found.titles.length > 0 && (
            <section aria-label={tx("inTitles")} className="space-y-2">
              <h3 className="text-sm font-bold text-foreground">{tx("inTitles")}</h3>
              <ul className="space-y-2">
                {found.titles.map((hit) => (
                  <li key={`${hit.book}-${hit.chapter}-${hit.verse}`}>
                    <button type="button" onClick={() => onGoTo(hit.book, hit.chapter, hit.verse)} className="w-full rounded-xl border border-border bg-card p-3 text-start transition-colors hover:bg-muted">
                      <span className="block font-bold leading-snug">{hit.title}</span>
                      <span className="block text-sm text-primary-readable">
                        <ArLabel>{books.find((b) => b.abbrev === hit.book)?.name ?? ""}</ArLabel> {hit.chapter + 1} : {hit.verse}
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          )}
          {found && found.hits.length > 0 && found.titles.length > 0 && <h3 className="text-sm font-bold text-foreground">{tx("inVerses")}</h3>}
          {found && (
            <ul className="space-y-2">
              {found.hits.map((hit) => (
                <li key={`${hit.abbrev}-${hit.chapter}-${hit.verse}`}>
                  <button
                    type="button"
                    onClick={() => onGoTo(hit.abbrev, hit.chapter, hit.verse)}
                    className="w-full rounded-xl border border-border bg-card p-3 text-start transition-colors hover:bg-muted"
                  >
                    <span className="block text-sm font-bold text-primary-readable">
                      <ArLabel>{hit.book}</ArLabel> {hit.chapter + 1} : {hit.verse}
                    </span>
                    <span lang={text} dir={text === "ar" ? "rtl" : "ltr"} className="mt-1 block leading-loose">
                      {hit.text}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </Modal>
  );
}
