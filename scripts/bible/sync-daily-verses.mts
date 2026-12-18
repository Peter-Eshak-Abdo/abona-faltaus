// Gives every Verse of the Day the same verse in Arabic, English and Coptic.
//
//   node scripts/bible/sync-daily-verses.mts        (after scripts/import-daily-verses.mts and the Bible imports)
//
// English: the verses of the reference (english_bible.json). Coptic: the New Testament by number; the Old Testament
// by content (align-coptic.mjs), because the Coptic Bible numbers and divides its verses like the Septuagint.
// A verse whose Coptic did not survive, or only in pieces, leaves the rotation: nothing is ever made up. It moves to
// `retired`, where saved verses still find it.
//
// Writes public/data/daily-verses.json, data/daily-verses-coptic.json (what was retired and why) and
// supabase/migrations/20261218000000_daily_verses_trilingual.sql.
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { BOOK_BY_KEY, DB_NAME_TO_ABBREV } from "../../lib/bible-books-ar.ts";
import { ENGLISH_BOOK_NAMES } from "../../lib/bible-books-en.ts";
import { formatRef, type VerseRef } from "../../lib/daily-verse-import.ts";

const read = (f: string) => JSON.parse(fs.readFileSync(f, "utf8"));
type Entry = { id: string; ref: string; refs: VerseRef[]; text?: string; ar?: string };
const POOL = "public/data/daily-verses.json";

/** The spreadsheet names the wrong verses here; the text is that of these ones. */
const CORRECTED: Record<string, { id: string; refs: VerseRef[] }> = {
  "67-1-Peter:3:7": { id: "67-1-Peter:3:8", refs: [{ book: "67-1-Peter", chapter: 3, verses: [8, 9] }] },
};
/** Read one by one: what the Coptic manuscripts have here is another verse, or a part of this one only. */
const NOT_THE_SAME: Record<string, string> = {
  "26-sirach__deu:28:2": "one word survives",
  "26-sirach__deu:20:1": "second half missing",
  "26-sirach__deu:3:20": "second half missing",
  "26-sirach__deu:3:9": "beginning missing",
  "26-sirach__deu:6:13": "first half missing",
  "26-sirach__deu:6:7": "gaps in the manuscript",
  "26-sirach__deu:10:21": "only the first half is in the Greek and Coptic text",
  "26-sirach__deu:20:4": "the Vulgate, which the Arabic follows, has another verse here",
  "26-sirach__deu:2:21": "the Vulgate, which the Arabic follows, has another verse here",
  "18-judith__deu:4:12": "the Vulgate, which the Arabic follows, has another verse here",
  "18-judith__deu:13:21": "the Vulgate, which the Arabic follows, has another verse here",
  "22-Proverbs:19:1": "not in the Septuagint",
};

const english: Record<string, string[][]> = Object.fromEntries(read("public/bible-json/english_bible.json").books.map((b: { abbrev: string; chapters: string[][] }) => [b.abbrev, b.chapters]));
const copticIndex = read("public/bible-json/chunks/cop/index.json").books as Array<{ key: string; file: number }>;
const copticNames = new Map<string, { key: string; name: string }>();
for (const m of fs.readFileSync("lib/bible-utils.ts", "utf8").matchAll(/^ {2}"?(\w+)"?: \{ coptic: "([^"]+)", arabic: "[^"]+", abbrev: "(\w+)" \}/gm)) if (copticIndex.some((b) => b.key === m[1])) copticNames.set(m[3], { key: m[1], name: m[2] });
const copticBooks = new Map<string, Record<string, Record<string, { coptic: string; last?: number }>>>();
function copticByNumber(abbrev: string, r: VerseRef): string | null {
  const { key } = copticNames.get(abbrev)!;
  if (!copticBooks.has(key)) copticBooks.set(key, read(`public/bible-json/chunks/cop/${copticIndex.find((b) => b.key === key)!.file}.json`).chMap);
  const chapter = copticBooks.get(key)![r.chapter] ?? {};
  const parts = r.verses.map((v) => chapter[v]?.coptic);
  return parts.every(Boolean) ? parts.join(" ") : null;
}

