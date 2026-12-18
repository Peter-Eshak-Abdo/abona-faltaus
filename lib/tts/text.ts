// Text preparation for reverent Arabic text-to-speech (server: /api/tts; client: chunking + cache keys).
// Pure functions, no imports, so they run in the route, the browser and Jest.

export const TTS_MAX_CHARS = 1200; // one request
export const TTS_CHUNK_CHARS = 450; // one client chunk: short enough to start fast, long enough to flow
export const TTS_FIRST_CHARS = 170; // the first chunk: about 12 seconds of speech, ready in 3 to 4
export const TTS_MAX_TOTAL = 20_000; // one "Listen" (a full reading); longer text is cut at a sentence

const INVISIBLE = /[​-‏‪-‮⁠-⁩﻿­ـ]/g;
const EMOJI = /[\p{Extended_Pictographic}\u{1F1E6}-\u{1F1FF}️⃣]/gu;

/** Cuts <tag>…</tag> blocks with their content. A plain scan: a lazy regex is quadratic on many unclosed tags. */
function dropBlocks(input: string, tag: string): string {
  const lower = input.toLowerCase();
  let out = "";
  let from = 0;
  for (;;) {
    const open = lower.indexOf(`<${tag}`, from);
    const close = open < 0 ? -1 : lower.indexOf(`</${tag}>`, open);
    if (close < 0) return out + input.slice(from);
    out += `${input.slice(from, open)} `;
    from = close + tag.length + 3;
  }
}

/** Decoded in one pass: "&amp;lt;" is the text "&lt;", not "<". */
const ENTITIES: Record<string, string> = { "&amp;": "&", "&lt;": "<", "&gt;": ">", "&quot;": '"', "&apos;": "'", "&#39;": "'" };

