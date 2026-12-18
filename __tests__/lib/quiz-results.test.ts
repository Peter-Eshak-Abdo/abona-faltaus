/** Exam results: kept on the device, graded later when the exam was finished without a connection. */
import { STAGE_PROGRESS_KEY } from "@/lib/church-quiz-levels";
import { addToProfile, adoptTotals, cleanTotals, mergeTotals, QUIZ_PROFILE_KEY, recordExam, settleUngraded, UNGRADED_KEY } from "@/lib/quiz-results";

jest.mock("@/lib/supabase", () => ({ supabase: { auth: { getSession: async () => ({ data: { session: null } }) } } }));

const memory = new Map<string, string>();
beforeAll(() => {
  Object.assign(globalThis, {
    localStorage: { getItem: (k: string) => memory.get(k) ?? null, setItem: (k: string, v: string) => void memory.set(k, v) },
    window: new EventTarget(),
    StorageEvent: class extends Event {},
  });
});
beforeEach(() => memory.clear());
const read = (key: string) => JSON.parse(memory.get(key) ?? "null");
const exam = { stage: 1, total: 4, correct: 2, points: 20, streak: 2, answers: {} };

it("records a graded exam at once", () => {
  recordExam({ ...exam, correct: 4, userName: "مينا" });
  expect(read(STAGE_PROGRESS_KEY).highestPassed).toBe(1);
  expect(read(QUIZ_PROFILE_KEY)).toMatchObject({ totalScore: 20, solvedCount: 4, highestStreak: 2, userName: "مينا" });
});

it("waits for the ungraded answers, keeps what was graded when the connection drops, and counts each once", async () => {
  recordExam({ ...exam, answers: { q3: "a", q4: "b" } });
  expect(read(STAGE_PROGRESS_KEY)).toBeNull();

  let left = 1;
  expect(await settleUngraded(async () => (left-- > 0 ? { isCorrect: true, points: 10 } : null))).toBe(0);
  expect(read(UNGRADED_KEY)).toEqual([{ stage: 1, total: 4, correct: 3, answers: { q4: "b" } }]);
  expect(read(QUIZ_PROFILE_KEY).totalScore).toBe(30);

  expect(await settleUngraded(async () => ({ isCorrect: true, points: 10 }))).toBe(1);
  expect(read(UNGRADED_KEY)).toEqual([]);
  expect(read(QUIZ_PROFILE_KEY)).toMatchObject({ totalScore: 40, solvedCount: 4 });
  expect(read(STAGE_PROGRESS_KEY)).toMatchObject({ highestPassed: 1, best: { "1": 1 } });
  expect(await settleUngraded(async () => ({ isCorrect: true, points: 10 }))).toBe(0);
});

it("does not wait for ever for a question that left the bank", async () => {
  recordExam({ ...exam, answers: { gone: "a" } });
  expect(await settleUngraded(async () => "unknown")).toBe(1);
  expect(read(STAGE_PROGRESS_KEY).best["1"]).toBe(0.5);
});

it("merges the account's totals by taking the larger ones, and never believes broken data", () => {
  recordExam({ ...exam, correct: 4, points: 50 });
  adoptTotals({ highestPassed: 9, totalScore: 5, solvedCount: "x", highestStreak: -3 });
  expect(read(STAGE_PROGRESS_KEY).highestPassed).toBe(9);
  expect(read(QUIZ_PROFILE_KEY)).toMatchObject({ totalScore: 50, solvedCount: 4, highestStreak: 2 });
  expect(cleanTotals({ totalScore: 1e99, highestPassed: NaN })).toEqual({ highestPassed: 0, totalScore: 10_000_000, solvedCount: 0, highestStreak: 0 });
  expect(mergeTotals(cleanTotals({ totalScore: 3 }), cleanTotals({ highestPassed: 2 }))).toMatchObject({ totalScore: 3, highestPassed: 2 });
});

it("gives the badges the points earn", () => {
  expect(addToProfile(null, { points: 350 })).toMatchObject({ currentLevel: 3, completedBadges: ["1", "2", "3"] });
});
