import { checkAnswer, checkAnswers, cleanFields, receiptNumber } from "@/lib/church-forms";
import { csvCell, fileName, toCsv } from "@/lib/csv";
import { egyptianPhone, international } from "@/lib/phone";
import type { FormField } from "@/types/forms";

const field = (type: FormField["type"], extra: Partial<FormField> = {}): FormField => ({ id: "q", label: "س", type, required: false, ...extra });

describe("Egyptian telephone numbers", () => {
  it.each([
    ["01001234567", "01001234567"],
    ["٠١٢٠٠٠٠٠٠٠١", "01200000001"],
    ["+20 100 123 4567", "01001234567"],
    ["0020 11-1234-5678", "01112345678"],
    ["+2001512345678", "01512345678"],
    ["1001234567", "01001234567"],
    ["02 2345 6789", "0223456789"],
  ])("reads %s", (written, number) => expect(egyptianPhone(written)).toBe(number));
  it.each(["0131234567", "01300000000", "123", "0100123456", "010012345678", "abc", "+1 212 555 0100"])("refuses %s", (s) => expect(egyptianPhone(s)).toBeNull());
  it("makes the number WhatsApp wants", () => expect(international("01001234567")).toBe("201001234567"));
});

describe("answers of a form", () => {
  it("checks each kind of question", () => {
    expect(checkAnswer(field("phone"), "٠١٠٠١٢٣٤٥٦٧")).toEqual({ value: "01001234567" });
    expect(checkAnswer(field("phone"), "123")).toEqual({ error: "phone" });
    expect(checkAnswer(field("email"), "A@B.com")).toEqual({ value: "a@b.com" });
    expect(checkAnswer(field("email"), "a@b")).toEqual({ error: "email" });
    expect(checkAnswer(field("number"), "١٢٫٥")).toEqual({ value: 12.5 });
    expect(checkAnswer(field("number"), "اتناشر")).toEqual({ error: "number" });
    expect(checkAnswer(field("date"), "2027-02-28")).toEqual({ value: "2027-02-28" });
    expect(checkAnswer(field("date"), "2027-02-31")).toEqual({ error: "date" });
    expect(checkAnswer(field("date"), "2027-13-01")).toEqual({ error: "date" });
    expect(checkAnswer(field("rating"), 6)).toEqual({ error: "rating" });
    expect(checkAnswer(field("multiple_choice", { options: ["أ"] }), "ب")).toEqual({ error: "option" });
    expect(checkAnswer(field("checkboxes", { options: ["أ", "ب"] }), ["ب", "ب", "ج"])).toEqual({ value: ["ب"] });
    expect(checkAnswer(field("text"), "ا".repeat(301))).toEqual({ error: "long" });
    expect(checkAnswer(field("text"), "<script>x</script>مينا")).toEqual({ value: expect.not.stringContaining("<") });
  });
  it("wants what is required, and nothing else", () => {
    const fields = [field("text", { id: "a", required: true }), field("phone", { id: "b" })];
    expect(checkAnswers(fields, { a: "  ", b: "", c: "غريب" })).toEqual({ answers: {}, errors: { a: "required" } });
    expect(checkAnswers(fields, { a: "مينا", c: "غريب" })).toEqual({ answers: { a: "مينا" }, errors: {} });
  });
  it("refuses a choice without options and two questions with one id", () => {
    expect(cleanFields([{ id: "a", label: "س", type: "multiple_choice", options: [" "] }])).toBeNull();
    expect(cleanFields([{ id: "a", label: "س", type: "text" }, { id: "a", label: "ص", type: "text" }])).toBeNull();
    expect(cleanFields([{ id: "a", label: "<b>س</b>", type: "evil", required: true }])).toEqual([{ id: "a", label: "س", type: "text", required: true }]);
  });
  it("gives a short receipt number", () => expect(receiptNumber("3f2a9c10-1111-4111-8111-111111111111")).toBe("3F2A9C10"));
});

describe("CSV", () => {
  it("never lets Excel run an answer as a formula", () => {
    expect(csvCell('=HYPERLINK("http://x")')).toBe(`"'=HYPERLINK(""http://x"")"`);
    expect(csvCell("@sum")).toBe("'@sum");
    expect(csvCell("+201001234567")).toBe("+201001234567");
    expect(csvCell(-5)).toBe("-5");
  });
  it("keeps commas, quotes and lines inside their cell, and opens in Arabic", () => {
    expect(toCsv([["أ", 'قال "نعم", ومشى'], ["سطر\nتاني", undefined]])).toBe('\ufeffأ,"قال ""نعم"", ومشى"\r\n"سطر\nتاني",\r\n');
    expect(fileName('رحلة: دير/مارجرجس?', "csv")).toBe("رحلة دير مارجرجس.csv");
  });
});
