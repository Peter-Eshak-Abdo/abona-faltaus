import { normalizeArabicSearch } from "@/lib/arabic-search";
import { cleanPlan, findLessons, fromRow, isEmpty, lessonText, mergeLessons, packLesson, toRow, unpackLesson, type Lesson } from "@/lib/lessons";

const lesson = (id: string, at: number, extra: Partial<Lesson> = {}): Lesson => ({ id, title: `درس ${id}`, plan: {}, at, account: "me", ...extra });
const row = { id: "x", title: "قديم", note_content: "ملاحظات", generated_content: "نص الدرس", created_at: "2026-10-01T00:00:00Z" };

it("keeps the last change of each lesson, and what was never copied", () => {
  const device = [lesson("a", 10, { synced: 5, title: "هنا أحدث" }), lesson("b", 5, { synced: 5 }), lesson("c", 1), lesson("gone-there", 5, { synced: 5 }), lesson("changed-since", 9, { synced: 5 })];
  const account = [lesson("a", 5, { synced: 5 }), lesson("b", 8, { synced: 8, title: "هناك أحدث" }), lesson("d", 3, { synced: 3 })];
  const merged = mergeLessons(device, account);
  expect(merged.map((l) => l.id)).toEqual(["a", "changed-since", "b", "d", "c"]);
  expect([merged[0].title, merged[2].title]).toEqual(["هنا أحدث", "هناك أحدث"]);
});
it("a lesson copied twice stays one lesson", () => {
  const l = lesson("a", 7, { plan: { goal: "المحبة", tags: ["محبة"] } });
  const back = fromRow({ ...toRow(l, "me"), created_at: row.created_at } as never, "me");
  expect(mergeLessons([l], [back])).toEqual([{ ...l, synced: 7 }]);
});
it("opens lessons saved before the parts existed", () => {
  const old = fromRow({ ...row, requirements: { audience: "ابتدائي", mainGoal: "الصدق" } }, "me");
  expect(old.plan).toEqual({ body: "نص الدرس", audience: "ابتدائي", goal: "الصدق" });
  expect(fromRow({ ...row, requirements: null, generated_content: null }, "me").plan).toEqual({ body: "ملاحظات" });
});
it("finds by words without diacritics, by folder and by tag", () => {
  const all = [lesson("a", 1, { plan: { verse: "اَللهُ مَحَبَّةٌ", folder: "خريف", tags: ["محبة"] } }), lesson("b", 1, { plan: { folder: "ربيع" } }), lesson("c", 1, { gone: true, plan: { folder: "خريف" } })];
  const ids = (f: object) => findLessons(all, normalizeArabicSearch, f).map((l) => l.id);
  expect(ids({ query: "الله محبه" })).toEqual(["a"]);
  expect([ids({ folder: "خريف" }), ids({ tag: "محبة" }), ids({})]).toEqual([["a"], ["a"], ["a", "b"]]);
});

const labels = { goal: "الهدف", verse: "الشاهد", quote: "قول", intro: "التمهيد", body: "الشرح", application: "التطبيق", aid: "الوسيلة", memory: "الحفظ" };
it("writes the parts in order, and never the servant's own notes", () => {
  const text = lessonText({ title: "ع", plan: { body: "شرح", verse: "شاهد", quote: "قال", goal: "هدف", notes: "سر" } }, labels);
  expect(text.match(/## (.+)/g)).toEqual(["## الهدف", "## الشاهد", "## قول", "## الشرح"]);
  expect(text).not.toContain("سر");
});
it("a link carries the lesson and leaves the private notes behind", async () => {
  const plan = { goal: "المحبة 🙏", body: "نص طويل ".repeat(500), notes: "سر الخادم", folder: "خاص", tags: ["x"] };
  const packed = await packLesson({ title: "درس", plan });
  expect(packed).toMatch(/^[\w-]+$/);
  expect(packed.length).toBeLessThan(1000);
  expect(await unpackLesson(packed)).toEqual({ title: "درس", plan: { goal: plan.goal, body: plan.body } });
  for (const broken of ["", "%%%", "abc", packed.slice(5)]) expect(await unpackLesson(broken)).toBeNull();
});
it("drops what is not a lesson's", () => {
  expect(cleanPlan({ goal: 5, evil: "x", tags: [" أ ", "أ", 3], date: "tomorrow", body: "" })).toEqual({ tags: ["أ"] });
  expect(isEmpty({ title: " ", plan: {} })).toBe(true);
});