const file = read(POOL) as { source: string; verses: Entry[]; retired?: Entry[] };
const entries = [...file.verses, ...(file.retired ?? []).filter((r) => !CORRECTED[r.id])].map((v) => {
  const fix = CORRECTED[v.id];
  const refs = fix?.refs ?? v.refs;
  return { id: fix?.id ?? v.id, oldId: fix ? v.id : null, ar: (v.ar ?? v.text)!, refs, ref: fix ? refs.map((r) => formatRef(r, (k) => BOOK_BY_KEY[k].short)).join("؛ ") : v.ref };
});

// The Old Testament passages, found by what they say.
const NEW_TESTAMENT = /^(4[7-9]|[5-7]\d)-/;
const wanted = entries.flatMap((v) => v.refs.map((r, i) => ({ id: v.id, i, book: DB_NAME_TO_ABBREV[r.book], chapter: r.chapter, verses: r.verses, nt: NEW_TESTAMENT.test(r.book) }))).filter((x) => !x.nt);
const tmp = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "daily-verses-")), "passages.json");
fs.writeFileSync(tmp, JSON.stringify(wanted));
execFileSync(process.execPath, ["--max-old-space-size=8000", "scripts/bible/align-coptic.mjs", `--passages=${tmp}`], { stdio: "inherit" });
const passages = new Map((read(tmp) as Array<{ id: string; i: number; text?: string; fit?: number; moved?: string }>).map((p) => [`${p.id}/${p.i}`, p]));
if (process.argv.includes("--show-moved")) for (const p of passages.values()) if (p.moved) console.log(p.id, "\n   was", p.moved, "\n   now", p.text);

// Editors' brackets around restored letters, the gap sign inside a word, and the Hebrew letters that number
// the verses of Lamentations are not part of the text.
const clean = (s: string) => s.replace(/[⟨⟩<>]/g, "").replace(/^\s*\S{2,5}\s+\.\s+(?=\S+\s+\S+)/, (m) => (/^(ⲁⲗⲉⲫ|ⲃⲏⲑ|ⲅⲓⲙⲉⲗ|ⲇⲉⲗⲉⲑ|ⲏ|ⲟⲩⲁⲩ|ⲍⲁⲓⲛ|ϩⲏⲑ|ⲏⲑ|ⲑⲏⲧ|ⲓⲱⲑ|ⲓⲱⲧ|ⲭⲁⲫ|ⲗⲁⲙⲉⲇ|ⲙⲏⲙ|ⲛⲟⲩⲛ)\s/.test(m.trim() + " ") ? "" : m)).replace(/\s+/g, " ").replace(/\s+([.:;,·])/g, "$1").replace(/[\s:;,.·]+$/, "").trim();
// Only Coptic letters, their marks and punctuation; a run of dots, a bracket or a question mark is a gap.
const WHOLE = /^[\u2c80-\u2cff\u03e2-\u03ef\u0300-\u036f\s.,:;·’-]+$/;

