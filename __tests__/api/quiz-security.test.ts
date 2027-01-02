/**
 * Quiz answer-key security: answers never reach players, grading happens server-side against
 * quiz_answer_keys, and only the owner / code-holder gets the host view with answers.
 */
import {
  stripAnswers,
  extractAnswerKey,
  hasAnswers,
  mergeAnswers,
  isCorrectChoice,
} from "@/lib/quiz-answers";

// ---- Supabase mock: tiny chainable query builder keyed by table ------------------------------
type Row = Record<string, unknown>;
const tables: Record<string, { single?: Row | null; list?: Row[] }> = {};
const inserts: Array<{ table: string; rows: unknown }> = [];
const mockGetUser = jest.fn();
const mockGetAnswerKey = jest.fn();

const updates: Array<{ table: string; row: unknown; admin: boolean }> = [];

function builder(table: string, admin = false) {
  const res = () => tables[table] ?? {};
  const b: Record<string, unknown> = {};
  const chain = () => b;
  Object.assign(b, {
    select: chain, eq: chain, in: chain, order: chain, limit: chain,
    update: (row: unknown) => { updates.push({ table, row, admin }); return b; },
    insert: (rows: unknown) => { inserts.push({ table, rows }); return b; },
    maybeSingle: async () => ({ data: res().single ?? null, error: null }),
    single: async () => ({ data: res().single ?? null, error: res().single ? null : { message: "none" } }),
    then: (ok: (v: unknown) => unknown) => Promise.resolve({ data: res().list ?? [], error: null }).then(ok),
  });
  return b;
}

jest.mock("@/lib/supabase/server", () => ({
  createClient: jest.fn(async () => ({
    auth: { getUser: (...a: unknown[]) => mockGetUser(...a) },
    from: (t: string) => builder(t),
  })),
}));
jest.mock("@/lib/supabaseAdmin", () => ({ supabaseAdmin: { from: (t: string) => builder(t, true) } }));
jest.mock("@/lib/quiz-answers-server", () => ({
  getAnswerKey: (...a: unknown[]) => mockGetAnswerKey(...a),
}));

import { POST as submitPOST } from "@/app/api/quizzes/[quizId]/submit-answer/route";
import { GET as hostDataGET } from "@/app/api/quizzes/[quizId]/host-data/route";
import { GET as playDataGET } from "@/app/api/quizzes/[quizId]/play-data/route";
import { __resetRateLimitsForTests } from "@/lib/rate-limit";

const QUIZ_ID = "11111111-2222-4333-8444-555555555555";
const TEAM_ID = "aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee";
const params = (quizId = QUIZ_ID) => ({ params: Promise.resolve({ quizId }) });

const QUESTIONS_WITH_ANSWERS = [
  { id: "q1", type: "multiple-choice", text: "A?", choices: ["a", "b", "c"], correctAnswer: 2, timeLimit: 20 },
  { id: "q2", type: "true-false", text: "B?", choices: ["صح", "خطأ"], correctAnswer: 0, timeLimit: 10, explanation: "x" },
];

beforeEach(() => {
  __resetRateLimitsForTests();
  for (const k of Object.keys(tables)) delete tables[k];
  inserts.length = 0;
  updates.length = 0;
  mockGetUser.mockResolvedValue({ data: { user: null } });
  mockGetAnswerKey.mockResolvedValue([2, 0]);
});

