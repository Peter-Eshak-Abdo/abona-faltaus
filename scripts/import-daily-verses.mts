// Builds the Verse of the Day pool from assets/random.xls.
//
//   NEXT_PUBLIC_SUPABASE_URL=… NEXT_PUBLIC_SUPABASE_ANON_KEY=… node scripts/import-daily-verses.mts
//
// 1. Reads every cell of the first sheet, splits "verse text (reference)", cleans the text (keeps
//    تشكيل) and parses the reference ("1كو 13: 4، 5؛ يو 3: 16", Arabic-Indic digits, full book names).
// 2. Validates each reference against the public, read-only `bible_verses` table (76 books) and checks
//    that the text really belongs to the referenced verses (word overlap), so a wrong reference is
//    rejected rather than published.
// 3. Adds the references of the old hand-written list (lib/daily-verses.ts) with their real verse text.
// 4. Removes exact and near duplicates, then writes:
//      public/data/daily-verses.json                         (offline pool, read by app + cron)
//      supabase/migrations/20261215010000_daily_verses_seed.sql (idempotent seed of daily_verses_pool)
//    (run scripts/bible/sync-daily-verses.mts afterwards: it adds the English and Coptic texts)
//      data/daily-verses-report.json                         (what was dropped and why)
import { createRequire } from "node:module";
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname } from "node:path";
import { BOOK_BY_KEY, findArabicBook } from "../lib/bible-books-ar.ts";
import {
  cleanVerseText,
  dedupeVerses,
  entryId,
  formatRef,
  normalizeForDedupe,
  parseReference,
  splitCell,
  type DailyVerseEntry,
  type VerseRef,
} from "../lib/daily-verse-import.ts";

const require = createRequire(import.meta.url);
const XLSX = require("xlsx");
const root = (p: string) => fileURLToPath(new URL(`../${p}`, import.meta.url));
const MIN_OVERLAP = 0.6; // share of the cell's words that must occur in the referenced verses

const URL_ = process.env.NEXT_PUBLIC_SUPABASE_URL;
const KEY = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
if (!URL_ || !KEY) {
  console.error("Set NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY (public, read-only) to validate references.");
  process.exit(1);
}

type Row = { id: number; chapter_number: number; verse_number: number; vocalized_text: string };
const bookCache = new Map<string, Map<string, Row>>();
async function loadBook(book: string): Promise<Map<string, Row>> {
  const hit = bookCache.get(book);
  if (hit) return hit;
  const map = new Map<string, Row>();
  for (let from = 0; ; from += 1000) {
    const q = `${URL_}/rest/v1/bible_verses?select=id,chapter_number,verse_number,vocalized_text&book_name=eq.${encodeURIComponent(book)}&order=id`;
    const res = await fetch(q, { headers: { apikey: KEY!, Authorization: `Bearer ${KEY}`, Range: `${from}-${from + 999}` } });
    if (!res.ok) throw new Error(`bible_verses ${book}: HTTP ${res.status}`);
    const rows = (await res.json()) as Row[];
    for (const r of rows) map.set(`${r.chapter_number}:${r.verse_number}`, r);
    if (rows.length < 1000) break;
  }
  bookCache.set(book, map);
  return map;
}

const shortName = (key: string) => BOOK_BY_KEY[key]?.short ?? key;

async function versesOf(refs: VerseRef[]): Promise<Row[] | null> {
  const out: Row[] = [];
  for (const r of refs) {
    const book = await loadBook(r.book);
    for (const v of r.verses) {
      const row = book.get(`${r.chapter}:${v}`);
      if (!row) return null;
      out.push(row);
    }
  }
  return out;
}

/**
 * The sheet has some wrong references (a neighbouring chapter, Psalm title-verse numbering, 109 for
 * 119). Find where the text really is in the same book: the best single verse or run of 2-4 verses;
 * accepted only when nearly every word matches.
 */
