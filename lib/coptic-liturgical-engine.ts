// lib/coptic-liturgical-engine.ts
// Coptic Orthodox liturgical day resolver: season, feast, tune (ⲡⲓⲗⲁⲛ), fasting, Agpeya hours and the
// rite ("occasion") whose books are prayed today. Pure and client-safe (no data imports).
//
// All arithmetic is on Julian Day Numbers of the *civil* date, so results never drift with the time
// zone or DST. Easter is computed with the Alexandrian (Julian) computus, exact for any year.

import { COPTIC_MONTHS, copticToJDN, getCopticDate, gregorianToJDN, jdnToCoptic, type CopticDate } from "./coptic-date";
import { egyptToday } from "./egypt-date";

export type LiturgicalTune = "annual" | "joyful" | "kiahk" | "lent" | "shaanine" | "mourning";
export type LiturgicalSeason =
  | "annual" | "nayrouz" | "cross" | "advent" | "kiahk" | "nativity" | "theophany" | "jonah" | "great_lent"
  | "pascha" | "resurrection" | "pentecost" | "apostles" | "st_mary" | "lord_feast" | "monthly_29";

/** Rites of the St. Mary Elnozha books (one folder of decks each). */
export type OccasionKey =
  | "annual" | "nayrouz" | "cross" | "kiahk" | "nativity_paramoun" | "nativity" | "nativity_octave"
  | "circumcision" | "theophany_paramoun" | "theophany" | "cana" | "great_lent" | "presentation"
  | "annunciation" | "pascha" | "resurrection" | "pentecost_period" | "ascension_period" | "pentecost"
  | "entry_egypt" | "apostles_fast" | "apostles_feast" | "transfiguration" | "monthly_29" | "st_mary";

/** Which seasonal annual Mass book applies (the decks differ in the seasonal litany and hymns). */
export type AnnualVariant = "tout-hator" | "toba-amshir" | "abib-nasie";

export type AgpeyaHour = "third" | "sixth" | "ninth" | "vespers" | "compline";

export interface LiturgicalDay {
  /** Civil date the result is for (yyyy-mm-dd). */
  date: string;
  weekday: number; // 0 = Sunday
  coptic: CopticDate;
  /** Stable id of the day ("nativity", "great_lent_w3", "annual_weekday", …). */
  id: string;
  nameAr: string;
  nameEn: string;
  season: LiturgicalSeason;
  occasion: OccasionKey;
  tune: LiturgicalTune;
  isFeast: boolean;
  isLordFeast: boolean;
  isFastDay: boolean;
  fastNameAr?: string;
  /** Fish allowed on this fast day (Nativity / Apostles fasts, except Wed/Fri). */
  fishAllowed: boolean;
  annualVariant: AnnualVariant;
  /** Agpeya hours prayed before the Liturgy: 3rd & 6th on non-fasting days, + 9th on fast days. */
  agpeyaHours: AgpeyaHour[];
  /** Katameros track for the Liturgy readings. */
  readings: "sunday" | "weekday";
  daysFromEaster: number;
  easter: string;
  lentWeek?: number;
  pentecostWeek?: number;
}

// ── calendar arithmetic ────────────────────────────────────────────────────────────────────────
/** JDN of a date in the Julian calendar. */
export function julianCalendarToJDN(year: number, month: number, day: number): number {
  return 367 * year - Math.floor((7 * (year + 5001 + Math.trunc((month - 9) / 7))) / 4) + Math.floor((275 * month) / 9) + day + 1729777;
}

export function jdnToGregorian(jdn: number): { year: number; month: number; day: number } {
  const a = jdn + 32044;
  const b = Math.floor((4 * a + 3) / 146097);
  const c = a - Math.floor((146097 * b) / 4);
  const d = Math.floor((4 * c + 3) / 1461);
  const e = c - Math.floor((1461 * d) / 4);
  const m = Math.floor((5 * e + 2) / 153);
  return { day: e - Math.floor((153 * m + 2) / 5) + 1, month: m + 3 - 12 * Math.floor(m / 10), year: 100 * b + d - 4800 + Math.floor(m / 10) };
}