describe("lib/quiz-answers (pure)", () => {
  it("strips correctAnswer and explanation without mutating input", () => {
    const out = stripAnswers(QUESTIONS_WITH_ANSWERS);
    expect(JSON.stringify(out)).not.toMatch(/correctAnswer|explanation/);
    expect(QUESTIONS_WITH_ANSWERS[0].correctAnswer).toBe(2);
    expect(out[0]).toMatchObject({ id: "q1", choices: ["a", "b", "c"] });
  });

  it("extracts an index-aligned key with nulls for missing/invalid answers", () => {
    expect(extractAnswerKey([{ correctAnswer: 1 }, {}, { correctAnswer: "2" }, { correctAnswer: 1.5 }])).toEqual([1, null, null, null]);
    expect(extractAnswerKey(null)).toEqual([]);
    expect(hasAnswers([{ text: "x" }])).toBe(false);
    expect(hasAnswers(QUESTIONS_WITH_ANSWERS)).toBe(true);
  });

  it("merges a key back for the host view", () => {
    const merged = mergeAnswers(stripAnswers(QUESTIONS_WITH_ANSWERS), [2, 0]);
    expect(merged.map((q) => q.correctAnswer)).toEqual([2, 0]);
    expect(mergeAnswers(null, [1])).toEqual([]);
  });

  it("grades strictly", () => {
    expect(isCorrectChoice([2, 0], 0, 2)).toBe(true);
    expect(isCorrectChoice([2, 0], 0, 1)).toBe(false);
    expect(isCorrectChoice([2, null], 1, 0)).toBe(false); // unknown answer is never correct
    expect(isCorrectChoice([2], 5, 2)).toBe(false); // out of range
    expect(isCorrectChoice([2], 0, Number.NaN)).toBe(false);
  });
});

describe("POST /api/quizzes/:id/submit-answer", () => {
  const submit = (body: unknown, quizId = QUIZ_ID) =>
    submitPOST(
      new Request(`https://x/api/quizzes/${quizId}/submit-answer`, {
        method: "POST",
        headers: { "content-type": "application/json", "x-forwarded-for": "9.9.9.9" },
        body: JSON.stringify(body),
      }),
      params(quizId),
    );

  beforeEach(() => {
    // Public column is already stripped (post-migration shape): grading must not depend on it.
    tables.quizzes = { single: { questions: stripAnswers(QUESTIONS_WITH_ANSWERS), is_deleted: false } };
    tables.quiz_responses = { list: [] };
    tables.quiz_groups = { single: { score: 100 } };
  });

  it("grades a correct answer from the answer key", async () => {
    const res = await submit({ teamId: TEAM_ID, questionIndex: 0, choiceIndex: 2, timeTaken: 5 });
    const json = await res.json();
    expect(res.status).toBe(200);
    expect(json.isCorrect).toBe(true);
    expect(json.pointsAwarded).toBeGreaterThanOrEqual(500);
    expect(mockGetAnswerKey).toHaveBeenCalledWith(QUIZ_ID);
  });

  it("grades a wrong answer and awards no points", async () => {
    const json = await (await submit({ teamId: TEAM_ID, questionIndex: 1, choiceIndex: 1, timeTaken: 1 })).json();
    expect(json).toMatchObject({ isCorrect: false, pointsAwarded: 0 });
  });

  it("writes the score with the service role: the database refuses a player's own session", async () => {
    await submit({ teamId: TEAM_ID, questionIndex: 0, choiceIndex: 2, timeTaken: 0 });
    expect(updates).toEqual([{ table: "quiz_groups", row: { score: 1100 }, admin: true }]);
  });

  it("never leaks the correct answer in the response", async () => {
    const json = await (await submit({ teamId: TEAM_ID, questionIndex: 0, choiceIndex: 0, timeTaken: 1 })).json();
    expect(JSON.stringify(json)).not.toMatch(/correctAnswer|"answers"/);
  });

  it("rejects replays with 409", async () => {
    tables.quiz_responses = { list: [{ id: "r1" }] };
    const res = await submit({ teamId: TEAM_ID, questionIndex: 0, choiceIndex: 2, timeTaken: 5 });
    expect(res.status).toBe(409);
  });

  it("fails closed (503) when no answer key exists", async () => {
    mockGetAnswerKey.mockResolvedValue(null);
    const res = await submit({ teamId: TEAM_ID, questionIndex: 0, choiceIndex: 2, timeTaken: 5 });
    expect(res.status).toBe(503);
  });

  it("404s on a non-UUID quiz id without touching the DB", async () => {
    const res = await submit({ teamId: TEAM_ID, questionIndex: 0, choiceIndex: 2, timeTaken: 5 }, "1 or 1=1");
    expect(res.status).toBe(404);
    expect(mockGetAnswerKey).not.toHaveBeenCalled();
  });

  it("400s on invalid payloads without echoing validation internals", async () => {
    const res = await submit({ teamId: "x", questionIndex: -1 });
    expect(res.status).toBe(400);
    expect(await res.json()).not.toHaveProperty("details");
  });
});

