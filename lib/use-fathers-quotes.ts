"use client";

import { useCallback, useEffect, useState } from "react";
import { FATHERS_QUOTES_URL, type FathersQuote } from "@/lib/fathers-quotes";
import { fetchWithTimeout } from "@/lib/fetch-timeout";

let once: Promise<FathersQuote[]> | null = null;
/** A static file, kept by the service worker; fetched once per page load. */
export const loadQuotes = (): Promise<FathersQuote[]> =>
  (once ??= fetchWithTimeout(FATHERS_QUOTES_URL)
    .then((r) => {
      if (!r.ok) throw new Error(`quotes ${r.status}`);
      return r.json() as Promise<{ quotes: FathersQuote[] }>;
    })
    .then((file) => file.quotes)
    .catch((err) => {
      once = null; // the next attempt tries again
      throw err;
    }));

export function useFathersQuotes(): { quotes: FathersQuote[] | null; failed: boolean; retry: () => void } {
  const [quotes, setQuotes] = useState<FathersQuote[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let live = true;
    loadQuotes().then(
      (q) => live && setQuotes(q),
      () => live && setFailed(true),
    );
    return () => void (live = false);
  }, [attempt]);
  const retry = useCallback(() => {
    setFailed(false);
    setAttempt((n) => n + 1);
  }, []);
  return { quotes, failed, retry };
}