const iso = (jdn: number) => {
  const g = jdnToGregorian(jdn);
  return `${g.year}-${String(g.month).padStart(2, "0")}-${String(g.day).padStart(2, "0")}`;
};

/** JDN of Coptic (Alexandrian) Easter in the given Gregorian year. */
export function copticEasterJDN(gYear: number): number {
  const a = gYear % 4;
  const b = gYear % 7;
  const c = gYear % 19;
  const d = (19 * c + 15) % 30;
  const e = (2 * a + 4 * b - d + 34) % 7;
  const month = Math.floor((d + e + 114) / 31); // Julian calendar
  const day = ((d + e + 114) % 31) + 1;
  return julianCalendarToJDN(gYear, month, day);
}

/** Coptic Easter as a local-midnight Date (kept for existing callers). */
export function calculateCopticEasterGregorian(gYear: number): Date {
  const g = jdnToGregorian(copticEasterJDN(gYear));
  return new Date(g.year, g.month - 1, g.day);
}

/** JDN of the Nativity (Julian 25 December) that falls in Gregorian year `gYear` (7 Jan in 1900–2099). */
export function nativityJDN(gYear: number): number {
  return julianCalendarToJDN(gYear - 1, 12, 25);
}

const copticJDN = copticToJDN;

// ── names ──────────────────────────────────────────────────────────────────────────────────────
const LENT_SUNDAYS: Record<number, [string, string]> = {
  [-49]: ["أحد الكنوز (الأحد الأول من الصوم الكبير)", "First Sunday of Great Lent (Treasures)"],
  [-42]: ["أحد التجربة", "Sunday of the Temptation"],
  [-35]: ["أحد الابن الضال", "Sunday of the Prodigal Son"],
  [-28]: ["أحد السامرية", "Sunday of the Samaritan Woman"],
  [-21]: ["أحد المخلع", "Sunday of the Paralytic"],
  [-14]: ["أحد المولود أعمى (التناصير)", "Sunday of the Man Born Blind"],
};

function annualVariantFor(month: number, day: number): AnnualVariant {
  if (month <= 4) return "tout-hator"; // Tout–Kiahk (waters → plants & seeds)
  if (month < 10 || (month === 10 && day <= 11)) return "toba-amshir"; // air & fruits until 11 Paona
  return "abib-nasie"; // waters from 12 Paona
}

type Core = Omit<LiturgicalDay, "date" | "weekday" | "coptic" | "annualVariant" | "agpeyaHours" | "readings" | "daysFromEaster" | "easter" | "fishAllowed"> & { fishAllowed?: boolean };

function feast(id: string, nameAr: string, nameEn: string, occasion: OccasionKey, season: LiturgicalSeason, extra: Partial<Core> = {}): Core {
  return { id, nameAr, nameEn, occasion, season, tune: "joyful", isFeast: true, isLordFeast: true, isFastDay: false, ...extra };
}

