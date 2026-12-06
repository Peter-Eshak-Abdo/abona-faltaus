import { sanitizeHtml } from "@/lib/sanitize-html";
import {
  AdminReplySchema,
  FeedbackInputSchema,
  QuizSubmitAnswerSchema,
  sanitizeInput,
} from "@/lib/security-validation";

describe("sanitizeInput", () => {
  it("removes script/style blocks, tags and dangerous protocols", () => {
    expect(sanitizeInput("hi<script>alert(1)</script>there")).toBe("hithere");
    expect(sanitizeInput('<img src=x onerror="alert(1)">ok')).toBe("ok");
    expect(sanitizeInput("javascript:alert(1)")).toBe("alert(1)");
  });
  it("returns '' for non-strings and keeps Arabic text intact", () => {
    expect(sanitizeInput(null)).toBe("");
    expect(sanitizeInput(123)).toBe("");
    expect(sanitizeInput("  الله محبة  ")).toBe("الله محبة");
  });
});

describe("FeedbackInputSchema", () => {
  const base = { feedback: "رسالة جيدة", rating: 8 };
  it("accepts a valid payload and defaults is_public", () => {
    const r = FeedbackInputSchema.safeParse(base);
    expect(r.success).toBe(true);
    if (r.success) expect(r.data.is_public).toBe(true);
  });
  it("rejects out-of-range rating, huge text and bad e-mail", () => {
    expect(FeedbackInputSchema.safeParse({ ...base, rating: 0 }).success).toBe(false);
    expect(FeedbackInputSchema.safeParse({ ...base, rating: 11 }).success).toBe(false);
    expect(FeedbackInputSchema.safeParse({ ...base, rating: 5.5 }).success).toBe(false);
    expect(FeedbackInputSchema.safeParse({ ...base, feedback: "x".repeat(3001) }).success).toBe(false);
    expect(FeedbackInputSchema.safeParse({ ...base, email: "nope" }).success).toBe(false);
  });
  it("sanitises stored text (XSS)", () => {
    const r = FeedbackInputSchema.parse({ ...base, feedback: "hello<script>x()</script> world" });
    expect(r.feedback).toBe("hello world");
  });
});

describe("other schemas", () => {
  it("AdminReplySchema requires a UUID id", () => {
    expect(AdminReplySchema.safeParse({ id: "1; drop table", reply: "x" }).success).toBe(false);
    expect(
      AdminReplySchema.safeParse({ id: "123e4567-e89b-12d3-a456-426614174000", reply: "ok" }).success,
    ).toBe(true);
  });
  it("QuizSubmitAnswerSchema bounds indices and time", () => {
    const ok = { quizId: "q", teamId: "t", questionIndex: 0, choiceIndex: 1, timeTaken: 5 };
    expect(QuizSubmitAnswerSchema.safeParse(ok).success).toBe(true);
    expect(QuizSubmitAnswerSchema.safeParse({ ...ok, choiceIndex: -1 }).success).toBe(false);
    expect(QuizSubmitAnswerSchema.safeParse({ ...ok, timeTaken: 9999 }).success).toBe(false);
    expect(QuizSubmitAnswerSchema.safeParse({ ...ok, questionIndex: 1.5 }).success).toBe(false);
  });
});

describe("sanitizeHtml (server / no-DOM path fails closed)", () => {
  it("strips every tag when there is no DOM", () => {
    expect(sanitizeHtml('<p onclick="x()">مرحبا</p><script>alert(1)</script>')).toBe("مرحباalert(1)");
    expect(sanitizeHtml('<img src=x onerror=alert(1)>')).toBe("");
  });
  it("handles non-string input", () => {
    expect(sanitizeHtml(undefined)).toBe("");
    expect(sanitizeHtml(null)).toBe("");
    expect(sanitizeHtml(5)).toBe("");
  });
});