const CORRECT_MIN = 0.8;
async function locate(text: string, book: string, nearChapter: number): Promise<{ ref: VerseRef; overlap: number } | null> {
  const rows = [...(await loadBook(book)).values()].sort((a, b) => a.id - b.id);
  let best: { ref: VerseRef; overlap: number; dist: number; len: number } | null = null;
  // Better = more of the cell's words matched, then the nearest chapter, then the fewest verses.
  const better = (ov: number, dist: number, len: number) =>
    !best ||
    ov > best.overlap + 0.01 ||
    (Math.abs(ov - best.overlap) <= 0.01 && (dist < best.dist || (dist === best.dist && len < best.len)));
  for (let i = 0; i < rows.length; i++) {
    let joined = "";
    for (let len = 1; len <= 4 && i + len <= rows.length; len++) {
      const last = rows[i + len - 1];
      if (last.chapter_number !== rows[i].chapter_number) break;
      joined += " " + last.vocalized_text;
      const ov = overlap(text, joined);
      const dist = Math.abs(rows[i].chapter_number - nearChapter);
      if (ov >= CORRECT_MIN && better(ov, dist, len)) {
        const verses = Array.from({ length: len }, (_, k) => rows[i + k].verse_number);
        best = { ref: { book, chapter: rows[i].chapter_number, verses }, overlap: ov, dist, len };
      }
      if (ov === 1) break; // a longer window cannot do better
    }
  }
  return best && { ref: best.ref, overlap: Math.round(best.overlap * 100) / 100 };
}

/** Share of the cell's words found in the verse text (cells often quote part of a verse). */
// "وكونوا" and "كونوا" are the same word for this check: drop a leading conjunction و/ف.
const words = (s: string) =>
  normalizeForDedupe(s)
    .split(" ")
    .filter(Boolean)
    .map((w) => (w.length > 3 && /^[وف]/.test(w) ? w.slice(1) : w));
function overlap(cell: string, verse: string): number {
  const c = words(cell);
  const v = new Set(words(verse));
  if (!c.length) return 0;
  return c.filter((w) => v.has(w)).length / c.length;
}

const report = {
  source: "assets/random.xls",
  rows: 0,
  emptyOrUnparsable: [] as Array<{ row: number; cell: string }>,
  badReference: [] as Array<{ row: number; ref: string }>,
  verseNotFound: [] as Array<{ row: number; ref: string }>,
  textMismatch: [] as Array<{ row: number; ref: string; overlap: number }>,
  corrected: [] as Array<{ row: number; from: string; to: string; overlap: number }>,
  fixedSecondaryRefs: 0,
  legacyAdded: 0,
  exactDuplicates: 0,
  nearDuplicates: 0,
  duplicates: [] as Array<{ kind: string; droppedRow: number; dropped: string; keptRow: number; kept: string }>,
  final: 0,
};

const wb = XLSX.readFile(root("assets/random.xls"));
const cells: unknown[] = [];
for (const name of wb.SheetNames) {
  const rows = XLSX.utils.sheet_to_json(wb.Sheets[name], { header: 1, raw: false, defval: null }) as unknown[][];
  for (const r of rows) for (const c of r) if (c != null && String(c).trim()) cells.push(c);
}
report.rows = cells.length;

type Candidate = DailyVerseEntry & { row: number };
const candidates: Candidate[] = [];
for (const [i, cell] of cells.entries()) {
  const row = i + 1;
  const split = splitCell(cell);
  const text = split ? cleanVerseText(split.text) : "";
  if (!split || normalizeForDedupe(text).length < 3) {
    report.emptyOrUnparsable.push({ row, cell: String(cell).slice(0, 80) });
    continue;
  }
  const parsed = parseReference(split.ref, findArabicBook);
  if (!parsed) {
    report.badReference.push({ row, ref: split.ref });
    continue;
  }
  // Keep only the references that exist; the first one must.
  const refs: VerseRef[] = [];
  for (const [k, r] of parsed.entries()) {
    const ok = await versesOf([r]);
    if (ok) refs.push(r);
    else if (k === 0) break;
    else report.fixedSecondaryRefs++;
  }
  const found = refs.length > 0 && refs[0] === parsed[0];
  const ov = found ? overlap(text, (await versesOf(refs))!.map((r) => r.vocalized_text).join(" ")) : 0;
  if (!found || ov < MIN_OVERLAP) {
    const fix = await locate(text, parsed[0].book, parsed[0].chapter);
    if (!fix) {
      if (found) report.textMismatch.push({ row, ref: split.ref, overlap: Math.round(ov * 100) / 100 });
      else report.verseNotFound.push({ row, ref: split.ref });
      continue;
    }
    refs.splice(0, refs.length, fix.ref);
    report.corrected.push({ row, from: split.ref.trim(), to: formatRef(fix.ref, shortName), overlap: fix.overlap });
  }
  candidates.push({ row, id: entryId(refs[0]), text, ref: refs.map((r) => formatRef(r, shortName)).join("؛ "), refs });
}

