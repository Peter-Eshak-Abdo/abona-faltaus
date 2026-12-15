// Verse of the Day: one verse per Cairo calendar day, the same on every device, server and
// notification, without any database state.
//
// Day n (days since 1970-01-01 in Africa/Cairo) falls in cycle c = ⌊n / N⌋ at position n mod N of a
// shuffled order of the N verses. Each cycle has its own seeded shuffle, so every verse appears exactly
// once per cycle (no premature repeats) and the order differs from cycle to cycle. If a new cycle would
// start with the verse that ended the previous one, its first two entries are swapped.
import { egyptDateParts } from "./egypt-date";
import type { DailyVerseEntry } from "./daily-verse-import";

export type { DailyVerseEntry };

const DAY_MS = 86_400_000;
export const DAILY_VERSES_URL = "/data/daily-verses.json";

/** Days since 1970-01-01 of the current date in Cairo (rolls over at Cairo midnight). */
export function cairoDayNumber(now: Date = new Date()): number {
  const { year, month, day } = egyptDateParts(now);
  return Math.floor(Date.UTC(year, month - 1, day) / DAY_MS);
}

export function dayNumberToIso(n: number): string {
  return new Date(n * DAY_MS).toISOString().slice(0, 10);
}

function mulberry32(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function shuffled(n: number, cycle: number): number[] {
  const order = Array.from({ length: n }, (_, i) => i);
  const rand = mulberry32(0x5eed ^ Math.imul(cycle + 1, 0x9e3779b1));
  for (let i = n - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [order[i], order[j]] = [order[j], order[i]];
  }
  return order;
}

/** The order of pool indices for one cycle. */
export function cycleOrder(n: number, cycle: number): number[] {
  const order = shuffled(n, cycle);
  if (n > 2 && cycle > 0 && order[0] === shuffled(n, cycle - 1)[n - 1]) [order[0], order[1]] = [order[1], order[0]];
  return order;
}

/** Index into a pool of `n` verses for Cairo day number `day`. */
export function dailyVerseIndex(n: number, day: number): number {
  if (n <= 0) return -1;
  const cycle = Math.floor(day / n);
  return cycleOrder(n, cycle)[day - cycle * n];
}

export function pickDailyVerse<T>(pool: readonly T[], day: number = cairoDayNumber()): T | null {
  const i = dailyVerseIndex(pool.length, day);
  return i >= 0 ? pool[i] : null;
}

/** Plain text for sharing / copying / reading aloud. */
export function verseShareText(v: Pick<DailyVerseEntry, "text" | "ref">): string {
  return `«${v.text}» (${v.ref})`;
}
