// Cleans what people type or paste: Arabic-Indic digits, invisible characters, stray spaces.

/** ٤٨ / ۴۸ → 48. */
export function toLatinDigits(input: string): string {
  return input.replace(/[\u0660-\u0669]/g, (d) => String(d.charCodeAt(0) - 0x0660)).replace(/[\u06F0-\u06F9]/g, (d) => String(d.charCodeAt(0) - 0x06f0));
}

// Zero-width space, word joiner, BOM, soft hyphen and bidi controls. ZWJ / ZWNJ stay: emoji and some
// scripts need them.
const INVISIBLE = /[\u00AD\u061C\u200B\u200E\u200F\u202A-\u202E\u2060\u2066-\u2069\uFEFF]/g;
// Every other Unicode space (no-break, thin, ideographic…).
const ODD_SPACES = /[\u00A0\u1680\u2000-\u200A\u202F\u205F\u3000]/g;

/** Text pasted from Word, WhatsApp or a web page: same words, ordinary spaces and line breaks. */
export function normalizePastedText(input: string, { singleLine = false } = {}): string {
  const text = input
    .replace(INVISIBLE, "")
    .replace(ODD_SPACES, " ")
    .replace(/\r\n?|\u2028|\u2029/g, "\n")
    .replace(/[^\S\n]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n");
  return singleLine ? text.replace(/\s+/g, " ").trim() : text;
}

/** E-mail addresses are compared in lower case, without spaces or hidden characters. */
export function normalizeEmail(input: string): string {
  return input.replace(INVISIBLE, "").replace(/\s+/g, "").toLowerCase();
}

export const QUIZ_CODE_MAX = 10;

/** " ٤٨٥٨-٣٦٨١ " → "48583681": a join code however it was typed, dictated or pasted. */
export function normalizeQuizCode(input: string): string {
  return toLatinDigits(input).replace(/\D/g, "").slice(0, QUIZ_CODE_MAX);
}
