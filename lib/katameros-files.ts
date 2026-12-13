// Which bundled Katameros file holds the readings of a given day.
//
// data/coptish-datastore/output/readings/annual has one file per civil day (Dec 2023 - Dec 2025), generated for
// that exact date: a Sunday carries that Sunday's readings, and Jonah's fast, Great Lent and the Fifty Days follow
// that year's Easter. So another year's date must not reuse the same month-day (the Coptic date shifts around
// leap years, Sundays fall on other days, Easter moves); it needs the file of a liturgically equivalent day.
import { copticEasterJDN } from "@/lib/coptic-liturgical-engine";
import { gregorianToJDN, jdnToCoptic } from "@/lib/coptic-date";

type Entry = {
  stem: string; // "2024-05-05"
  month: number; // Coptic month 1-13
  day: number; // Coptic day 1-30
  sunday: boolean;
  easterOffset: number; // days from that year's Easter
};

/** Jonah's fast (Monday to Thursday, then its Passover) and Great Lent through Pentecost follow Easter. */
function isMoveable(easterOffset: number): boolean {
  return (easterOffset >= -69 && easterOffset <= -65) || (easterOffset >= -55 && easterOffset <= 49);
}

const weekOfMonth = (copticDay: number) => Math.ceil(copticDay / 7);

function describe(year: number, month: number, day: number): Omit<Entry, "stem"> {
  const jdn = gregorianToJDN(year, month, day);
  const c = jdnToCoptic(jdn);
  return {
    month: c.month,
    day: c.day,
    sunday: new Date(Date.UTC(year, month - 1, day)).getUTCDay() === 0,
    easterOffset: jdn - copticEasterJDN(year),
  };
}

const indexes = new WeakMap<readonly string[], Entry[]>();

function index(stems: readonly string[]): Entry[] {
  let entries = indexes.get(stems);
  if (!entries) {
    entries = [];
    for (const stem of stems) {
      const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(stem);
      if (m) entries.push({ stem, ...describe(Number(m[1]), Number(m[2]), Number(m[3])) });
    }
    indexes.set(stems, entries);
  }
  return entries;
}

/**
 * The file stem ("2024-05-05") whose readings belong to the given civil date, or null when nothing fits.
 * `stems` lists the available files (without extension); keep the same array between calls to reuse its index.
 */
export function resolveAnnualReadingStem(year: number, month: number, day: number, stems: readonly string[]): string | null {
  const exact = `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
  if (stems.includes(exact)) return exact;

  const entries = index(stems);
  const target = describe(year, month, day);

  if (isMoveable(target.easterOffset)) {
    const same = entries.find((e) => e.easterOffset === target.easterOffset);
    if (same) return same.stem;
  }

  const ordinary = entries.filter((e) => !isMoveable(e.easterOffset) && e.month === target.month);
  if (target.sunday) {
    // Sunday readings go by the Sunday of the Coptic month (1st-4th; a 5th Sunday repeats the 4th).
    const week = Math.min(weekOfMonth(target.day), 4);
    const sunday =
      ordinary.find((e) => e.sunday && weekOfMonth(e.day) === week) ??
      ordinary.find((e) => e.sunday && Math.min(weekOfMonth(e.day), 4) === week);
    if (sunday) return sunday.stem;
  } else {
    const weekday = ordinary.find((e) => !e.sunday && e.day === target.day);
    if (weekday) return weekday.stem;
  }

  // Last resort: the same Coptic day in any file (the 6th of Nasie exists only in leap years: use the 5th).
  const day6 = target.month === 13 && target.day === 6 ? 5 : target.day;
  return entries.find((e) => e.month === target.month && e.day === day6)?.stem ?? null;
}