describe("GET /api/quizzes/:id/play-data (player view)", () => {
  it("never includes correctAnswer, even if the DB row still embeds it (pre-migration)", async () => {
    tables.quizzes = { single: { id: QUIZ_ID, title: "T", questions: QUESTIONS_WITH_ANSWERS } };
    tables.game_state = { single: { current_question_index: 1 } };
    const res = await playDataGET(new Request(`https://x/api/quizzes/${QUIZ_ID}/play-data`), params());
    const text = await res.text();
    expect(res.status).toBe(200);
    expect(text).not.toMatch(/correctAnswer|explanation/);
    expect(JSON.parse(text).currentQuestion).toMatchObject({ id: "q2", choices: ["صح", "خطأ"] });
  });
});

describe("GET /api/quizzes/:id/host-data (host view with answers)", () => {
  const host = (headers: Record<string, string> = {}) =>
    hostDataGET(new Request(`https://x/api/quizzes/${QUIZ_ID}/host-data`, { headers }), params());

  beforeEach(() => {
    tables.quizzes = {
      single: { id: QUIZ_ID, title: "T", questions: stripAnswers(QUESTIONS_WITH_ANSWERS), created_by: "owner-1", admin_code: "12345678" },
    };
  });

  it("403s for anonymous players without the code", async () => {
    const res = await host();
    expect(res.status).toBe(403);
    expect(await res.text()).not.toMatch(/correctAnswer/);
    expect(mockGetAnswerKey).not.toHaveBeenCalled();
  });

  it("403s for a signed-in user who is not the owner and has a wrong code", async () => {
    mockGetUser.mockResolvedValue({ data: { user: { id: "someone-else" } } });
    expect((await host({ "x-quiz-code": "00000000" })).status).toBe(403);
  });

  it("returns answers to the owner", async () => {
    mockGetUser.mockResolvedValue({ data: { user: { id: "owner-1" } } });
    const res = await host();
    const json = await res.json();
    expect(res.status).toBe(200);
    expect(json.questions.map((q: { correctAnswer: number }) => q.correctAnswer)).toEqual([2, 0]);
    expect(res.headers.get("cache-control")).toMatch(/no-store/);
  });

  it("refuses a player: the code of an owned quiz is the join code, not a key to its answers", async () => {
    const res = await host({ "x-quiz-code": "12345678" });
    expect(res.status).toBe(403);
    expect(await res.json()).toEqual({ error: expect.any(String), needsCode: false });
    expect(mockGetAnswerKey).not.toHaveBeenCalled();
    tables.quizzes = { single: { ...tables.quizzes.single!, admin_code: null } };
    expect((await host()).status).toBe(403);
  });

  it.each(["guest", null])("a quiz made without an account (%s) opens with its code (case/space-insensitive), or without one when it has none", async (created_by) => {
    tables.quizzes = { single: { ...tables.quizzes.single!, created_by } };
    expect((await host({ "x-quiz-code": " 12345678 " })).status).toBe(200);
    expect((await host({ "x-quiz-code": "00000000" })).status).toBe(403);
    tables.quizzes = { single: { ...tables.quizzes.single!, admin_code: null } };
    expect((await host()).status).toBe(200);
  });

  it("rate-limits code guessing", async () => {
    let last = 0;
    for (let i = 0; i < 35; i++) last = (await host({ "x-quiz-code": String(i), "x-forwarded-for": "7.7.7.7" })).status;
    expect(last).toBe(429);
  });
});