function resolveCore(jdn: number, weekday: number, c: CopticDate, gYear: number): Core {
  const easter = copticEasterJDN(gYear);
  const dE = jdn - easter;
  const { month: m, day: d } = c;

  // Fixed feasts that override the Lent/Fifty-days rite.
  const isAnnunciation = m === 7 && d === 29;
  const isEntryEgypt = m === 9 && d === 24;

  // 1. Lazarus Saturday → Holy Week → Easter → Fifty days.
  if (dE >= -8 && dE <= 49) {
    if (dE === -8) return { id: "lazarus_saturday", nameAr: "سبت لعازر", nameEn: "Lazarus Saturday", occasion: "great_lent", season: "great_lent", tune: "lent", isFeast: false, isLordFeast: false, isFastDay: true, fastNameAr: "الصوم الكبير" };
    if (dE === -7) return feast("palm_sunday", "أحد الشعانين", "Palm Sunday", "pascha", "pascha", { tune: "shaanine", isFastDay: true, fastNameAr: "أسبوع الآلام", fishAllowed: true });
    if (dE < 0) {
      const holy: Record<number, [string, string, string]> = {
        [-3]: ["covenant_thursday", "خميس العهد", "Covenant Thursday"],
        [-2]: ["good_friday", "الجمعة العظيمة", "Good Friday"],
        [-1]: ["joyous_saturday", "سبت الفرح", "Joyous Saturday"],
      };
      const [id, ar, en] = holy[dE] ?? ["holy_pascha", "البصخة المقدسة (أسبوع الآلام)", "Holy Pascha Week"];
      return { id, nameAr: ar, nameEn: en, occasion: "pascha", season: "pascha", tune: "mourning", isFeast: false, isLordFeast: dE === -3, isFastDay: true, fastNameAr: "أسبوع الآلام" };
    }
    if (dE === 0) return feast("easter", "عيد القيامة المجيد", "Feast of the Resurrection", "resurrection", "resurrection");
    if (dE === 7) return feast("thomas_sunday", "أحد توما (الأحد الجديد)", "Thomas Sunday", "pentecost_period", "pentecost", { isLordFeast: true });
    if (dE === 39) return feast("ascension", "عيد الصعود المجيد", "Feast of the Ascension", "ascension_period", "pentecost", { pentecostWeek: 6 });
    if (dE === 49) return feast("pentecost", "عيد العنصرة (حلول الروح القدس)", "Feast of Pentecost", "pentecost", "pentecost", { pentecostWeek: 7 });
    if (isEntryEgypt) return feast("entry_egypt", "عيد دخول السيد المسيح أرض مصر", "Entry of the Lord into Egypt", "entry_egypt", "lord_feast");
    if (isAnnunciation) return feast("annunciation", "عيد البشارة المجيد", "Feast of the Annunciation", "annunciation", "lord_feast");
    const week = Math.floor(dE / 7) + 1;
    return {
      id: `pentecost_w${week}`,
      nameAr: dE > 39 ? "من عيد الصعود إلى العنصرة" : `الخماسين المقدسة — الأسبوع ${week}`,
      nameEn: dE > 39 ? "Between Ascension and Pentecost" : `Holy Fifty Days — week ${week}`,
      occasion: dE > 39 ? "ascension_period" : "pentecost_period",
      season: "pentecost",
      tune: "joyful",
      isFeast: false,
      isLordFeast: false,
      isFastDay: false,
      pentecostWeek: week,
    };
  }

  // 2. Great Lent (Monday E-55 … Friday E-9).
  if (dE >= -55 && dE <= -9) {
    if (isAnnunciation) return feast("annunciation", "عيد البشارة المجيد", "Feast of the Annunciation", "annunciation", "lord_feast", { isFastDay: true, fastNameAr: "الصوم الكبير" });
    const week = Math.floor((dE + 55) / 7) + 1;
    const sunday = LENT_SUNDAYS[dE];
    return {
      id: sunday ? `great_lent_sunday_${(dE + 56) / 7}` : `great_lent_w${week}`,
      nameAr: sunday ? sunday[0] : dE === -9 ? "جمعة ختام الصوم الكبير" : week === 1 ? "أسبوع الاستعداد للصوم الكبير" : `الصوم الكبير المقدس — الأسبوع ${week}`,
      nameEn: sunday ? sunday[1] : week === 1 ? "Preparation week of Great Lent" : `Great Lent — week ${week}`,
      occasion: "great_lent",
      season: "great_lent",
      tune: "lent",
      isFeast: false,
      isLordFeast: false,
      isFastDay: true,
      fastNameAr: "الصوم الكبير",
      lentWeek: week,
    };
  }

  // 3. Fast of Nineveh (Jonah) and Jonah's Passover.
  if (dE >= -69 && dE <= -67) return { id: "jonah_fast", nameAr: "صوم نينوى (يونان)", nameEn: "Fast of Nineveh", occasion: "great_lent", season: "jonah", tune: "lent", isFeast: false, isLordFeast: false, isFastDay: true, fastNameAr: "صوم نينوى" };
  if (dE === -66) return { id: "jonah_passover", nameAr: "فصح يونان", nameEn: "Jonah's Passover", occasion: "annual", season: "jonah", tune: "joyful", isFeast: true, isLordFeast: false, isFastDay: false };

  // The 29th is festive inside the fasts of the Nativity and the Apostles too: the food fast stays, the abstinence is lifted.
  const monthly29 = (extra: Partial<Core> = {}) =>
    feast("monthly_29", "تذكار البشارة والميلاد والقيامة (29 من الشهر القبطي)", "Monthly commemoration (29th)", "monthly_29", "monthly_29", { isLordFeast: false, ...extra });

  // 4. Apostles' fast (Monday after Pentecost … 4 Abib) and feast (5 Abib).
  if (m === 11 && d === 5) return feast("apostles_feast", "عيد الرسل (استشهاد القديسين بطرس وبولس)", "Feast of the Apostles", "apostles_feast", "apostles", { isLordFeast: false });
  const apostlesEnd = copticJDN(gYear - 284, 11, 4); // the 4 Abib that falls in this Gregorian year
  if (dE >= 50 && jdn <= apostlesEnd && d === 29) return monthly29({ isFastDay: true, fastNameAr: "صوم الرسل", fishAllowed: true });
  if (dE >= 50 && jdn <= apostlesEnd) return { id: "apostles_fast", nameAr: "صوم الرسل", nameEn: "Fast of the Apostles", occasion: "apostles_fast", season: "apostles", tune: "annual", isFeast: false, isLordFeast: false, isFastDay: true, fastNameAr: "صوم الرسل", fishAllowed: true };

  // 5. Nativity cycle. Nativity is Julian 25 Dec (29 Kiahk, or 28 Kiahk in the year before a leap year).
  // The Nativity this date belongs to: 7 Jan of this year, or of next year for dates in Nov/Dec.
  const natThisCycle = jdn - nativityJDN(gYear) > 180 ? nativityJDN(gYear + 1) : nativityJDN(gYear);
  const natWeekday = (natThisCycle + 1) % 7; // JDN+1 mod 7 → 0 = Sunday
  const natParamounDays = natWeekday === 0 ? 2 : natWeekday === 1 ? 3 : 1;
  if (jdn === natThisCycle) return feast("nativity", "عيد الميلاد المجيد", "Feast of the Nativity", "nativity", "nativity");
  if (jdn < natThisCycle && jdn >= natThisCycle - natParamounDays)
    return { id: "nativity_paramoun", nameAr: "برمون عيد الميلاد", nameEn: "Paramoun of the Nativity", occasion: "nativity_paramoun", season: "nativity", tune: "annual", isFeast: false, isLordFeast: false, isFastDay: true, fastNameAr: "برمون الميلاد" };

  // Theophany: 11 Toba (+ paramoun 10 Toba, extended when the feast is on Sunday/Monday).
  if (m === 5 && d === 11) return feast("theophany", "عيد الغطاس المجيد", "Feast of the Theophany", "theophany", "theophany");
  if (m === 5 && d === 12) return feast("theophany_2", "ثاني يوم عيد الغطاس", "Second day of the Theophany", "theophany", "theophany", { isLordFeast: false });
  const theo = copticJDN(c.year, 5, 11);
  const theoWeekday = (theo + 1) % 7;
  const theoParamounDays = theoWeekday === 0 ? 2 : theoWeekday === 1 ? 3 : 1;
  if (jdn < theo && jdn >= theo - theoParamounDays)
    return { id: "theophany_paramoun", nameAr: "برمون عيد الغطاس", nameEn: "Paramoun of the Theophany", occasion: "theophany_paramoun", season: "theophany", tune: "annual", isFeast: false, isLordFeast: false, isFastDay: true, fastNameAr: "برمون الغطاس" };
  if (m === 5 && d === 6) return feast("circumcision", "عيد الختان", "Feast of the Circumcision", "circumcision", "nativity", { isLordFeast: false });
  if (m === 5 && d === 13) return feast("cana", "عيد عرس قانا الجليل", "Wedding at Cana", "cana", "theophany", { isLordFeast: false });
  if (jdn > natThisCycle && jdn < copticJDN(c.year, 5, 6))
    return { id: "nativity_octave", nameAr: "أيام عيد الميلاد (حتى الختان)", nameEn: "Days of the Nativity", occasion: "nativity_octave", season: "nativity", tune: "joyful", isFeast: false, isLordFeast: false, isFastDay: false };

  // 6. Other fixed Lord's feasts.
  if (m === 6 && d === 8) return feast("presentation", "عيد دخول السيد المسيح الهيكل", "Presentation of the Lord in the Temple", "presentation", "lord_feast", { isLordFeast: false });
  if (isAnnunciation) return feast("annunciation", "عيد البشارة المجيد", "Feast of the Annunciation", "annunciation", "lord_feast");
  if (isEntryEgypt) return feast("entry_egypt", "عيد دخول السيد المسيح أرض مصر", "Entry of the Lord into Egypt", "entry_egypt", "lord_feast", { isLordFeast: false });
  if (m === 12 && d === 13) return feast("transfiguration", "عيد التجلي", "Feast of the Transfiguration", "transfiguration", "lord_feast", { isLordFeast: false, isFastDay: true, fastNameAr: "صوم السيدة العذراء", fishAllowed: true });

  // 7. Nayrouz and the Cross.
  if (m === 1 && d === 1) return feast("nayrouz", "عيد النيروز (رأس السنة القبطية)", "Feast of El-Nayrouz", "nayrouz", "nayrouz", { isLordFeast: false });
  if (m === 1 && d <= 16) return { id: `nayrouz_day_${d}`, nameAr: `أيام النيروز (${d} توت)`, nameEn: `Days of El-Nayrouz (${d} Tout)`, occasion: "nayrouz", season: "nayrouz", tune: "joyful", isFeast: false, isLordFeast: false, isFastDay: false };
  if (m === 1 && d >= 17 && d <= 19) return feast(d === 17 ? "cross_feast" : `cross_feast_${d - 16}`, d === 17 ? "عيد الصليب المجيد" : `أيام عيد الصليب (${d} توت)`, "Feast of the Cross", "cross", "cross", { tune: "shaanine", isLordFeast: false });
  if (m === 7 && d === 10) return feast("cross_feast_baramhat", "تذكار ظهور الصليب المجيد", "Feast of the Cross (10 Baramhat)", "cross", "cross", { tune: "shaanine", isLordFeast: false });

  // 8. St. Mary: fast 1–15 Mesra, Assumption 16 Mesra.
  if (m === 12 && d === 16) return feast("assumption", "عيد صعود جسد السيدة العذراء", "Assumption of St. Mary", "st_mary", "st_mary", { isLordFeast: false });
  if (m === 12 && d <= 15) return { id: "st_mary_fast", nameAr: "صوم السيدة العذراء", nameEn: "Fast of St. Mary", occasion: "st_mary", season: "st_mary", tune: "annual", isFeast: false, isLordFeast: false, isFastDay: true, fastNameAr: "صوم السيدة العذراء", fishAllowed: true };

  // 9. Kiahk and the Nativity fast (16 Hator → paramoun).
  if (m === 4) return { id: "kiahk", nameAr: `شهر كيهك المبارك (${d} كيهك)`, nameEn: `Holy month of Kiahk (${d} Kiahk)`, occasion: "kiahk", season: "kiahk", tune: "kiahk", isFeast: false, isLordFeast: false, isFastDay: true, fastNameAr: "صوم الميلاد", fishAllowed: true };
  if (m === 3 && d === 29) return monthly29({ isFastDay: true, fastNameAr: "صوم الميلاد", fishAllowed: true });
  if (m === 3 && d >= 16) return { id: "advent", nameAr: "صوم الميلاد المجيد", nameEn: "Nativity Fast", occasion: "annual", season: "advent", tune: "annual", isFeast: false, isLordFeast: false, isFastDay: true, fastNameAr: "صوم الميلاد", fishAllowed: true };

  // 10. Monthly commemoration of the Annunciation, Nativity and Resurrection (29th, except Toba & Amshir).
  if (d === 29 && m !== 5 && m !== 6 && m !== 13) return monthly29();

  // 11. The Sunday before Great Lent has a service of its own (a fixed feast on that Sunday comes first).
  if (dE === -56) return { id: "rafaa_sunday", nameAr: "أحد الرفاع", nameEn: "Carnival Sunday (before Great Lent)", occasion: "great_lent", season: "annual", tune: "annual", isFeast: false, isLordFeast: false, isFastDay: false };

  return {
    id: weekday === 0 ? "annual_sunday" : "annual_weekday",
    nameAr: weekday === 0 ? "أحد من الطقس السنوي" : "يوم من الطقس السنوي",
    nameEn: weekday === 0 ? "Annual Sunday" : "Annual weekday",
    occasion: "annual",
    season: "annual",
    tune: "annual",
    isFeast: false,
    isLordFeast: false,
    isFastDay: false,
  };
}

