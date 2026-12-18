"use client";

import { useEffect, useState, type ReactNode } from "react";
import { useTranslations } from "next-intl";
import { Copy } from "lucide-react";
import { SectionSkeleton } from "@/components/loading/PageSkeleton";
import Modal from "@/components/shell/Modal";
import PillTabs from "@/components/shell/PillTabs";
import { EmptyState } from "@/components/shell/States";
import { Button } from "@/components/ui/button";
import type { ReaderBook } from "@/lib/bible-reader";
import { loadBibleBook, type BibleLang, type VerseObj } from "@/lib/bible-utils";
import { explainCopticWords, type CopticWordDetail } from "@/lib/coptic-transliterate";
import { copyWithToast } from "@/lib/share";

interface Row {
  n: number;
  coptic: string;
  translit: string;
  arabic: string;
  english: string;
  words: CopticWordDetail[];
}

/** The selected verses in Coptic, Coptic in Arabic letters, Arabic and English, and their well-known Coptic words. */
export default function VerseTranslationModal({ book, chapter, verses, citation, onClose }: { book: ReaderBook; chapter: number; verses: number[]; citation: string; onClose: () => void }) {
  const tx = useTranslations("BibleUi");
  const [rows, setRows] = useState<Row[] | null>(null);
  const [tab, setTab] = useState<"texts" | "words">("texts");

  useEffect(() => {
    let cancelled = false;
    // One text may be missing (the book does not exist in it, or it was never opened offline): show the other.
    const one = (lang: BibleLang, has: number) => (has ? loadBibleBook(lang, book.abbrev).catch(() => null) : null);
    void Promise.all([one("ar", book.ar), one("en", book.en), one("cop", book.cop)]).then(([ar, en, cop]) => {
      if (cancelled) return;
      const at = (list: VerseObj[] | undefined, n: number) => list?.find((v) => v.verse <= n && (v.last ?? v.verse) >= n);
      setRows(
        [...verses]
          .sort((a, b) => a - b)
          .map((n) => {
            const a = at(ar?.chapters[chapter], n);
            const c = at(cop?.chapters[chapter], n);
            const coptic = c?.text_plain ?? "";
            return {
              n,
              coptic,
              translit: c?.text_coptic_arabic ?? "",
              arabic: a?.text_vocalized || a?.text_plain || "",
              english: at(en?.chapters[chapter], n)?.text_plain ?? "",
              words: coptic ? explainCopticWords(coptic) : [],
            };
          }),
      );
    });
    return () => {
      cancelled = true;
    };
  }, [book, chapter, verses]);

  const copyAll = () => {
    const line = (label: string, text: string) => (text ? `${label}: ${text}\n` : "");
    const text = (rows ?? [])
      .map((r) => `[${tx("verseN", { n: r.n })}]\n${line(tx("lineCoptic"), r.coptic)}${line(tx("lineTranslit"), r.translit)}${line(tx("lineArabic"), r.arabic)}${line(tx("lineEnglish"), r.english)}`)
      .join("\n");
    void copyWithToast(`${text}\n${tx("reference")}: ${citation}`, tx("theFourWayTranslationWasCopied"));
  };

  const part = (label: string, body: ReactNode) => (
    <div className="space-y-1">
      <p className="text-xs font-bold text-muted-foreground">{label}</p>
      {body}
    </div>
  );
  const words = rows?.flatMap((r) => r.words) ?? [];

  return (
    <Modal
      title={tx("verseTranslationsAndCopticMeanings")}
      onClose={onClose}
      className="sm:max-w-2xl"
      footer={
        <Button onClick={copyAll} disabled={!rows} variant="outline" className="w-full">
          <Copy aria-hidden /> {tx("copyTranslation")}
        </Button>
      }
    >
      <div className="space-y-3">
        <p className="font-bold text-primary-readable">{citation}</p>
        <PillTabs
          size="sm"
          label={tx("translationsAndMeanings")}
          value={tab}
          onChange={setTab}
          options={[
            { value: "texts", label: tx("tabTexts") },
            { value: "words", label: tx("tabWords") },
          ]}
        />
        {!rows ? (
          <SectionSkeleton variant="reader" count={2} label={tx("loadingTranslationsAndMeanings")} />
        ) : tab === "texts" ? (
          rows.map((r) => (
            <section key={r.n} aria-label={tx("verseN", { n: r.n })} className="space-y-3 rounded-2xl border border-border bg-card p-4">
              <h3 className="font-bold text-primary-readable">{tx("verseN", { n: r.n })}</h3>
              {r.coptic &&
                part(
                  tx("lineCoptic"),
                  <p lang="cop" dir="ltr" className="font-coptic text-lg leading-loose">
                    {r.coptic}
                  </p>,
                )}
              {r.translit &&
                part(
                  tx("lineTranslit"),
                  <p lang="ar" dir="rtl" className="leading-loose">
                    {r.translit}
                  </p>,
                )}
              {r.arabic &&
                part(
                  tx("lineArabic"),
                  <p lang="ar" dir="rtl" className="text-lg leading-loose">
                    {r.arabic}
                  </p>,
                )}
              {r.english &&
                part(
                  tx("lineEnglish"),
                  <p lang="en" dir="ltr" className="leading-relaxed">
                    {r.english}
                  </p>,
                )}
            </section>
          ))
        ) : words.length === 0 ? (
          <EmptyState title={tx("noWellKnownKeyWordsFrom")} hint={tx("useCommentary")} />
        ) : (
          words.map((w, i) => (
            <section key={`${w.coptic}-${i}`} className="space-y-2 rounded-2xl border border-border bg-card p-4 text-sm leading-relaxed">
              <h3 className="flex flex-wrap items-baseline gap-2">
                <span lang="cop" dir="ltr" className="font-coptic text-lg font-bold">
                  {w.coptic}
                </span>
                <span className="text-muted-foreground">({w.copticArabic})</span>
                <span className="ms-auto font-bold text-primary-readable">{w.meaningAr}</span>
              </h3>
              <p>
                <strong>{tx("englishMeaning")}</strong> {w.meaningEn}
              </p>
              {w.synonyms.length > 0 && (
                <p>
                  <strong>{tx("synonymsAndRelatedWords")}</strong> {w.synonyms.join("، ")}
                </p>
              )}
              <div className="rounded-xl bg-muted p-3">
                <p className="text-xs font-bold text-muted-foreground">{tx("exampleInAChurchSentence")}</p>
                <p lang="cop" dir="ltr" className="font-coptic">
                  {w.exampleSentence.coptic}
                </p>
                <p lang="ar" dir="rtl">
                  {w.exampleSentence.arabic}
                </p>
              </div>
            </section>
          ))
        )}
      </div>
    </Modal>
  );
}
