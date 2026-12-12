// Grounding for the chat assistant (server only): keywords of the question, matching Bible verses from the
// bundled Arabic Bible, topic verses and fathers' sayings, and what today is in the Coptic calendar.
// Everything here is local and fast: the chat used to spend ~2 s on an unindexed ILIKE over the whole question
// (which never matched) before calling the model.
import fs from "fs";
import path from "path";
import { normalizeArabicSearch } from "@/lib/arabic-search";
import { bookNames } from "@/lib/books";
import { getLiturgicalDay } from "@/lib/coptic-liturgical-engine";

/** Function words and question words that say nothing about the topic. */
const STOPWORDS = new Set(
  (
    "ما ماذا من هو هي هل كيف لماذا لما متى اين اي ايه ايش في على علي عن الى الي من مع ان او ثم بين عند بعد قبل كل " +
    "هذا هذه ذلك تلك التي الذي الذين اللي انا انت نحن هم هو لي لك لنا له لها به بها فيه فيها منه منها " +
    "اشرح اعطني اعطيني اقترح عايز اريد ممكن معني معنى الفرق باختصار بالتفصيل خطوات عمليه عملية كلمه كلمة " +
    "يعني وما ولماذا وكيف الان دلوقتي اليوم نحن نصوم نعمل"
  ).split(/\s+/),
);

/** Up to `max` topic words of a question, normalized (no tashkeel / hamza variants), longest first. */
export function extractKeywords(text: string, max = 6): string[] {
  const words = normalizeArabicSearch(text)
    .split(/[^\p{L}\p{N}]+/u)
    .map((w) => w.replace(/^(وال|بال|فال|كال|لل|ال|و)(?=\p{L}{3,})/u, ""))
    .filter((w) => w.length >= 3 && !STOPWORDS.has(w));
  return [...new Set(words)].sort((a, b) => b.length - a.length).slice(0, max);
}

type IndexedVerse = { norm: string; text: string; ref: string };
let verseIndex: IndexedVerse[] | null = null;

function getVerseIndex(): IndexedVerse[] {
  if (verseIndex) return verseIndex;
  const file = path.join(process.cwd(), "public", "bible-json", "bible_fixed.json");
  type Book = { abbrev: string; chapters: Array<Array<{ verse: number; text: string; text_vocalized?: string }>> };
  const books = JSON.parse(fs.readFileSync(file, "utf8")) as Book[];
  const names = bookNames as Record<string, string>;
  verseIndex = books.flatMap((b) =>
    b.chapters.flatMap((ch, ci) =>
      ch.map((v) => ({
        norm: normalizeArabicSearch(v.text),
        text: v.text_vocalized || v.text,
        ref: `${names[b.abbrev] ?? b.abbrev} ${ci + 1}:${v.verse}`,
      })),
    ),
  );
  return verseIndex;
}

/** Verses containing the most keywords (at least two when there are several), in canonical order on ties. */
export function findVerses(keywords: string[], limit = 5): Array<{ text: string; ref: string }> {
  if (keywords.length === 0) return [];
  const need = Math.min(2, keywords.length);
  const scored: Array<{ v: IndexedVerse; score: number; i: number }> = [];
  getVerseIndex().forEach((v, i) => {
    let score = 0;
    for (const k of keywords) if (v.norm.includes(k)) score++;
    if (score >= need) scored.push({ v, score, i });
  });
  return scored
    .sort((a, b) => b.score - a.score || a.i - b.i)
    .slice(0, limit)
    .map(({ v }) => ({ text: v.text, ref: v.ref }));
}

/** Items whose fields (normalized) contain any keyword. */
export function matchByKeywords<T>(items: readonly T[], fields: (item: T) => string[], keywords: string[], limit: number): T[] {
  if (keywords.length === 0) return [];
  return items.filter((item) => fields(item).some((f) => keywords.some((k) => normalizeArabicSearch(f).includes(k)))).slice(0, limit);
}

/** One paragraph telling the model what today is (Cairo time), so "what fast are we in?" gets today's answer. */
export function todayInTheChurch(now: Date = new Date()): string {
  const cairo = new Date(now.toLocaleString("en-US", { timeZone: "Africa/Cairo" }));
  const day = getLiturgicalDay(new Date(cairo.getFullYear(), cairo.getMonth(), cairo.getDate()));
  const civil = new Intl.DateTimeFormat("ar-EG", { weekday: "long", day: "numeric", month: "long", year: "numeric", timeZone: "Africa/Cairo" }).format(now);
  const fast = day.isFastDay ? `يوم صوم (${day.fastNameAr ?? "صوم"})${day.fishAllowed ? "، يُسمح فيه بالسمك" : "، بلا سمك"}` : "ليس يوم صوم";
  return `اليوم ${civil}، الموافق ${day.coptic.day} ${day.coptic.monthNameAr} ${day.coptic.year} للشهداء. المناسبة الكنسية: ${day.nameAr}. ${fast}. عيد القيامة هذا العام: ${day.easter}.`;
}
