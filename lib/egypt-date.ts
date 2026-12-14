// lib/egypt-date.ts — "today" for the Church means today in Egypt (Africa/Cairo).
//
// The calendar engines read local Date fields (getFullYear/getMonth/getDate). On Vercel the server
// runs in UTC, so between 00:00 and 02:00/03:00 Cairo time it computed *yesterday's* Coptic day,
// readings and liturgical season, while a visitor abroad saw their own local day. Everything that
// means "today" goes through here and gets Cairo's calendar date, anchored at local noon so no DST
// shift can push it across midnight.

const cairoParts = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Africa/Cairo",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  hourCycle: "h23",
});

export interface EgyptDateParts {
  year: number;
  month: number; // 1-12
  day: number;
  hour: number;
}

export function egyptDateParts(now: Date = new Date()): EgyptDateParts {
  const parts = Object.fromEntries(cairoParts.formatToParts(now).map((p) => [p.type, p.value]));
  return { year: Number(parts.year), month: Number(parts.month), day: Number(parts.day), hour: Number(parts.hour) };
}

/** Cairo's calendar date as a local-noon Date (safe for engines that read getFullYear/getMonth/getDate). */
export function egyptToday(now: Date = new Date()): Date {
  const { year, month, day } = egyptDateParts(now);
  return new Date(year, month - 1, day, 12, 0, 0, 0);
}

/** YYYY-MM-DD of today in Cairo (cache keys, API params). */
export function egyptIsoDate(now: Date = new Date()): string {
  const { year, month, day } = egyptDateParts(now);
  return `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}
