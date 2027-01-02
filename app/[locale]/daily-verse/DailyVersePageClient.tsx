"use client";
import { useSearchParams } from "next/navigation";
import { useTranslations } from "next-intl";
import DailyVerseCard, { SavedVerses } from "@/components/daily-verse/DailyVerseCard";
import QuoteCard from "@/components/daily-verse/QuoteCard";
import QuoteLibrary from "@/components/daily-verse/QuoteLibrary";
import { cairoDayNumber } from "@/lib/daily-verse";

/** ?d=YYYY-MM-DD (from a shared link or a notification) opens that day's verse. */
function offsetFromParam(d: string | null): number {
  if (!d || !/^\d{4}-\d{2}-\d{2}$/.test(d)) return 0;
  const ms = Date.parse(`${d}T00:00:00Z`);
  if (Number.isNaN(ms)) return 0;
  return Math.floor(ms / 86_400_000) - cairoDayNumber();
}

export default function DailyVersePageClient() {
  const t = useTranslations("Quotes");
  const params = useSearchParams();
  const initialOffset = offsetFromParam(params.get("d"));
  // ?q=12 (from a notification or a shared link): that saying comes first.
  const quoteId = Number(params.get("q")) || undefined;
  const quote = <QuoteCard key={quoteId} initialId={quoteId} />;
  return (
    <>
      {quoteId && quote}
      <DailyVerseCard key={initialOffset} initialOffset={initialOffset} />
      {!quoteId && quote}
      <SavedVerses />
      <section aria-labelledby="quote-library" className="rounded-3xl border border-border bg-card/80 p-4 sm:p-6">
        <h2 id="quote-library" className="mb-3 text-base font-black">
          {t("library")}
        </h2>
        <QuoteLibrary />
      </section>
    </>
  );
}