/**
 * The Agpeya hours prayed before the Mass, as the parish's own Mass books link them (tested against the decks):
 * none on the nights of the Nativity and the Resurrection, the Third alone at Pentecost, the Third to Compline on the
 * weekdays of Great Lent and Nineveh, the Ninth on the other strict-fast weekdays.
 */
function hoursBeforeMass(core: Core, weekday: number, strict: boolean): AgpeyaHour[] {
  if (core.id === "nativity" || core.id === "easter") return [];
  if (core.id === "pentecost") return ["third"];
  if (!strict || core.occasion === "nayrouz" || weekday === 0 || weekday === 6) return ["third", "sixth"];
  if (core.occasion === "great_lent") return ["third", "sixth", "ninth", "vespers", "compline"];
  return ["third", "sixth", "ninth"];
}

/** Full liturgical description of a civil date. */
export function getLiturgicalDay(date: Date = egyptToday()): LiturgicalDay {
  const gYear = date.getFullYear();
  const jdn = gregorianToJDN(gYear, date.getMonth() + 1, date.getDate());
  const weekday = (jdn + 1) % 7;
  const coptic = getCopticDate(date);
  const core = resolveCore(jdn, weekday, coptic, gYear);
  const easter = copticEasterJDN(gYear);
  const dE = jdn - easter;

  // Wednesdays and Fridays are fast days outside the Fifty Days and the Nativity/Theophany feasts.
  const freeOfWeeklyFast = (dE >= 0 && dE <= 49) || ["nativity", "theophany", "theophany_2", "nativity_octave"].includes(core.id);
  const weeklyFast = (weekday === 3 || weekday === 5) && !freeOfWeeklyFast && !core.isLordFeast;
  const isFastDay = core.isFastDay || weeklyFast;
  const fishAllowed = isFastDay && !!core.fishAllowed && weekday !== 3 && weekday !== 5;
  // Strict-fast weekdays pray the 9th hour too; Saturdays and Sundays never do.
  const strict = isFastDay && weekday !== 0 && weekday !== 6 && !core.isFeast;

  return {
    ...core,
    isFastDay,
    fastNameAr: core.fastNameAr ?? (weeklyFast ? (weekday === 3 ? "صوم الأربعاء" : "صوم الجمعة") : undefined),
    fishAllowed,
    date: iso(jdn),
    weekday,
    coptic,
    annualVariant: annualVariantFor(coptic.month, coptic.day),
    agpeyaHours: hoursBeforeMass(core, weekday, strict),
    readings: weekday === 0 || core.isLordFeast ? "sunday" : "weekday",
    daysFromEaster: dE,
    easter: iso(easter),
  };
}

/**
 * Back-compat shape used by /api/readings and the calendar. `cMonth`/`cDay` are ignored: the Coptic
 * date is always derived from `gDate`, so a client cannot desynchronise the two.
 */
export function determineLiturgyDayContext(gDate: Date, _cMonth?: number, _cDay?: number) {
  void _cMonth;
  void _cDay;
  const day = getLiturgicalDay(gDate);
  return {
    id: day.id,
    nameAr: day.nameAr,
    nameEn: day.nameEn,
    season: day.season,
    tune: day.tune,
    isFeast: day.isFeast,
    isSunday: day.weekday === 0,
    dayOfWeek: day.weekday,
    lentWeek: day.lentWeek,
    pentecostWeek: day.pentecostWeek,
    occasion: day.occasion,
    isFastDay: day.isFastDay,
  };
}

/** Coptic date of a JDN (exposed for tests and the calendar). */
export function copticOfJDN(jdn: number) {
  const c = jdnToCoptic(jdn);
  return { ...c, monthNameAr: COPTIC_MONTHS[c.month - 1]?.nameAr ?? "" };
}
