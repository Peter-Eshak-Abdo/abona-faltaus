// The languages a text can be read in, side by side. Shared by the Agpeya and the hymns.
import { copticToArabic } from "@/lib/coptic-arabic";

export const TEXT_LANGS = ["ar", "cop", "copAr", "en"] as const;
export type TextLang = (typeof TEXT_LANGS)[number];

export interface ParallelRow {
  n?: number | string;
  ar?: string | null;
  en?: string | null;
  cop?: string | null;
  /** Coptic in Arabic letters, when somebody wrote it by hand; otherwise it is made by rule. */
  copAr?: string | null;
  /** An answer of the people, printed differently. */
  answer?: boolean;
}

export const defaultLangs = (locale: string): TextLang[] => (locale === "en" ? ["en"] : locale === "cop" ? ["cop", "ar"] : ["ar"]);

/** Never empty, in the fixed order, without unknown values (the list comes from localStorage). */
export function cleanLangs(value: unknown, fallback: TextLang[]): TextLang[] {
  const list = TEXT_LANGS.filter((l) => Array.isArray(value) && value.includes(l));
  return list.length ? list : fallback;
}

export function toggleLang(list: TextLang[], lang: TextLang): TextLang[] {
  const next = list.includes(lang) ? list.filter((l) => l !== lang) : [...list, lang];
  return next.length ? TEXT_LANGS.filter((l) => next.includes(l)) : list;
}

export function textOf(row: ParallelRow, lang: TextLang): string | null {
  if (lang === "copAr") return row.copAr || (row.cop ? copticToArabic(row.cop) : null);
  return row[lang] || null;
}

export const plainText = (rows: ParallelRow[], lang: TextLang) => rows.map((r) => textOf(r, lang)).filter(Boolean).join("\n");
