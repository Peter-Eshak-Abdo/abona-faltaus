"use client";

import { useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { Bookmark, BookmarkCheck, ImageDown, Share2, Shuffle } from "lucide-react";
import { ErrorState } from "@/components/shell/States";
import StudioDialog from "@/components/studio/StudioDialog";
import { Skeleton } from "@/components/ui/skeleton";
import { pickQuote, quoteText, quoteTurn, type FathersQuote } from "@/lib/fathers-quotes";
import { shareOrCopy } from "@/lib/share";
import { toast } from "@/lib/toast";
import { useCairoDay } from "@/lib/use-daily-verse";
import { useFathersQuotes } from "@/lib/use-fathers-quotes";
import { useStoredState } from "@/lib/use-stored-state";
import { cn } from "@/lib/utils";

const NONE: number[] = [];
export const QUOTE_BOOKMARKS_KEY = "fathers_quote_bookmarks";

/** Share, picture and save for one saying. */
export function QuoteActions({ quote }: { quote: FathersQuote }) {
  const t = useTranslations("Quotes");
  const locale = useLocale();
  const [saved, setSaved] = useStoredState<number[]>(QUOTE_BOOKMARKS_KEY, NONE);
  const [picture, setPicture] = useState(false);
  const isSaved = Array.isArray(saved) && saved.includes(quote.id);
  const action = "inline-flex min-h-11 items-center gap-2 rounded-full border border-border bg-card px-4 text-sm font-bold text-card-foreground hover:bg-muted";

  const share = async () => {
    const url = `${window.location.origin}${locale === "ar" ? "" : `/${locale}`}/daily-verse?q=${quote.id}`;
    const outcome = await shareOrCopy({ title: t("title"), text: quoteText(quote), url });
    if (outcome === "copied") toast.success(t("copied"));
    else if (outcome === "failed") toast.error(t("copyFailed"));
  };
  return (
    <div className="flex flex-wrap items-center gap-2">
      <button type="button" className={action} onClick={() => void share()}>
        <Share2 size={16} aria-hidden /> {t("share")}
      </button>
      <button type="button" className={action} onClick={() => setPicture(true)}>
        <ImageDown size={16} aria-hidden /> {t("picture")}
      </button>
      <button
        type="button"
        className={action}
        aria-pressed={isSaved}
        onClick={() => setSaved((list) => (!Array.isArray(list) ? [quote.id] : list.includes(quote.id) ? list.filter((id) => id !== quote.id) : [quote.id, ...list].slice(0, 500)))}
      >
        {isSaved ? <BookmarkCheck size={16} aria-hidden /> : <Bookmark size={16} aria-hidden />} {isSaved ? t("saved") : t("save")}
      </button>
      {picture && <StudioDialog texts={[{ lang: "ar", text: `«${quote.quote}»`, ref: quote.author }]} fileName="saying" onClose={() => setPicture(false)} />}
    </div>
  );
}

export function QuoteText({ quote, className }: { quote: FathersQuote; className?: string }) {
  return (
    <blockquote lang="ar" dir="rtl" className="text-center">
      <p className={cn("leading-loose", className)}>«{quote.quote}»</p>
      <footer className="mt-2 font-bold text-primary-readable">{quote.author}</footer>
    </blockquote>
  );
}

/** The saying of the Fathers that is sent as a notification now, or the one a notification or a link names. */
export default function QuoteCard({ initialId, className }: { initialId?: number; className?: string }) {
  const t = useTranslations("Quotes");
  const day = useCairoDay();
  const { quotes, failed, retry } = useFathersQuotes();
  const [extra, setExtra] = useState(0);
  // `day` only makes it change while the page stays open.
  const quote = quotes && ((extra === 0 && quotes.find((q) => q.id === initialId)) || pickQuote(quotes, Math.max(day * 2, quoteTurn()) + extra));
  return (
    <section id="quote" aria-labelledby="fathers-quote-title" className={cn("scroll-mt-24 rounded-3xl border border-border bg-card/90 p-4 text-card-foreground shadow-sm sm:p-6", className)}>
      <h2 id="fathers-quote-title" className="text-center text-lg font-black text-primary">
        {t("title")}
      </h2>
      <div className="my-4 min-h-28" aria-live="polite" aria-busy={!quote && !failed}>
        {failed ? (
          <ErrorState onRetry={retry} />
        ) : quote ? (
          <QuoteText quote={quote} className="text-xl" />
        ) : (
          <div className="space-y-3 py-2" aria-hidden>
            <Skeleton className="h-5 w-full" />
            <Skeleton className="mx-auto h-5 w-2/3" />
          </div>
        )}
      </div>
      {quote && (
        <div className="flex flex-wrap items-center gap-2">
          <QuoteActions quote={quote} />
          <button type="button" className="inline-flex min-h-11 items-center gap-2 rounded-full px-4 text-sm font-bold text-primary-readable hover:bg-muted" onClick={() => setExtra((n) => n + 1)}>
            <Shuffle size={16} aria-hidden /> {t("another")}
          </button>
        </div>
      )}
    </section>
  );
}
