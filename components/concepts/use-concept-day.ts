"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import { useSearchParams } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import { useLiturgicalTheme } from "@/components/liturgical/LiturgicalThemeProvider";
import { HOURS } from "@/lib/agpeya-hours";
import { getCopticDate } from "@/lib/coptic-date";
import { pickDailyVerse, verseIn } from "@/lib/daily-verse";
import { periodAt, prayerNow, type Two } from "@/lib/design-concepts";
import { egyptToday } from "@/lib/egypt-date";
import { fetchWithTimeout } from "@/lib/fetch-timeout";
import { resolveKatameros, type KatamerosTable } from "@/lib/katameros/lectionary";
import { referenceLabel } from "@/lib/katameros/text";
import { SITE_SECTIONS } from "@/lib/site-sections";
import { pickQuote, quoteTurn } from "@/lib/fathers-quotes";
import { useFathersQuotes } from "@/lib/use-fathers-quotes";
import { useCairoDay, useDailyVersePool } from "@/lib/use-daily-verse";

const tick = (onChange: () => void) => {
  const id = setInterval(onChange, 20_000);
  return () => clearInterval(id);
};
const minuteNow = () => Math.floor(Date.now() / 60_000);

/** What the three ideas show, all of it real: the clock, the Coptic date, the season, the readings, the verse, the sections. */
export function useConceptDay() {
  const locale = useLocale();
  const ar = locale === "ar";
  const say = (x: Two) => (ar ? x.ar : x.en);
  const t = useTranslations("Home");
  useSyncExternalStore(tick, minuteNow, () => 0);
  const wanted = Number(useSearchParams().get("h") ?? NaN);
  const [picked, setHour] = useState<number | null>(Number.isInteger(wanted) && wanted >= 0 && wanted < 24 ? wanted : null);
  const now = new Date();
  const [hour, minute] = picked === null ? [now.getHours(), now.getMinutes()] : [picked, 0];
  const prayer = prayerNow(hour, minute);
  const hourName = (id: string) => t(`agpeyaHours.${id as "baker"}`).replace(/\s*\(.*\)\s*$/, "");

  const today = egyptToday();
  const coptic = getCopticDate(today);
  const { today: season, todayName, todayNameEn } = useLiturgicalTheme();
  const { pool } = useDailyVersePool();
  const day = useCairoDay();
  const verse = pool ? pickDailyVerse(pool, day) : null;

  const { quotes } = useFathersQuotes();

  const [table, setTable] = useState<KatamerosTable | null>(null);
  useEffect(() => {
    let live = true;
    void fetchWithTimeout("/data/katameros.json")
      .then((r) => (r.ok ? (r.json() as Promise<KatamerosTable>) : null))
      .then((v) => live && setTable(v))
      .catch(() => undefined);
    return () => void (live = false);
  }, []);
  const refs = table && resolveKatameros(table, today.getFullYear(), today.getMonth() + 1, today.getDate())?.refs;
  const label = (ref: string) => referenceLabel(ref, ar ? "ar" : "en");
  const readings = refs
    ? [
        ...(refs.v ? [{ name: ar ? "إنجيل عشية" : "Vespers Gospel", ref: label(refs.v[1]) }] : []),
        ...(refs.m ? [{ name: ar ? "إنجيل باكر" : "Matins Gospel", ref: label(refs.m[1]) }] : []),
        { name: ar ? "البولس" : "Pauline", ref: label(refs.l[0]) },
        { name: ar ? "الكاثوليكون" : "Catholic", ref: label(refs.l[1]) },
        { name: ar ? "الإبركسيس" : "Acts", ref: label(refs.l[2]) },
        { name: ar ? "إنجيل القداس" : "Liturgy Gospel", ref: label(refs.l[4]) },
      ]
    : [];

  return {
    ar,
    say,
    hour,
    minute,
    setHour,
    picked,
    period: periodAt(hour),
    prayer: { ...prayer, name: hourName(prayer.id), nextName: hourName(prayer.next) },
    hours: HOURS.map((h) => ({ ...h, name: hourName(h.id) })),
    coptic,
    date: today.toLocaleDateString(ar ? "ar-EG" : "en-GB", { weekday: "long", day: "numeric", month: "long" }),
    season: season ? (ar ? todayName || season.nameAr : todayNameEn || season.nameEn) : "",
    readings,
    verse: verse && { main: verseIn(verse, ar ? "ar" : "en")!, coptic: verseIn(verse, "cop") },
    quote: quotes ? pickQuote(quotes, Math.max(day * 2, quoteTurn())) : null,
    sections: SITE_SECTIONS.map((s) => ({ ...s, name: t(`sections.${s.key as "bible"}`) })),
  };
}
export type ConceptDay = ReturnType<typeof useConceptDay>;
