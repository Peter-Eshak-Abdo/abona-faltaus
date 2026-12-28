// The community's filter: catches abuse however it is disguised, and lets the words of the Church through.
import fs from "node:fs";
import path from "node:path";
import { moderate } from "@/lib/community/moderation";

const flagsOf = (t: string) => moderate(t).flags;

it.each([
  "صلوا من أجل أمي في العملية بكرة، اسمها مريم",
  "تأمل جميل في مثل الابن الضال: كان يشتهي أن يملأ بطنه من الخرنوب الذي كانت الخنازير تأكله",
  "المسيح دخل أورشليم راكبًا على حمار وجحش ابن أتان",
  "ما معنى كلمة «كيرياليسون»؟ وليه بنقولها 41 مرة؟",
  "إزاي أحافظ على الأجبية وأنا في الشغل؟",
  "الأنبا بولا أول السواح، والغراب كان بيجيب له نص رغيفة",
  "اكسروا القيود، والمكسور يجبره الرب. كسرة خبز",
  "What does Matthew 5:1-12, 17-20 say about the Law?",
  "أحد الإخوة الكاثوليك سألني عن المطهر، أرد عليه إزاي بمحبة؟",
  "اقرأ مزمور 119: 1، 5، 12، 25، 33، 41، 49، 57",
  "نصلي لأجل البلاد والمسلمين والمسيحيين معًا",
])("lets through: %s", (text) => expect(moderate(text)).toEqual({ decision: "allow", flags: [] }));

it.each(["كسمك", "كُسُّـمك", "ك.س.م.ك", "يا متناكيييين", "sh!t", "f u c k", "F.U.C.K", "\u200bش\u200bرموطة", "5awal", "والشرموطه", "ن.ي.ك", "nigger"])("blocks profanity: %s", (text) => {
  expect(moderate(`كلام عادي ${text} كلام عادي`)).toMatchObject({ decision: "block", flags: ["profanity"] });
});

it.each([
  ["يا كلب انت", "insult"],
  ["انت غبي جدًا", "insult"],
  ["you are stupid", "insult"],
  ["just shut up", "insult"],
  ["هقتلك لو شوفتك", "threat"],
  ["تعالى وهموتك", "threat"],
  ["المسلمين كفار", "sectarian"],
  ["كل البروتستانت هراطقة", "sectarian"],
  ["Copts are infidels", "sectarian"],
  ["كلمني على ٠١٠١٢٣٤٥٦٧٨", "contact"],
  ["راسلني name@example.com", "contact"],
  ["شوف https://example.com/a", "link"],
  ["اربح من بيتك", "spam"],
])("sends to an admin: %s → %s", (text, flag) => expect(moderate(text)).toEqual({ decision: "review", flags: [flag] }));

it("blocks sectarian slurs and advertising", () => {
  expect(moderate("يا عباد الصليب")).toMatchObject({ decision: "block", flags: expect.arrayContaining(["sectarian"]) });
  expect(moderate("casino http://a.com")).toMatchObject({ decision: "block" });
  expect(moderate("http://a.com http://b.com http://c.com").decision).toBe("block");
  expect(moderate("ههههههههههههههههههههههههههههههههههه").decision).toBe("block");
  expect(moderate("صلوا معي ".repeat(40)).decision).toBe("block");
});

it("a cry for help always reaches a person, whatever else it says", () => {
  for (const t of ["أنا عايز أموت ومش قادر أكمل", "بفكر في الانتحار", "I want to die", "هقتل نفسي", "تعبت وعايز أموت", "وبتمنى الموت كل يوم", "فكرت أنتحر"]) {
    expect(moderate(t).decision).toBe("review");
    expect(flagsOf(t)).toContain("crisis");
  }
  expect(moderate("fuck this, I want to die")).toMatchObject({ decision: "review", flags: ["profanity", "crisis"] });
});

it("lets the whole Bible through, verse by verse, in Arabic and English", () => {
  const read = (f: string) => JSON.parse(fs.readFileSync(path.join(process.cwd(), "public", "bible-json", f), "utf8").replace(/^\ufeff/, ""));
  type Book = { abbrev: string; chapters: { text_vocalized?: string; text?: string }[][] };
  const ar = (read("bible_fixed.json") as Book[]).flatMap((b) => b.chapters.flatMap((c, i) => c.map((v, j) => [`${b.abbrev} ${i + 1}:${j + 1}`, v.text_vocalized ?? v.text ?? ""])));
  const en = (read("english_bible.json").books as { abbrev: string; chapters: string[][] }[]).flatMap((b) => b.chapters.flatMap((c, i) => c.map((v, j) => [`${b.abbrev} ${i + 1}:${j + 1}`, v])));
  const stopped = [...ar, ...en].map(([ref, text]) => ({ ref, ...moderate(text) })).filter((v) => v.decision !== "allow");
  expect(ar.length + en.length).toBeGreaterThan(60_000);
  expect(stopped.filter((v) => v.decision === "block")).toEqual([]);
  // A verse may be looked at by a person first (an insult is an insult when Peter hears it too), but hardly ever.
  expect(stopped.length).toBeLessThan(30);
});

it("is fast on a long hostile text", () => {
  const t = performance.now();
  for (const text of ["a".repeat(3000), "ا ".repeat(1500), "1 ".repeat(1500), "a.".repeat(1500), "http://".repeat(400), "a@".repeat(1500)]) moderate(text);
  expect(performance.now() - t).toBeLessThan(500);
});
