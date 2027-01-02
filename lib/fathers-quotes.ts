// lib/fathers-quotes.ts — the sayings of the Fathers that the site sends as notifications, one file for everybody: the
// push, the page and the picture show the same saying, also without a connection. The words come from the site's own
// table `fathers_quotes` (public/data/fathers-quotes.json); never add one from memory.
import { cairoDayNumber } from "@/lib/daily-verse";
import { egyptDateParts } from "@/lib/egypt-date";
import { normalizeArabicSearch } from "@/lib/arabic-search";

export const FATHERS_QUOTES_URL = "/data/fathers-quotes.json";
export interface FathersQuote {
  id: number;
  quote: string;
  author: string;
}

/** Two sayings a day: until 17:00 in Cairo, and after it (the two times of the notification). */
export const quoteTurn = (now: Date = new Date()): number => cairoDayNumber(now) * 2 + (egyptDateParts(now).hour >= 17 ? 1 : 0);

const gcd = (a: number, b: number): number => (b ? gcd(b, a % b) : a);

/** Every saying once before any comes back; neighbours in the list (often of one Father) are far apart in time. */
export function pickQuote<T>(pool: readonly T[], turn: number = quoteTurn()): T | null {
  const n = pool.length;
  if (!n) return null;
  let step = Math.max(1, Math.round(n * 0.382));
  while (gcd(step, n) !== 1) step++;
  return pool[(((turn * step) % n) + n) % n];
}

export const quoteText = (q: FathersQuote): string => `«${q.quote}»\n— ${q.author}`;

/** The sayings of one Father, or with these words in them. */
export function findQuotes(pool: readonly FathersQuote[], query: string, author = ""): FathersQuote[] {
  const words = normalizeArabicSearch(query).split(/\s+/).filter(Boolean);
  return pool.filter((q) => {
    if (author && q.author !== author) return false;
    const text = normalizeArabicSearch(`${q.quote} ${q.author}`);
    return words.every((w) => text.includes(w));
  });
}