const place = (r: VerseRef, list: string) => `${r.chapter}:${list}`;
const ranges = (verses: number[]) => formatRef({ book: "", chapter: 0, verses }, () => "").replace(/^\s*0:\s*/, "").replace(/،\s*/g, ",");
const verses = [];
const retired = [];
const reasons: Array<{ id: string; ref: string; reason: string }> = [];
for (const v of entries) {
  const abbrevs = v.refs.map((r) => DB_NAME_TO_ABBREV[r.book]);
  const en = v.refs.map((r, i) => r.verses.map((n) => english[abbrevs[i]][r.chapter - 1]?.[n - 1]).map((t) => { if (!t) throw new Error(`${v.id}: no English`); return t; }).join(" ")).join(" ");
  const refEn = v.refs.map((r, i) => `${ENGLISH_BOOK_NAMES[abbrevs[i]]} ${place(r, ranges(r.verses))}`).join("; ");
  const parts = v.refs.map((r, i) => (NEW_TESTAMENT.test(r.book) ? copticByNumber(abbrevs[i], r) : (passages.get(`${v.id}/${i}`)?.text ?? null)));
  const coptic = parts.every(Boolean) ? clean(parts.join(" ")) : null;
  const reason = NOT_THE_SAME[v.id] ?? (!coptic ? "the Coptic text did not survive" : !WHOLE.test(coptic) || /\.\.|(^|\s)-/.test(coptic) ? "gaps in the manuscript" : null);
  const base = { id: v.id, ref: v.ref, refEn, refs: v.refs, ar: v.ar, en };
  if (v.oldId) retired.push({ ...base, id: v.oldId });
  if (reason || !coptic) {
    retired.push(base);
    reasons.push({ id: v.id, ref: refEn, reason: reason! });
  } else {
    const refCoptic = v.refs.map((r, i) => `${copticNames.get(abbrevs[i])!.name} ${place(r, ranges(r.verses))}`).join("; ");
    verses.push({ id: v.id, ref: v.ref, refEn, refCoptic, refs: v.refs, ar: v.ar, en, coptic });
  }
}
fs.writeFileSync(POOL, JSON.stringify({ version: 2, source: file.source, count: verses.length, verses, retired }) + "\n");
fs.writeFileSync("data/daily-verses-coptic.json", JSON.stringify({ inRotation: verses.length, retired: reasons }, null, 2) + "\n");

const q = (s: string) => `'${s.replace(/'/g, "''")}'`;
const sql = `-- Verse of the Day in three languages (generated by scripts/bible/sync-daily-verses.mts). Idempotent.
-- The app reads public/data/daily-verses.json; this table mirrors the same verses for SQL consumers.
ALTER TABLE public.daily_verses_pool
  ADD COLUMN IF NOT EXISTS ref_ar text, ADD COLUMN IF NOT EXISTS ref_en text, ADD COLUMN IF NOT EXISTS ref_coptic text,
  ADD COLUMN IF NOT EXISTS text_ar text, ADD COLUMN IF NOT EXISTS text_en text, ADD COLUMN IF NOT EXISTS text_coptic text;
CREATE UNIQUE INDEX IF NOT EXISTS daily_verses_pool_verse_id_key ON public.daily_verses_pool (verse_id);

WITH v (book_name, chapter_number, verse_number, ref_ar, ref_en, ref_coptic, text_ar, text_en, text_coptic) AS (VALUES
${verses.map((v) => `  (${q(v.refs[0].book)}, ${v.refs[0].chapter}, ${v.refs[0].verses[0]}, ${[v.ref, v.refEn, v.refCoptic, v.ar, v.en, v.coptic].map(q).join(", ")})`).join(",\n")}
)
INSERT INTO public.daily_verses_pool (verse_id, ref_ar, ref_en, ref_coptic, text_ar, text_en, text_coptic)
SELECT DISTINCT ON (b.id) b.id, v.ref_ar, v.ref_en, v.ref_coptic, v.text_ar, v.text_en, v.text_coptic
FROM v JOIN public.bible_verses b USING (book_name, chapter_number, verse_number)
ORDER BY b.id
ON CONFLICT (verse_id) DO UPDATE SET
  ref_ar = EXCLUDED.ref_ar, ref_en = EXCLUDED.ref_en, ref_coptic = EXCLUDED.ref_coptic,
  text_ar = EXCLUDED.text_ar, text_en = EXCLUDED.text_en, text_coptic = EXCLUDED.text_coptic;

-- Verses that left the rotation: their Coptic text did not survive whole.
DELETE FROM public.daily_verses_pool WHERE text_coptic IS NULL;
`;
fs.writeFileSync("supabase/migrations/20261218000000_daily_verses_trilingual.sql", sql);
console.log(`${verses.length} verses in Arabic, English and Coptic; ${reasons.length} retired`);
