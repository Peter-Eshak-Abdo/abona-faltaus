// The review of a quiz result: recalculation, ties, one answer per team, and what is refused.
import { acceptedMap, cleanReview, distribution, leaderboard, NO_REVIEW, pointsFor, type QuizReview, type ReviewAnswer, type ReviewGroup, type ReviewQuestion } from "@/lib/quiz-review";

const team = (id: string, score = 0): ReviewGroup => ({ id, name: id, score, joinedAt: "" });
const A = (groupId: string, question: number, choice: number, time = 0): ReviewAnswer => ({ groupId, question, choice, time });
const Q: ReviewQuestion[] = [
  { text: "1", choices: ["a", "b", "c"], timeLimit: 20, correct: 0 },
  { text: "2", choices: ["a", "b"], timeLimit: 10, correct: 1 },
];
const groups = [team("x", 1750), team("y", 1000), team("z", 0)];
const answers = [A("x", 0, 0, 5), A("x", 1, 1, 0), A("y", 0, 1, 0), A("y", 1, 1, 0), A("z", 0, 2, 2)];
const run = (review: Partial<QuizReview>) => Object.fromEntries(leaderboard(groups, Q, answers, { ...NO_REVIEW, ...review }).map((r) => [r.groupId, [r.after, r.rankAfter]]));

describe("recalculation", () => {
  it("without changes gives exactly what the game gave", () => {
    expect([pointsFor(0, 20), pointsFor(5, 20), pointsFor(10, 20), pointsFor(19, 20), pointsFor(60, 20)]).toEqual([1000, 750, 500, 500, 500]);
    expect(leaderboard(groups, Q, answers, NO_REVIEW).every((r) => r.before === r.after)).toBe(true);
  });
  it("another right answer, or several", () => {
    expect(run({ questions: { 0: { accepted: [1] } } })).toEqual({ y: [2000, 1], x: [1000, 2], z: [0, 3] });
    expect(run({ questions: { 0: { accepted: [0, 1, 2] } } })).toEqual({ y: [2000, 1], x: [1750, 2], z: [900, 3] });
  });
  it("other points, full credit to all (also who did not answer), a dropped question", () => {
    expect(run({ questions: { 0: { points: 200 } } })).toEqual({ x: [1150, 1], y: [1000, 2], z: [0, 3] });
    expect(run({ questions: { 1: { mode: "full" } } })).toEqual({ x: [1750, 1], y: [1000, 2], z: [1000, 3] });
    expect(run({ questions: { 0: { mode: "drop" } } })).toEqual({ x: [1000, 1], y: [1000, 1], z: [0, 3] });
  });
  it("an adjustment by hand, never under zero, and two reviews do not add up", () => {
    const review = { adjustments: [{ groupId: "z", points: 3000, reason: "مشكلة في النت" }, { groupId: "y", points: -5000, reason: "مخالفة" }] };
    expect(run(review)).toEqual({ z: [3000, 1], x: [1750, 2], y: [0, 3] });
    const after = leaderboard(groups.map((g) => ({ ...g, score: 9999 })), Q, answers, { ...NO_REVIEW, ...review });
    expect(after[0].after).toBe(3000);
  });
  it("the first answer of a team counts, a second one does not", () => {
    const twice = [A("z", 0, 2), A("z", 0, 0)];
    expect(leaderboard([team("z")], Q, twice, NO_REVIEW)[0].after).toBe(0);
    expect(distribution(0, 3, [team("z"), team("q")], twice)).toEqual({ counts: [0, 0, 1], none: 1 });
  });
});

describe("ties", () => {
  const order = (list: ReviewAnswer[], review = NO_REVIEW) => leaderboard([team("x"), team("y")], Q, list, review).map((r) => [r.groupId, r.rankAfter]);
  it("more right answers first, then less time, then the same place", () => {
    // 500 + 500 against 1000.
    expect(order([A("x", 0, 0, 0), A("y", 0, 0, 19), A("y", 1, 1, 9)])).toEqual([["y", 1], ["x", 2]]);
    expect(order([A("x", 0, 0, 18), A("y", 0, 0, 15)])).toEqual([["y", 1], ["x", 2]]);
    expect(order([A("x", 0, 0, 15), A("y", 0, 0, 15)])).toEqual([["x", 1], ["y", 1]]);
  });
  it("after a shared place the next number is left out", () => {
    const rows = leaderboard([team("x"), team("y"), team("z")], Q, [A("x", 0, 0), A("y", 0, 0)], NO_REVIEW);
    expect(rows.map((r) => r.rankAfter)).toEqual([1, 1, 3]);
  });
});

describe("what the server accepts", () => {
  const clean = (review: unknown) => cleanReview(review, Q, ["x", "y"]);
  it("keeps a good review and drops what changes nothing", () => {
    expect(clean({ questions: { 0: { accepted: [2, 0, 2], mode: "normal" }, 1: { mode: "drop", points: 50 } }, adjustments: [{ groupId: "x", points: 0, reason: "لا شيء" }, { groupId: "y", points: 5, reason: " مشاركة " }] })).toEqual({
      questions: { 0: { accepted: [0, 2] }, 1: { mode: "drop", points: 50 } },
      adjustments: [{ groupId: "y", points: 5, reason: "مشاركة" }],
    });
  });
  it.each([
    [null], [{}], [{ questions: [], adjustments: [] }],
    [{ questions: { 2: { mode: "drop" } }, adjustments: [] }],
    [{ questions: { 0: { accepted: [] } }, adjustments: [] }],
    [{ questions: { 0: { accepted: [3] } }, adjustments: [] }],
    [{ questions: { 0: { points: -1 } }, adjustments: [] }],
    [{ questions: { 0: { mode: "all" } }, adjustments: [] }],
    [{ questions: {}, adjustments: [{ groupId: "x", points: 10, reason: "  " }] }],
    [{ questions: {}, adjustments: [{ groupId: "other", points: 10, reason: "سبب" }] }],
    [{ questions: {}, adjustments: [{ groupId: "x", points: 1.5, reason: "سبب" }] }],
  ])("refuses %j", (bad) => expect(clean(bad)).toBeNull());
  it("tells the database which choices are right", () => {
    expect(acceptedMap(Q, { questions: { 0: { mode: "full" }, 1: { accepted: [0, 1] } }, adjustments: [] })).toEqual({ 0: [0, 1, 2], 1: [0, 1] });
    expect(acceptedMap(Q, { questions: { 0: { mode: "drop" } }, adjustments: [] })).toEqual({ 0: [], 1: [1] });
  });
});
