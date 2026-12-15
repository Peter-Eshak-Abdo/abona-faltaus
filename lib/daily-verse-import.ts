// Cleaning, reference parsing and de-duplication for the Verse of the Day pool
// (`assets/random.xls` → `public/data/daily-verses.json`, see scripts/import-daily-verses.mts).
// Pure functions with type-only imports, so type-stripped Node and Jest both run them.
import type { ArabicBook } from "./bible-books-ar";

/** Arabic-Indic and Eastern Arabic-Indic digits → ASCII (٤٨ → 48, ۴۸ → 48). */
export function toAsciiDigits(s: string): string {
  return s.replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660)).replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 0x06f0));
}

// Bidi marks, zero-width characters, BOM, soft hyphen, tatweel.
const INVISIBLE = /[​-‏‪-‮⁠-⁩﻿­ـ]/g;
const MARKS = "\\u064B-\\u065F\\u0670";

/**
 * Cleans one spreadsheet cell of verse text while keeping its تشكيل (needed for reading aloud):
 * invisible characters and tatweel removed, every kind of space collapsed, surrounding quotes
 * stripped, Latin punctuation between Arabic words turned into Arabic punctuation, spacing around
 * punctuation fixed, and stray or doubled diacritics dropped.
 */
export function cleanVerseText(raw: string): string {
  let s = (raw ?? "").normalize("NFC").replace(INVISIBLE, "");
  s = s.replace(/[\s  -   　]+/g, " ").trim();
  s = s.replace(/^["“”«»'‘’„]+|["“”«»'‘’„]+$/g, "").trim();
  s = s.replace(/[“”«»„]/g, '"');
  s = s.replace(/,/g, "،").replace(/;/g, "؛").replace(/\?/g, "؟");
  // A diacritic must follow a letter: drop marks that start a word or follow punctuation/space.
  s = s.replace(new RegExp(`(^|[\\s،؛.؟!:"(])[${MARKS}]+`, "g"), "$1");
  // The same mark twice in a row is a typing slip.
  s = s.replace(new RegExp(`([${MARKS}])\\1+`, "g"), "$1");
  s = s.replace(/\s+([،؛.؟!:])/g, "$1");
  s = s.replace(/([،؛؟!])(?=[^\s\d"')\]])/g, "$1 ");
  s = s.replace(/\.(?=[ء-ي])/g, ". ");
  s = s.replace(/([.،؛]){2,}/g, (m) => (m.startsWith(".") && m.length >= 3 ? "…" : m[0]));
  return s.replace(/\s{2,}/g, " ").trim();
}

/** Comparison form: no diacritics, unified letter variants, letters and digits only. */
export function normalizeForDedupe(s: string): string {
  return toAsciiDigits(cleanVerseText(s))
    .replace(new RegExp(`[${MARKS}\\u06D6-\\u06ED]`, "g"), "")
    .replace(/[أإآٱ]/g, "ا")
    .replace(/ى/g, "ي")
    .replace(/ة/g, "ه")
    .replace(/ؤ/g, "و")
    .replace(/ئ/g, "ي")
    .replace(/[^ء-ي0-9a-z\s]/gi, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function tokenSimilarity(a: string, b: string): number {
  const A = new Set(normalizeForDedupe(a).split(" ").filter(Boolean));
  const B = new Set(normalizeForDedupe(b).split(" ").filter(Boolean));
  if (A.size === 0 || B.size === 0) return 0;
  let inter = 0;
  for (const t of A) if (B.has(t)) inter++;
  return inter / Math.min(A.size, B.size);
}

export interface VerseRef {
  book: string;
  chapter: number;
  verses: number[];
}

export type FindBook = (token: string) => ArabicBook | null;

/** "5: 22، 23" / "3-5" / "7" → [22, 23] / [3, 4, 5] / [7] (ranges capped at 30 verses). */
export function parseVerseList(spec: string): number[] | null {
  const out: number[] = [];
  for (const part of toAsciiDigits(spec).split(/\s*[،,]\s*/)) {
    const m = part.trim().match(/^(\d+)(?:\s*[-–—]\s*(\d+))?$/);
    if (!m) return null;
    const a = Number(m[1]);
    const b = m[2] ? Number(m[2]) : a;
    if (a < 1 || b < a || b - a > 30) return null;
    for (let v = a; v <= b; v++) out.push(v);
  }
  return out.length ? out : null;
}

/**
 * Parses a reference like "(1كو 13: 4، 5؛ يو 3: 16)". A bare number after "؛" ("مت 25: 21؛ 23")
 * continues the previous book and chapter. Returns null when the first reference cannot be read;
 * later parts that cannot be read are skipped.
 */
export function parseReference(raw: string, findBook: FindBook): VerseRef[] | null {
  const refs: VerseRef[] = [];
  const parts = toAsciiDigits(raw.replace(INVISIBLE, ""))
    .replace(/^[\s(]+|[\s)]+$/g, "")
    .split(/\s*[؛;]\s*/);
  for (const [i, part] of parts.entries()) {
    const m = part.trim().match(/^((?:[123]\s*)?[^\d:：]+?)\s*(\d+)\s*[:：]\s*(.+)$/);
    if (m) {
      const book = findBook(m[1]);
      const verses = parseVerseList(m[3]);
      if (book && verses) {
        refs.push({ book: book.key, chapter: Number(m[2]), verses });
        continue;
      }
    } else if (refs.length && /^[\d\s،,\-–]+$/.test(part)) {
      const verses = parseVerseList(part);
      if (verses) {
        refs.push({ ...refs[refs.length - 1], verses });
        continue;
      }
    }
    if (i === 0) return null;
  }
  return refs.length ? refs : null;
}

/** Splits a cell into verse text and its trailing "(reference)". */
export function splitCell(cell: unknown): { text: string; ref: string } | null {
  const s = String(cell ?? "").replace(INVISIBLE, "").trim();
  const m = s.match(/^([\s\S]*?)\s*\(([^()]*\d[^()]*)\)\s*\.?\s*$/);
  if (!m) return null;
  return { text: m[1], ref: m[2] };
}

export interface DailyVerseEntry {
  id: string;
  text: string;
  /** Display reference, e.g. "يوحنا 3: 16". */
  ref: string;
  refs: VerseRef[];
}

export function formatRef(r: VerseRef, shortName: (key: string) => string): string {
  const v = r.verses;
  const contiguous = v.every((x, i) => i === 0 || x === v[i - 1] + 1);
  const verses = v.length === 1 ? `${v[0]}` : contiguous ? `${v[0]}-${v[v.length - 1]}` : v.join("، ");
  return `${shortName(r.book)} ${r.chapter}: ${verses}`;
}

/** Stable id from the first reference: "50-John:3:16". */
export function entryId(r: VerseRef): string {
  return `${r.book}:${r.chapter}:${r.verses[0]}`;
}

export interface DedupeResult<T> {
  kept: T[];
  exact: number;
  near: number;
  /** Every dropped item with the item that was kept in its place. */
  dropped: Array<{ item: T; keptAs: T; kind: "exact" | "near" }>;
}

/**
 * Removes exact duplicates (same cleaned text) and near-duplicates: the same first verse, or
 * texts whose words overlap ≥ 85 % (one contains the other with small wording differences).
 * The longer text of a pair is kept, in the position of the first one.
 */
export function dedupeVerses<T extends { text: string; refs: VerseRef[] }>(items: T[], seen: T[] = []): DedupeResult<T> {
  const kept: T[] = [];
  let exact = 0;
  let near = 0;
  const dropped: DedupeResult<T>["dropped"] = [];
  const exactSet = new Set(seen.map((s) => normalizeForDedupe(s.text)));
  const byVerse = new Map<string, number>();
  const all = [...seen];
  for (const item of items) {
    const norm = normalizeForDedupe(item.text);
    if (!norm) continue;
    if (exactSet.has(norm)) {
      exact++;
      const keptAs = [...kept, ...all].find((k) => normalizeForDedupe(k.text) === norm) ?? item;
      dropped.push({ item, keptAs, kind: "exact" });
      continue;
    }
    const key = entryId(item.refs[0]);
    const sameVerse = byVerse.get(key);
    const similar = sameVerse ?? kept.findIndex((k) => tokenSimilarity(k.text, item.text) >= 0.85);
    const seenSimilar = all.some((s) => entryId(s.refs[0]) === key || tokenSimilarity(s.text, item.text) >= 0.85);
    if (similar !== undefined && similar >= 0) {
      near++;
      const longer = normalizeForDedupe(item.text).length > normalizeForDedupe(kept[similar].text).length;
      dropped.push(longer ? { item: kept[similar], keptAs: item, kind: "near" } : { item, keptAs: kept[similar], kind: "near" });
      if (longer) kept[similar] = item;
      exactSet.add(norm);
      continue;
    }
    if (seenSimilar) {
      near++;
      const keptAs = all.find((s) => entryId(s.refs[0]) === key || tokenSimilarity(s.text, item.text) >= 0.85) ?? item;
      dropped.push({ item, keptAs, kind: "near" });
      continue;
    }
    exactSet.add(norm);
    byVerse.set(key, kept.length);
    kept.push(item);
  }
  return { kept, exact, near, dropped };
}
