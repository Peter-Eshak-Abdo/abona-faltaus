// lib/coptic-legacy.ts — convert text typed in legacy "ASCII-mapped" Coptic fonts to Unicode Coptic.
//
// Church PowerPoint decks (e.g. St. Mary Elnozha) type Coptic with Latin keys and render it with a
// font whose Latin glyphs *look* Coptic: "Doxa Patri ke Uiw" is Ⲇⲟⲝⲁ Ⲡⲁⲧⲣⲓ ⲕⲉ Ⲩⲓⲱ in "CS New
// Athanasius". Without the font the reader sees Latin gibberish, screen readers read gibberish, and
// search cannot match. Two keyboard layouts exist:
//   * "CS" (Coptic Standard): CS New Athanasius, CS Avva Shenouda, CS Copt, …
//   * the older layout of Athanasius / Avva_Marcos / Abraam / Avva Shenouda (non-CS)
//   * a "digits" layout (0 ⲑ, 2 ϣ, 3 ⲏ, 4 ϥ, 5 ϯ, 7 ⲝ, @ Ϣ, q ϧ, h ϩ, g ϫ, j ⲅ, s ϭ, v ⲩ, f ⲫ, u ⳪),
//     found in older hymn texts
// All mark the jinkim (`) and overline (=) *before* the letter; Unicode puts the combining mark after.

export type LegacyCopticLayout = "cs" | "old" | "digits";

const GRAVE = "̀"; // jinkim
const OVERLINE = "̅";
const PRE_GRAVE = ""; // private-use sentinels, resolved after the runs of a line are joined
const PRE_OVERLINE = "";

const COMMON: Record<string, string> = {
  a: "ⲁ", b: "ⲃ", g: "ⲅ", d: "ⲇ", e: "ⲉ", z: "ⲍ", i: "ⲓ", k: "ⲕ", l: "ⲗ", m: "ⲙ", n: "ⲛ",
  o: "ⲟ", p: "ⲡ", r: "ⲣ", c: "ⲥ", t: "ⲧ", u: "ⲩ", v: "ⲫ", w: "ⲱ", f: "ϥ", j: "ϫ",
  A: "Ⲁ", B: "Ⲃ", G: "Ⲅ", D: "Ⲇ", E: "Ⲉ", Z: "Ⲍ", I: "Ⲓ", K: "Ⲕ", L: "Ⲗ", M: "Ⲙ", N: "Ⲛ",
  O: "Ⲟ", P: "Ⲡ", R: "Ⲣ", C: "Ⲥ", T: "Ⲧ", U: "Ⲩ", V: "Ⲫ", W: "Ⲱ", F: "Ϥ", J: "Ϫ",
  "`": PRE_GRAVE,
};

const CS_MAP: Record<string, string> = {
  ...COMMON,
  y: "ⲏ", Y: "Ⲏ", ";": "ⲑ", ":": "Ⲑ", x: "ⲝ", X: "Ⲝ", ",": "ⲭ", "<": "Ⲭ", "'": "ⲯ", '"': "Ⲯ",
  s: "ϣ", S: "Ϣ", q: "ϧ", Q: "Ϧ", h: "ϩ", H: "Ϩ", "[": "ϭ", "{": "Ϭ", "]": "ϯ", "}": "Ϯ",
  "6": "ⲋ", "3": "Ⲏ", "=": PRE_OVERLINE, "@": ":", "~": PRE_OVERLINE,
};

const OLD_MAP: Record<string, string> = {
  ...COMMON,
  h: "ⲏ", H: "Ⲏ", q: "ⲑ", Q: "Ⲑ", "[": "ⲝ", "{": "Ⲝ", x: "ⲭ", X: "Ⲭ", y: "ⲯ", Y: "Ⲯ",
  "]": "ϣ", "}": "Ϣ", "'": "ϧ", '"': "Ϧ", "\\": "ϩ", "|": "Ϩ", s: "ϭ", S: "Ϭ", ";": "ϯ", ":": "Ϯ",
  "~": PRE_GRAVE, "?": OVERLINE, "/": OVERLINE, ">": ":", "_": "⳪", "6": "ⲋ",
};

