// The deuterocanonical books of the Arabic Bible that the bundled file (bible_fixed.json, 67 books) lacks, taken from
// the public, read-only `bible_verses` table so that the reader has all 76 books offline.
//
//   node --env-file=<env file> scripts/bible/import-arabic-deuterocanon.mjs   (NEXT_PUBLIC_SUPABASE_URL + _ANON_KEY)
//
// Output: public/bible-json/arabic_deuterocanon.json = [{ abbrev, chapters: [[{ verse, text_vocalized }]] }].
// The order is the one these books already had at the end of the reader's list (Coptic only until now): favourites
// and the last place read are stored as positions in it. Only append.
import fs from "node:fs";

const BOOKS = [
  ["to", "17-tobit__deu"],
  ["jdt", "18-judith__deu"],
  ["wi", "25-wisdom__deu"],
  ["sir", "26-sirach__deu"],
  ["bar", "30-baruch__deu"],
  ["2es", "19-2-esther-the-rest__deu"],
  ["2ps", "21-2-Psalm-151__Deu"],
  ["2dn", "32-2-daniel-the-rest__deu"],
  ["1mac", "45-first-maccabees__deu"],
];
const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
if (!url || !key) throw new Error("Set NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY");

async function rowsOf(book) {
  const rows = [];
  for (let from = 0; ; from += 1000) {
    const q = `${url}/rest/v1/bible_verses?select=chapter_number,verse_number,vocalized_text&book_name=eq.${encodeURIComponent(book)}&order=id`;
    const res = await fetch(q, { headers: { apikey: key, Authorization: `Bearer ${key}`, Range: `${from}-${from + 999}` } });
    if (!res.ok) throw new Error(`${book}: HTTP ${res.status}`);
    const page = await res.json();
    rows.push(...page);
    if (page.length < 1000) return rows;
  }
}

const books = await Promise.all(
  BOOKS.map(async ([abbrev, name]) => {
    const chapters = [];
    for (const r of await rowsOf(name)) {
      const text = (r.vocalized_text ?? "").replace(/\s+/g, " ").trim();
      if (!text) throw new Error(`${name} ${r.chapter_number}:${r.verse_number} is empty`);
      (chapters[r.chapter_number - 1] ??= []).push({ verse: r.verse_number, text_vocalized: text });
    }
    for (const [i, c] of chapters.entries()) c.sort((a, b) => a.verse - b.verse).forEach((v, k) => {
      if (v.verse !== k + 1) console.warn(`${name} ${i + 1}: verse ${k + 1} expected, ${v.verse} found`);
    });
    return { abbrev, chapters };
  }),
);
fs.writeFileSync("public/bible-json/arabic_deuterocanon.json", `[\n${books.map((b) => JSON.stringify(b)).join(",\n")}\n]\n`);
console.log(books.map((b) => `${b.abbrev} ${b.chapters.length}/${b.chapters.flat().length}`).join("  "));
