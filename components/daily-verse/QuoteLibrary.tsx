"use client";

import { useDeferredValue, useId, useMemo, useState } from "react";
import { useTranslations } from "next-intl";
import { Search } from "lucide-react";
import { QUOTE_BOOKMARKS_KEY, QuoteActions, QuoteText } from "@/components/daily-verse/QuoteCard";
import { EmptyState, ErrorState } from "@/components/shell/States";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { findQuotes, type FathersQuote } from "@/lib/fathers-quotes";
import { useFathersQuotes } from "@/lib/use-fathers-quotes";
import { useStoredState } from "@/lib/use-stored-state";

const PAGE = 8;
const NONE: number[] = [];

/** Search in the sayings of the Fathers, by word and by Father. With `onPick`, choosing one is all it does. */
export default function QuoteLibrary({ onPick }: { onPick?: (quote: FathersQuote) => void }) {
  const t = useTranslations("Quotes");
  const ids = useId();
  const { quotes, failed, retry } = useFathersQuotes();
  const [query, setQuery] = useState("");
  const [author, setAuthor] = useState("");
  const [onlySaved, setOnlySaved] = useState(false);
  const [limit, setLimit] = useState(PAGE);
  const [saved] = useStoredState<number[]>(QUOTE_BOOKMARKS_KEY, NONE);
  const words = useDeferredValue(query);

  const authors = useMemo(() => {
    const count = new Map<string, number>();
    for (const q of quotes ?? []) count.set(q.author, (count.get(q.author) ?? 0) + 1);
    return [...count].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], "ar"));
  }, [quotes]);
  const found = useMemo(() => {
    const list = findQuotes(quotes ?? [], words, author);
    return onlySaved && Array.isArray(saved) ? list.filter((q) => saved.includes(q.id)) : list;
  }, [quotes, words, author, onlySaved, saved]);

  if (failed) return <ErrorState onRetry={retry} />;
  if (!quotes) return <Skeleton className="h-40 w-full rounded-2xl" />;
  const box = "min-h-11 w-full rounded-xl border border-input bg-background px-3 text-base";
  return (
    <div className="space-y-3">
      <div className="grid gap-2 sm:grid-cols-2">
        <label className="relative block">
          <span className="sr-only">{t("search")}</span>
          <Search aria-hidden className="pointer-events-none absolute start-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
          <input type="search" value={query} onChange={(e) => { setQuery(e.target.value); setLimit(PAGE); }} placeholder={t("search")} className={`${box} ps-9`} />
        </label>
        <div>
          <label htmlFor={`${ids}-author`} className="sr-only">
            {t("father")}
          </label>
          <select id={`${ids}-author`} value={author} onChange={(e) => { setAuthor(e.target.value); setLimit(PAGE); }} className={box}>
            <option value="">{t("allFathers")}</option>
            {authors.map(([name, n]) => (
              <option key={name} value={name}>
                {name} ({n})
              </option>
            ))}
          </select>
        </div>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p role="status" className="text-sm text-muted-foreground">
          {t("found", { count: found.length })}
        </p>
        {!onPick && (
          <Button type="button" variant={onlySaved ? "default" : "outline"} className="min-h-11" aria-pressed={onlySaved} onClick={() => setOnlySaved((v) => !v)}>
            {t("onlySaved")}
          </Button>
        )}
      </div>
      {found.length === 0 ? (
        <EmptyState title={t("nothing")} hint={t("nothingHint")} className="py-6" />
      ) : (
        <ul className="space-y-3">
          {found.slice(0, limit).map((q) => (
            <li key={q.id}>
              {onPick ? (
                <button type="button" onClick={() => onPick(q)} className="w-full rounded-2xl bg-muted/60 p-3 hover:bg-muted">
                  <QuoteText quote={q} />
                </button>
              ) : (
                <div className="space-y-3 rounded-2xl bg-muted/60 p-3">
                  <QuoteText quote={q} className="text-lg" />
                  <QuoteActions quote={q} />
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
      {found.length > limit && (
        <Button type="button" variant="outline" className="min-h-11 w-full" onClick={() => setLimit((n) => n + PAGE)}>
          {t("more")}
        </Button>
      )}
    </div>
  );
}
