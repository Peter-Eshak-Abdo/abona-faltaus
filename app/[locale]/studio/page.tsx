"use client";

import { Suspense, useState } from "react";
import { useSearchParams } from "next/navigation";
import { useTranslations } from "next-intl";
import { ChevronsLeftRight, Shuffle } from "lucide-react";
import QuoteLibrary from "@/components/daily-verse/QuoteLibrary";
import { useVerseView, VerseLangTabs } from "@/components/daily-verse/VerseText";
import PageHelp from "@/components/shell/PageHelp";
import PageHeader from "@/components/shell/PageHeader";
import { PageShell, SurfaceCard } from "@/components/shell/PageShell";
import PillTabs from "@/components/shell/PillTabs";
import { EmptyState, ErrorState } from "@/components/shell/States";
import StudioEditor from "@/components/studio/StudioEditor";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { pickDailyVerse, VERSE_LANGS, verseIn } from "@/lib/daily-verse";
import { pickQuote, quoteTurn } from "@/lib/fathers-quotes";
import { useCairoDay, useDailyVersePool } from "@/lib/use-daily-verse";
import { useFathersQuotes } from "@/lib/use-fathers-quotes";
import { useStoredState } from "@/lib/use-stored-state";
import type { CardText } from "@/lib/verse-card";

const SOURCES = ["verse", "quote", "own"] as const;
type Source = (typeof SOURCES)[number];
const OWN = { text: "", credit: "" };
const MAX_OWN = 600;

function Studio() {
  const t = useTranslations("Studio");
  const wanted = Number(useSearchParams().get("quote")) || null;
  const [source, setSource] = useState<Source>(wanted ? "quote" : "verse");
  const [view, setView] = useVerseView();
  const verses = useDailyVersePool();
  const sayings = useFathersQuotes();
  const day = useCairoDay();
  const [step, setStep] = useState(0);
  const [quoteId, setQuoteId] = useState(wanted);
  const [browse, setBrowse] = useState(false);
  const [own, setOwn] = useStoredState("studio_own", OWN);

  const verse = verses.pool && pickDailyVerse(verses.pool, day + step);
  const quote = sayings.quotes && (sayings.quotes.find((q) => q.id === quoteId) ?? pickQuote(sayings.quotes, Math.max(day * 2, quoteTurn()) + step));
  const ownText = typeof own?.text === "string" ? own.text : "";
  const ownCredit = typeof own?.credit === "string" ? own.credit : "";
  const isArabic = /[\u0600-\u06ff]/.test(ownText) || !/[a-z]/i.test(ownText);

  const texts: CardText[] =
    source === "verse"
      ? verse
        ? (view === "all" ? VERSE_LANGS : [view]).flatMap((l) => {
            const v = verseIn(verse, l);
            return v ? [{ lang: v.lang, text: v.quoted, ref: v.ref }] : [];
          })
        : []
      : source === "quote"
        ? quote
          ? [{ lang: "ar", text: `«${quote.quote}»`, ref: quote.author }]
          : []
        : ownText.trim()
          ? [{ lang: isArabic ? "ar" : "en", text: ownText.trim(), ref: ownCredit.trim() }]
          : [];
  const failed = (source === "verse" && verses.failed) || (source === "quote" && sayings.failed);
  const field = "w-full rounded-xl border border-input bg-background px-3 py-2 text-base";

  return (
    <>
      <SurfaceCard className="space-y-3">
        <PillTabs<Source> stretch label={t("source")} value={source} onChange={(s) => { setSource(s); setStep(0); }} options={SOURCES.map((value) => ({ value, label: t(`sources.${value}`) }))} />
        {source === "verse" && (
          <div className="flex flex-wrap items-center justify-center gap-2">
            <VerseLangTabs value={view} onChange={setView} />
            <Button type="button" variant="outline" className="min-h-11" onClick={() => setStep((n) => n + 1)}>
              <Shuffle aria-hidden /> {t("anotherVerse")}
            </Button>
          </div>
        )}
        {source === "quote" && (
          <div className="flex flex-wrap items-center justify-center gap-2">
            <Button type="button" variant="outline" className="min-h-11" onClick={() => { setQuoteId(null); setStep((n) => n + 1); }}>
              <Shuffle aria-hidden /> {t("anotherQuote")}
            </Button>
            <Button type="button" variant="outline" className="min-h-11" aria-expanded={browse} onClick={() => setBrowse((b) => !b)}>
              <ChevronsLeftRight aria-hidden /> {t("browseQuotes")}
            </Button>
          </div>
        )}
        {source === "quote" && browse && <QuoteLibrary onPick={(q) => { setQuoteId(q.id); setBrowse(false); }} />}
        {source === "own" && (
          <div className="grid gap-3">
            <label className="text-sm font-bold">
              {t("ownText")}
              <textarea dir="auto" rows={4} maxLength={MAX_OWN} value={ownText} onChange={(e) => setOwn({ text: e.target.value, credit: ownCredit })} placeholder={t("ownPlaceholder")} className={`${field} mt-1 font-normal leading-relaxed`} />
            </label>
            <label className="text-sm font-bold">
              {t("ownCredit")}
              <input dir="auto" maxLength={80} value={ownCredit} onChange={(e) => setOwn({ text: ownText, credit: e.target.value })} className={`${field} mt-1 min-h-11 font-normal`} />
            </label>
          </div>
        )}
      </SurfaceCard>
      {failed ? (
        <ErrorState onRetry={source === "verse" ? verses.retry : sayings.retry} />
      ) : texts.length ? (
        <StudioEditor texts={texts} fileName={source === "quote" ? "saying" : source === "verse" ? "verse" : "abona-faltaus"} />
      ) : source === "own" ? (
        <EmptyState title={t("ownEmpty")} hint={t("ownEmptyHint")} />
      ) : (
        <Skeleton className="mx-auto aspect-square w-full max-w-sm rounded-xl" />
      )}
    </>
  );
}

export default function StudioPage() {
  const t = useTranslations("Studio");
  return (
    <>
      <PageHeader title={t("pageTitle")} subtitle={t("pageSubtitle")} />
      <PageShell className="space-y-4">
        <PageHelp id="studio" steps={[t("help1"), t("help2"), t("help3"), t("help4")]} />
        <Suspense fallback={<Skeleton className="mx-auto aspect-square w-full max-w-sm rounded-xl" />}>
          <Studio />
        </Suspense>
      </PageShell>
    </>
  );
}