const DIGITS_MAP: Record<string, string> = {
  a: "ⲁ", b: "ⲃ", j: "ⲅ", d: "ⲇ", e: "ⲉ", z: "ⲍ", "3": "ⲏ", "0": "ⲑ", i: "ⲓ", k: "ⲕ", l: "ⲗ", m: "ⲙ",
  n: "ⲛ", "7": "ⲝ", o: "ⲟ", p: "ⲡ", r: "ⲣ", c: "ⲥ", t: "ⲧ", v: "ⲩ", f: "ⲫ", x: "ⲭ", y: "ⲯ", w: "ⲱ",
  "2": "ϣ", "4": "ϥ", q: "ϧ", h: "ϩ", g: "ϫ", s: "ϭ", "5": "ϯ", u: "⳪",
  A: "Ⲁ", B: "Ⲃ", J: "Ⲅ", D: "Ⲇ", E: "Ⲉ", Z: "Ⲍ", I: "Ⲓ", K: "Ⲕ", L: "Ⲗ", M: "Ⲙ", N: "Ⲛ", O: "Ⲟ",
  P: "Ⲡ", R: "Ⲣ", C: "Ⲥ", T: "Ⲧ", V: "Ⲩ", F: "Ⲫ", X: "Ⲭ", Y: "Ⲯ", W: "Ⲱ", "@": "Ϣ", Q: "Ϧ",
  H: "Ϩ", G: "Ϫ", S: "Ϭ", "`": PRE_GRAVE, "=": PRE_OVERLINE,
};

const MAPS: Record<LegacyCopticLayout, Record<string, string>> = { cs: CS_MAP, old: OLD_MAP, digits: DIGITS_MAP };

const CS_FONT = /^CS[ _]/i;
const OLD_FONT = /athanasius|avva|abraam|shenouda|marcos|coptic|kyrillos|bohairic/i;

/** Which legacy layout a font uses, or null when the font is not a legacy Coptic font. */
export function legacyLayoutForFont(fontName: string | undefined | null): LegacyCopticLayout | null {
  if (!fontName) return null;
  if (CS_FONT.test(fontName)) return "cs";
  if (OLD_FONT.test(fontName)) return "old";
  return null;
}

/** Map one run of legacy text (marks stay as sentinels until {@link finalizeLegacyCoptic}). */
export function mapLegacyRun(text: string, layout: LegacyCopticLayout): string {
  const map = MAPS[layout];
  let out = "";
  for (const ch of text) out += map[ch] ?? ch;
  return out;
}

/** Moves pre-letter mark sentinels after the letter they belong to and normalises to NFC. */
export function finalizeLegacyCoptic(text: string): string {
  let out = "";
  let pending = "";
  for (const ch of text) {
    if (ch === PRE_GRAVE) pending += GRAVE;
    else if (ch === PRE_OVERLINE) pending += OVERLINE;
    else if (pending && /\s/.test(ch)) out += ch; // mark before a space: keep it for the next letter
    else {
      out += ch + pending;
      pending = "";
    }
  }
  return out.replace(/[ \t]{2,}/g, " ").normalize("NFC");
}

/** Convert a whole string typed in one legacy font layout. */
export function legacyCopticToUnicode(text: string, layout: LegacyCopticLayout = "cs"): string {
  return finalizeLegacyCoptic(mapLegacyRun(text, layout));
}

const COPTIC_RANGE = /[Ⲁ-⳿Ϣ-ϯ]/;
const LATIN_WORD = /[A-Za-z]/;

/**
 * True when a string that is supposed to be Coptic is really legacy-encoded Latin text
 * (has Latin letters, no Coptic code points, and the legacy marks/abbreviations of those fonts).
 */
export function looksLikeLegacyCoptic(text: string | undefined | null): boolean {
  if (!text || COPTIC_RANGE.test(text) || !LATIN_WORD.test(text)) return false;
  // Typical legacy signals: jinkim/overline keys, ϯ/ϣ keys, and Coptic-only words in Latin letters.
  return /[`=@\]\[;]/.test(text) || /\b(?:ouoh|nem|qen|pi|ni|ny|nte|`n|je|ebol|amyn|allylouia)\b/i.test(text);
}

/** Guesses the layout of a legacy string whose font is unknown: letter-digits mean the "digits" layout. */
export function guessLegacyLayout(text: string): LegacyCopticLayout {
  return /[a-z][02-57]|[02-57][a-z]/i.test(text) && !/[\]\[;]/.test(text) ? "digits" : "cs";
}

/** Use for data that may still contain legacy-encoded Coptic: converts it, leaves Unicode untouched. */
export function ensureUnicodeCoptic(text: string | undefined | null, layout?: LegacyCopticLayout): string {
  if (!text) return "";
  return looksLikeLegacyCoptic(text) ? legacyCopticToUnicode(text, layout ?? guessLegacyLayout(text)) : text;
}
