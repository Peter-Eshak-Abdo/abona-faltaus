// lib/arabic-search.ts — Arabic text normalisation for search.
// Mirrors public.bible_normalize() in supabase/migrations/*bible_verses_read_only_and_search.sql
// so client-side, API-side and SQL-side matching agree.

/** Tashkeel (U+064B–U+0652), superscript alef (U+0670), tatweel (U+0640), Quranic marks. */
const DIACRITICS_RE = /[ً-ْٰـؐ-ؚۖ-ۭ]/g;

/**
 * Normalises Arabic for matching:
 *  - NFKC (folds presentation forms such as ﻻ → لا)
 *  - strips tashkeel / tatweel
 *  - أ إ آ ٱ → ا    ى → ي    ة → ه
 *  - Arabic-Indic and Persian digits → ASCII
 *  - collapses whitespace, lower-cases Latin
 */
export function normalizeArabicSearch(input: unknown): string {
  if (typeof input !== "string") return "";
  return input
    .normalize("NFKC")
    .replace(DIACRITICS_RE, "")
    .replace(/[أإآٱ]/g, "ا")
    .replace(/ى/g, "ي")
    .replace(/ة/g, "ه")
    .replace(/[٠-٩]/g, (d) => String("٠١٢٣٤٥٦٧٨٩".indexOf(d)))
    .replace(/[۰-۹]/g, (d) => String("۰۱۲۳۴۵۶۷۸۹".indexOf(d)))
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase();
}

/** Escapes LIKE/ILIKE wildcards (and the escape character) so user input matches literally. */
export function escapeLike(input: string): string {
  return input.replace(/[\\%_]/g, (c) => `\\${c}`);
}

/**
 * Escapes a value for use inside a PostgREST `.or()` / `.filter()` expression, where
 * `,` `(` `)` `.` `:` and `"` are structural. Wraps in double quotes and escapes `"` and `\`.
 */
export function quotePostgrestValue(input: string): string {
  return `"${input.replace(/[\\"]/g, (c) => `\\${c}`)}"`;
}
