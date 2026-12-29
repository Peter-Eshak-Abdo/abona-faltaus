// The speaker of every line in the parish decks: the priest, the deacon, the people. The slides tell them apart by
// colour and by cues ("يكمل الكاهن"); a wrong label puts the priest's prayer in the people's mouth.
import fs from "node:fs";
import path from "node:path";

interface Section { id: string; speaker: string; title: { arabic: string }; verses: { slide_number: number; arabic?: string }[] }
interface CatalogDeck { id: string; path: string }

const ROOT = path.join(process.cwd(), "public", "liturgy-data");
const decks = (JSON.parse(fs.readFileSync(path.join(ROOT, "catalog.json"), "utf8")) as { decks: CatalogDeck[] }).decks;
const sections = (id: string) =>
  (JSON.parse(fs.readFileSync(path.join(ROOT, "decks", `${id}.json`), "utf8")) as { sections: Section[] }).sections;
const plain = (t: string) => t.replace(/[\u064B-\u065F\u0670]/g, "").replace(/\s+/g, " ").trim();
const anaphora = decks.find((d) => /القداس\/قداس المؤمنيين/.test(d.path));
const lines = anaphora
  ? sections(anaphora.id).flatMap((s) => s.verses.map((v) => ({ speaker: s.speaker, text: plain(v.arabic ?? "") })))
  : [];
const speakersOf = (start: string) => [...new Set(lines.filter((l) => l.text.startsWith(start)).map((l) => l.speaker))];

describe("speakers in the Liturgy of the Faithful", () => {
  test.each([
    "يا الله العظيم الأبدي",
    "عال فوق كل",
    "أيها الكائن الذي كان",
    "وإجعلنا مستحقين كلنا يا سيدنا",
    "أنت يا سيدي حولت لي",
    "أنت الكائن في كل زمان",
    "أتيت إلى الذبح",
    "ونظر إلى فوق نحو السماء",
    "وهكذا أيضا الكأس بعد العشاء",
    "ففيما نحن أيضا نصنع ذكر",
    "وهذا الخبز يجعله",
    "تفضل يا رب مياه النهر",
  ])("%s… is the priest's", (start) => expect(speakersOf(start)).toEqual(["priest"]));

  test.each(["هي عند الرب", "الشاروبيم يسجدون لك", "هذا هو بالحقيقة", "آمين آمين آمين بموتك"])(
    "%s… is the people's",
    (start) => expect(speakersOf(start)).toEqual(["people"]),
  );

  test.each(["صلوا من أجل السلام الكامل", "أيها الجلوس قفوا", "وإلى الشرق", "اسجدوا لله بخوف"])(
    "%s… is the deacon's",
    (start) => expect(speakersOf(start)).toEqual(["deacon"]),
  );
});

test("in every deck a line that names its speaker is given to that speaker", () => {
  const cue = /^(?:ثم )?(?:يقول|يكمل|يرد|يصرخ) (الكاهن|الشماس|الشعب) ?[:：] ?\S/;
  const role: Record<string, string> = { الكاهن: "priest", الشماس: "deacon", الشعب: "people" };
  const wrong: string[] = [];
  for (const d of decks)
    for (const s of sections(d.id))
      for (const v of s.verses) {
        const m = cue.exec(plain(v.arabic ?? ""));
        if (m && role[m[1]] !== s.speaker) wrong.push(`${d.path} #${v.slide_number}: ${s.speaker} — ${plain(v.arabic ?? "").slice(0, 60)}`);
      }
  expect(wrong).toEqual([]);
});

test("the slides' back button is not part of any prayer", () => {
  const left = decks.flatMap((d) => sections(d.id).flatMap((s) => s.verses.filter((v) => /عودة للصلاة/.test(v.arabic ?? "")).map((v) => `${d.path} #${v.slide_number}`)));
  expect(left).toEqual([]);
});
