// lib/lesson-season.ts — the season of the Church on the day of a lesson, in the words of the calendar page.
import { getLiturgicalDay } from "@/lib/coptic-liturgical-engine";
import { LITURGICAL_THEMES, themeKeyForDay } from "@/lib/liturgical-themes";

/** `iso`: YYYY-MM-DD, a day of the calendar (the engine reads local date parts). */
export function seasonOf(iso: string, locale: string): string {
  const [y, m, d] = iso.split("-").map(Number);
  const season = LITURGICAL_THEMES[themeKeyForDay(getLiturgicalDay(new Date(y, m - 1, d, 12)))];
  return locale === "en" ? season.nameEn : season.nameAr;
}
