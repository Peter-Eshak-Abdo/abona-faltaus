// Which Katameros readings belong to a civil date. Pure and client-safe: the table (public/data/katameros.json,
// references only) is passed in, so the server, the browser offline and the tests share one set of rules.
//
// Order of precedence, as the printed Katameros gives it:
//   1. Holy Week, Easter and Pentecost Sunday: nothing displaces them.
//   2. Feasts of the Lord and the days that carry their own readings (Paramoun, Cross, Nineveh, …), Sundays included.
//   3. Great Lent and the Fifty Days, by week and weekday.
//   4. The four Sundays before the Nativity are the four Sundays of Kiahk (the first can fall at the end of Hator).
//   5. The 29th on a Sunday (except Toba and Amshir): the readings of the Annunciation.
//   6. Sundays by their number in the Coptic month; other days by the Coptic day.
import { copticEasterJDN, nativityJDN } from "../coptic-liturgical-engine";
import { copticToJDN, gregorianToJDN, jdnToCoptic } from "../coptic-date";

/** [psalm, gospel] */
export type PsalmGospel = [string, string];
export interface DayRefs {
  v?: PsalmGospel;
  m?: PsalmGospel;
  /** pauline, catholic, acts, psalm, gospel(s) */
  l: [string, string, string, string, string];
  /** Psalm before the last Gospel (Palm Sunday). */
  l2?: string;
  /** Prophecies read at Matins. */
  p?: string;
  /** Prophecy read at Vespers (first day of Nineveh). */
  vp?: string;
}
export interface PaschaHour {
  hour: number;
  /** Prayed on the evening before the next day. */
  eve: boolean;
  /** Covenant Thursday: the blessing of the basin (Lakkan) and the Liturgy, which are not an hour (`hour` is 0). */
  service?: "basin" | "liturgy";
  ot: string[];
  nt: string[];
  ps: string[];
  go: string[];
}
export interface KatamerosTable {
  annual: Record<string, DayRefs>;
  sunday: Record<string, DayRefs>;
  lent: Record<string, DayRefs>;
  pentecost: Record<string, DayRefs>;
  feast: Record<string, DayRefs>;
  pascha: Record<string, PaschaHour[]>;
}
type Table = "annual" | "sunday" | "lent" | "pentecost" | "feast";
export interface KatamerosDay {
  /** Where the readings come from, e.g. { table: "sunday", key: "4-1" }. */
  table: Table | "pascha";
  key: string;
  refs?: DayRefs;
  pascha?: PaschaHour[];
}

const weekdayOf = (jdn: number) => (jdn + 1) % 7; // 0 = Sunday

const PASCHA_DAYS: Record<number, string> = { [-6]: "monday", [-5]: "tuesday", [-4]: "wednesday", [-3]: "thursday", [-2]: "friday" };

/** Days of fasting before a feast on `feastJdn`: one, or back to the Friday when the feast is a Sunday or a Monday. */
const paramounDays = (feastJdn: number) => ({ 0: 2, 1: 3 })[weekdayOf(feastJdn)] ?? 1;

/** Table and key of the readings of a civil date. */
export function katamerosKey(year: number, month: number, day: number): { table: Table | "pascha"; key: string } {
  const jdn = gregorianToJDN(year, month, day);
  const c = jdnToCoptic(jdn);
  const weekday = weekdayOf(jdn);
  const sunday = weekday === 0;
  const dE = jdn - copticEasterJDN(year);
  const feast = (key: string) => ({ table: "feast" as const, key });
  const annual = (m = c.month, d = c.day) => ({ table: "annual" as const, key: `${m}-${d}` });

  // 1. Lazarus Saturday to Easter, and Pentecost.
  if (dE === -8) return feast("lazarus_saturday");
  if (dE === -7) return feast("palm_sunday");
  if (dE in PASCHA_DAYS) return { table: "pascha", key: PASCHA_DAYS[dE] };
  if (dE === -1) return feast("joyous_saturday");
  if (dE === 0) return feast("easter");
  if (dE === 7 || dE === 39 || dE === 49) return { table: "pentecost", key: `${sunday ? dE / 7 : 6}-${weekday}` };

  // 2. Nativity and Theophany with their Paramoun, then the other fixed feasts.
  // The Nativity of this winter: 7 January of this year, or of the next one from September on.
  const nativity = nativityJDN(month >= 9 ? year + 1 : year);
  if (jdn === nativity) return feast("nativity");
  if (jdn < nativity && jdn >= nativity - paramounDays(nativity)) return annual(4, 28);
  if (c.month === 4 && jdn > nativity) return annual(4, c.day); // 29 Kiahk after a Nativity on the 28th, and the 30th
  const theophany = copticToJDN(c.year, 5, 11);
  if (jdn < theophany && jdn >= theophany - paramounDays(theophany)) return feast("theophany_paramoun");
  const isFixed = (m: number, d: number) => c.month === m && c.day === d;
  if (isFixed(1, 1)) return annual();
  if (c.month === 1 && c.day >= 17 && c.day <= 19) return feast(`cross_${c.day - 16}`);
  if (isFixed(7, 10)) return feast("cross_1");
  if (isFixed(5, 6) || isFixed(5, 11) || isFixed(5, 13) || isFixed(12, 13)) return annual();
  if (isFixed(6, 8)) return feast("presentation");
  if (isFixed(7, 29)) return feast("annunciation");
  if (isFixed(9, 24)) return feast("entry_egypt");

  // 3. Seasons that follow Easter.
  if (dE >= -69 && dE <= -67) return feast(`nineveh_${dE + 70}`);
  if (dE === -66) return feast("jonah_passover");
  if (dE === -57) return feast("lent_eve_saturday");
  if (dE === -56) return feast("lent_eve_sunday");
  if (dE >= -55 && dE <= -9) return { table: "lent", key: `${Math.floor((dE + 55) / 7) + 1}-${weekday}` };
  if (dE > 0 && dE < 49) return { table: "pentecost", key: `${sunday ? dE / 7 : Math.floor(dE / 7) + 1}-${weekday}` };

  if (sunday) {
    // 4. Kiahk has exactly four Sundays before the Nativity (a Sunday Paramoun is not one of them).
    const last = nativity - (weekdayOf(nativity) || 7); // the Sunday before the Nativity
    const fourth = weekdayOf(nativity) === 1 ? last - 7 : last;
    const n = 4 - (fourth - jdn) / 7;
    if (n >= 1 && n <= 4) return { table: "sunday", key: `4-${n}` };
    // 5–6.
    if (c.day === 29 && c.month !== 5 && c.month !== 6) return feast("annunciation");
    return { table: "sunday", key: `${c.month}-${Math.ceil(c.day / 7)}` };
  }
  return annual();
}

/** The readings of a civil date. */
export function resolveKatameros(table: KatamerosTable, year: number, month: number, day: number): KatamerosDay | null {
  const { table: name, key } = katamerosKey(year, month, day);
  if (name === "pascha") {
    const pascha = table.pascha[key];
    return pascha ? { table: name, key, pascha } : null;
  }
  const refs = table[name][key];
  // Holy Week begins with the ninth hour of Palm Sunday, after its Liturgy.
  const pascha = key === "palm_sunday" ? table.pascha.sunday : undefined;
  return refs ? { table: name, key, refs, ...(pascha && { pascha }) } : null;
}