// The old hand-written list: its texts were loose paraphrases, so only the references are kept and
// the real (vocalized) verse text is taken from the Bible.
const legacySrc = readFileSync(root("lib/daily-verses.ts"), "utf8");
const legacy: Candidate[] = [];
for (const m of legacySrc.matchAll(/reference:\s*"([^"]+)"/g)) {
  const parsed = parseReference(m[1].replace(/(\d)\s+(?=[^\d\s])/, "$1"), findArabicBook);
  if (!parsed) continue;
  const rows = await versesOf(parsed);
  if (!rows) continue;
  legacy.push({
    row: 0,
    id: entryId(parsed[0]),
    text: cleanVerseText(rows.map((r) => r.vocalized_text).join(" ")),
    ref: parsed.map((r) => formatRef(r, shortName)).join("؛ "),
    refs: parsed,
  });
}

const fromXls = dedupeVerses(candidates);
const merged = dedupeVerses([...fromXls.kept, ...legacy]);
report.exactDuplicates = fromXls.exact;
report.nearDuplicates = fromXls.near;
report.legacyAdded = merged.kept.length - fromXls.kept.length;
for (const d of [...fromXls.dropped, ...merged.dropped]) {
  report.duplicates.push({
    kind: d.kind,
    droppedRow: d.item.row,
    dropped: `${d.item.ref} — ${d.item.text.slice(0, 70)}`,
    keptRow: d.keptAs.row,
    kept: `${d.keptAs.ref} — ${d.keptAs.text.slice(0, 70)}`,
  });
}
const pool: DailyVerseEntry[] = merged.kept.map(({ id, text, ref, refs }) => ({ id, text, ref, refs }));
report.final = pool.length;

// Ids must be unique (they key bookmarks).
const ids = new Set<string>();
for (const v of pool) {
  let id = v.id;
  for (let n = 2; ids.has(id); n++) id = `${v.id}#${n}`;
  v.id = id;
  ids.add(id);
}

const outJson = root("public/data/daily-verses.json");
mkdirSync(dirname(outJson), { recursive: true });
writeFileSync(outJson, JSON.stringify({ version: 1, source: "assets/random.xls", count: pool.length, verses: pool }) + "\n");

const sqlRows = pool
  .map((v) => {
    const r = v.refs[0];
    return `  ('${r.book.replace(/'/g, "''")}', ${r.chapter}, ${r.verses[0]})`;
  })
  .join(",\n");
const sql = `-- Verse of the Day pool seeded from assets/random.xls (generated by scripts/import-daily-verses.mts).
-- Idempotent: run it again after re-importing; existing rows are kept, duplicates are never added.
-- The app itself reads public/data/daily-verses.json (deterministic Cairo-date rotation, works
-- offline); this table mirrors the same verses for SQL consumers.

-- One pool row per verse.
DELETE FROM public.daily_verses_pool a
USING public.daily_verses_pool b
WHERE a.verse_id = b.verse_id AND a.id > b.id;

CREATE UNIQUE INDEX IF NOT EXISTS daily_verses_pool_verse_id_key ON public.daily_verses_pool (verse_id);

INSERT INTO public.daily_verses_pool (verse_id)
SELECT bv.id
FROM (VALUES
${sqlRows}
) AS v(book_name, chapter_number, verse_number)
JOIN public.bible_verses bv
  ON bv.book_name = v.book_name AND bv.chapter_number = v.chapter_number AND bv.verse_number = v.verse_number
ON CONFLICT (verse_id) DO NOTHING;
`;
writeFileSync(root("supabase/migrations/20261215010000_daily_verses_seed.sql"), sql);
writeFileSync(root("data/daily-verses-report.json"), JSON.stringify(report, null, 2) + "\n");

console.log(
  `rows ${report.rows} · unparsable ${report.emptyOrUnparsable.length} · bad ref ${report.badReference.length} · ` +
    `verse not found ${report.verseNotFound.length} · text≠ref ${report.textMismatch.length} · corrected ${report.corrected.length} · ` +
    `exact dup ${report.exactDuplicates} · near dup ${report.nearDuplicates} · legacy added ${report.legacyAdded} · final ${report.final}`,
);
