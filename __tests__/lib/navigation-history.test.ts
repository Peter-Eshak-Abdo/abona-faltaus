/** Where Back goes: never into a finished exam or a sign-in page, never in a circle. */
import { pictures } from "@/lib/navigation/back-transition";
import { stepsBack } from "@/lib/navigation/history";

const at = (...entries: string[]) => [entries, entries.length - 1] as const;

it("goes to the page before", () => {
  expect(stepsBack(...at("/", "/bible"))).toBe(1);
  expect(stepsBack(...at("/en", "/en/bible", "/en/settings"))).toBe(1);
});

it("leaves a page in one step whatever dates or tabs were opened on it", () => {
  expect(stepsBack(...at("/", "/readings", "/readings?date=2026-12-18", "/readings?date=2026-12-19"))).toBe(3);
});

it("skips sign-in pages once the visitor is through them, not between them", () => {
  expect(stepsBack(...at("/review", "/auth/signin", "/auth/callback", "/profile"))).toBe(3);
  expect(stepsBack(...at("/", "/auth/signin", "/auth/signup"))).toBe(1);
});

it("returns to the visit of the parent, past finished exams, instead of adding another one", () => {
  const exam = "/exam/individual-questions/exam-individual?stage=1";
  expect(stepsBack(...at("/exam", "/exam/individual-questions", exam), "/exam/individual-questions")).toBe(1);
  expect(stepsBack(...at("/exam", "/exam/individual-questions", exam, "/exam/individual-questions"), "/exam")).toBe(3);
  expect(stepsBack(...at("/en/exam/individual-questions", `/en${exam}`), "/exam/individual-questions")).toBe(1);
});

it("says 0 when there is nothing to go back to: the page is replaced by its parent", () => {
  expect(stepsBack(...at("/bible"))).toBe(0);
  expect(stepsBack(...at("/", "/exam/individual-questions"), "/exam")).toBe(0);
  expect(stepsBack(...at("/auth/signin", "/"))).toBe(0);
});

it("never asks Safari's engine for a view transition: it crashes the tab there", () => {
  const g = globalThis as unknown as Record<string, unknown>;
  const old = { window: g.window, document: g.document };
  g.document = { startViewTransition() {} };
  g.window = {};
  expect(pictures()).toBe(true);
  g.window = { GestureEvent: class {} };
  expect(pictures()).toBe(false);
  Object.assign(g, old);
});
