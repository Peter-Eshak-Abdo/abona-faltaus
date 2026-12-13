import { extractKeywords, findVerses, matchByKeywords, todayInTheChurch } from "@/lib/chat-context";

describe("chat grounding", () => {
  it("keeps the topic words of a question, without tashkeel, articles or question words", () => {
    expect(extractKeywords("ما هو سرّ الإفخارستيا ولماذا نتناول على الريق؟")).toEqual(expect.arrayContaining(["افخارستيا", "نتناول", "ريق"]));
    expect(extractKeywords("ما معنى كلمة ثيئوطوكوس؟")).toEqual(["ثيئوطوكوس"]);
    expect(extractKeywords("ماذا؟ وكيف؟")).toEqual([]);
  });

  it("finds Bible verses for the keywords (previously: an ILIKE on the whole question, which never matched)", () => {
    const verses = findVerses(extractKeywords("اقترح لي آيات عن الرجاء وقت الضيق"));
    expect(verses.length).toBeGreaterThan(0);
    for (const v of verses) expect(v.ref).toMatch(/\d+:\d+$/);
    expect(findVerses([])).toEqual([]);
  });

  it("matches fathers' sayings and topic verses by keyword", () => {
    const quotes = [{ quote: "الغضب ريح قوية تطفئ سراج العقل.", topic: "الغضب" }, { quote: "الصلاة مفتاح السماء", topic: "الصلاة" }];
    expect(matchByKeywords(quotes, (q) => [q.quote, q.topic], extractKeywords("كيف أتخلص من الغضب؟"), 3)).toHaveLength(1);
  });

  it("tells the model what today is in the Coptic calendar", () => {
    const text = todayInTheChurch(new Date("2026-12-12T10:00:00Z"));
    expect(text).toContain("كيهك 1743");
    expect(text).toContain("صوم");
  });
});
