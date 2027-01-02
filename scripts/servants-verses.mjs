// scripts/servants-verses.mjs — the verse of every topic of the servants' library, copied from the site's own Bibles
// (never typed by hand) into data/servants/verses.json. Run after adding a topic: node scripts/servants-verses.mjs
import { readFileSync, writeFileSync } from "node:fs";

const KEYS = "lk 2:11|mk 1:10|jn 12:13|jn 3:16|mt 28:6|jn 10:11|lk 15:20|lk 10:33|gn 50:20|1sm 17:45|gn 1:1|gn 6:22|mk 12:43|mt 5:8|pr 17:17|lk 17:16|mt 2:14|lk 1:48|hb 12:1|jn 6:56|lk 18:1|ro 15:7|mt 7:1|ex 20:12|ps 90:12|jn 13:14|ps 133:1|is 40:31|lk 16:10".split("|");
const load = (f) => JSON.parse(readFileSync(`public/bible-json/${f}.json`, "utf8"));
const books = (b) => (Array.isArray(b) ? b : b.books);
const { bookNames } = await import("../lib/books.js");
const [ar, en] = [books(load("bible_fixed")), books(load("english_bible"))];
const ENGLISH = { gn: "Genesis", ex: "Exodus", "1sm": "1 Samuel", ps: "Psalm", pr: "Proverbs", is: "Isaiah", mt: "Matthew", mk: "Mark", lk: "Luke", jn: "John", ro: "Romans", hb: "Hebrews" };
const out = {};
for (const key of KEYS) {
  const [, abbrev, c, v] = /^(\S+) (\d+):(\d+)$/.exec(key);
  const verse = (list) => {
    const found = list.find((b) => b.abbrev === abbrev).chapters[c - 1][v - 1];
    return (typeof found === "string" ? found : found.text_vocalized).trim();
  };
  out[key] = { ref: `${bookNames[abbrev]} ${c}: ${v}`, refEn: `${ENGLISH[abbrev]} ${c}:${v}`, ar: verse(ar), en: verse(en) };
}
writeFileSync("data/servants/verses.json", `${JSON.stringify(out, null, 2)}\n`);
console.log(Object.keys(out).length, "verses");