/** Removes HTML tags/entities and Markdown syntax, keeping the words (and the تشكيل). */
export function stripMarkup(input: string): string {
  // Every repetition below is bounded, so hostile text cannot make a pattern rescan the whole input.
  return dropBlocks(dropBlocks(input ?? "", "script"), "style")
    .replace(/<br\s{0,9}\/?>|<\/(p|div|li|h[1-6])>/gi, ". ")
    .replace(/<[^<>]{0,2000}>/g, " ")
    .replace(/&nbsp;/g, " ")
    .replace(/&(?:amp|lt|gt|quot|apos|#39);/g, (entity) => ENTITIES[entity])
    .replace(/```[^`]{0,5000}```/g, " ")
    .replace(/`([^`]{0,1000})`/g, "$1")
    .replace(/!\[[^[\]]{0,500}\]\([^()]{0,1000}\)/g, " ")
    .replace(/\[([^[\]]{1,500})\]\([^()]{0,1000}\)/g, "$1")
    .replace(/^\s{0,3}(#{1,6}|>|[-*+]|\d+[.)])\s+/gm, "")
    .replace(/(\*\*|__|\*|_|~~)(?=\S)([\s\S]{0,500}?\S)\1/g, "$2")
    .replace(/https?:\/\/\S+/g, " ");
}

function asciiDigits(s: string): string {
  return s.replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660)).replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 0x06f0));
}

/**
 * Speech-ready plain text: markup, emoji and invisible characters removed, digits unified, Latin
 * punctuation turned Arabic, Bible references read as words ("يو 3: 16" → "يو، الأصحاح 3، الآية 16"),
 * bracketed verse numbers inside a passage dropped, tashkeel kept.
 */
export function prepareTtsText(input: string, lang: TtsLang = "ar"): string {
  let s = stripMarkup(input).normalize("NFC").replace(INVISIBLE, "").replace(EMOJI, " ");
  s = asciiDigits(s).replace(/\s+/g, " ");
  if (lang === "en") return prepareEnglish(s);
  // "(3: 16)" / "3:16-18" after a book name → spoken chapter and verse.
  s = s.replace(/(?<!\d)(\d{1,3}) ?[:：] ?(\d{1,3})(?: ?[-–] ?(\d{1,3}))?/g, (_, c, v, e) =>
    e ? `، الأصحاح ${c}، الآيات من ${v} إلى ${e}` : `، الأصحاح ${c}، الآية ${v}`,
  );
  // Verse numbers inside a passage: "(12)" or "[12]" or a number glued to the start of a verse.
  s = s.replace(/[([{] ?\d{1,3} ?[)\]}]/g, " ").replace(/(^|[.؛:] ?)\d{1,3} (?=[ء-ي])/g, "$1");
  s = s.replace(/[()[\]{}«»"“”*_#|\\/<>=~^]/g, " ");
  s = s.replace(/,/g, "،").replace(/;/g, "؛").replace(/\?/g, "؟");
  s = s.replace(/([.،؛؟!:])\1+/g, "$1").replace(/\.{2,}|…/g, ".");
  return s.replace(/\s+/g, " ").replace(/ ([.،؛؟!:])/g, "$1").trim();
}

/** The same for English text: "John 3:16-18" → "John, chapter 3, verses 16 to 18". */
function prepareEnglish(text: string): string {
  return text
    .replace(/(?<!\d)(\d{1,3}) ?: ?(\d{1,3})(?: ?[-–] ?(\d{1,3}))?/g, (_, c, v, e) => (e ? `, chapter ${c}, verses ${v} to ${e}` : `, chapter ${c}, verse ${v}`))
    .replace(/[([{] ?\d{1,3} ?[)\]}]/g, " ")
    .replace(/[()[\]{}«»"“”*_#|\\/<>=~^]/g, " ")
    .replace(/،/g, ",")
    .replace(/؛/g, ";")
    .replace(/؟/g, "?")
    .replace(/([.,;?!:])\1+/g, "$1")
    .replace(/…/g, ".")
    .replace(/\s+/g, " ")
    .replace(/ ([.,;?!:])/g, "$1")
    .trim();
}

/** True when there is something to say (punctuation, symbols or whitespace alone are not). */
export function hasSpeakableText(s: string): boolean {
  return /[\p{L}\p{N}]/u.test(s);
}

/** Escapes text for SSML (the Edge voice service parses the input as XML). */
export function escapeSsml(s: string): string {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&apos;");
}

/** Escaped SSML body with calm pauses: a longer rest after a sentence, a short one after a comma. */
export function toReverentSsml(prepared: string): string {
  return escapeSsml(prepared)
    .replace(/([.؟?!])\s*/g, '$1<break time="550ms"/> ')
    .replace(/([؛:]|(?<!&[a-z]{2,4});)\s*/g, '$1<break time="400ms"/> ')
    .replace(/([،,])\s*/g, '$1<break time="200ms"/> ')
    .trim();
}

/**
 * Splits text into chunks of at most `max` characters, preferring sentence ends, then clause
 * punctuation, then spaces; a single unbroken run longer than `max` is cut hard (never loops).
 */
export function chunkTtsText(text: string, max = TTS_CHUNK_CHARS): string[] {
  const out: string[] = [];
  let rest = text.trim();
  while (rest.length > max) {
    const window = rest.slice(0, max + 1);
    let cut = -1;
    for (const re of [/[.؟?!](?=\s|$)/g, /[؛;:،,](?=\s|$)/g, /\s/g]) {
      let m: RegExpExecArray | null;
      let last = -1;
      while ((m = re.exec(window))) if (m.index >= max * 0.4) last = m.index + 1;
      if (last > 0) {
        cut = last;
        break;
      }
    }
    if (cut <= 0) cut = max;
    out.push(rest.slice(0, cut).trim());
    rest = rest.slice(cut).trim();
  }
  if (rest) out.push(rest);
  return out.filter(Boolean);
}

/** For the player: a short first chunk so the voice starts soon, then longer ones fetched while it reads. */
export function listeningChunks(text: string): string[] {
  const [first = "", ...more] = chunkTtsText(text, TTS_FIRST_CHARS);
  return first ? [first, ...chunkTtsText(more.join(" "))] : [];
}

/** Cuts a very long text at the last sentence end before `max`. */
export function capTtsText(text: string, max = TTS_MAX_TOTAL): string {
  if (text.length <= max) return text;
  const head = text.slice(0, max);
  const end = Math.max(head.lastIndexOf("."), head.lastIndexOf("؟"), head.lastIndexOf("!"));
  return end > max * 0.5 ? head.slice(0, end + 1) : head;
}

/** Stable short hash (FNV-1a, 32-bit hex) for cache keys. */
export function ttsHash(s: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return (h >>> 0).toString(16).padStart(8, "0");
}

export const TTS_VOICES = ["ar-EG-ShakirNeural", "ar-EG-SalmaNeural"] as const;
export type TtsVoice = (typeof TTS_VOICES)[number];
export const TTS_SPEEDS = [0.75, 0.9, 1, 1.15, 1.25] as const;
export const TTS_DEFAULT_SPEED = 0.9;
export type TtsLang = "ar" | "en";
