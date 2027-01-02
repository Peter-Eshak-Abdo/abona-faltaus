/**
 * The review of a quiz (who may, what is calculated, what is refused), feedback from every page and its inbox, and the
 * hymn timings.
 *
 * @jest-environment node
 */
import fs from "node:fs";
import { __resetRateLimitsForTests } from "@/lib/rate-limit";

type Row = Record<string, unknown>;
type Call = { table: string; op: string; row?: unknown; where: Row };
type User = { id: string; email: string; email_confirmed_at?: string };
const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const OWNER: User = { id: id(1), email: "owner@example.com" };
const OTHER: User = { id: id(2), email: "other@example.com" };
const ADMIN: User = { id: id(9), email: "admin@example.com", email_confirmed_at: "2026-01-01" };
let user: User | null;
let calls: Call[];
let answers: Record<string, { data?: unknown; error?: { code?: string; message?: string } | null; count?: number }>;
const mail = jest.fn(async (_m: { rows: [string, string][] }) => "sent");
const jobs: (() => unknown)[] = [];

function mockTable(table: string) {
  const call: Call = { table, op: "select", where: {} };
  calls.push(call);
  const answer = () => ({ data: null, error: null, ...answers[`${table}.${call.op}`] });
  const q: Record<string, unknown> = {};
  for (const name of ["select", "order", "limit", "range"]) q[name] = () => q;
  Object.assign(q, {
    eq: (c: string, v: unknown) => ((call.where[c] = v), q),
    insert: (row: unknown) => (Object.assign(call, { op: "insert", row }), q),
    upsert: (row: unknown) => (Object.assign(call, { op: "upsert", row }), q),
    update: (row: unknown) => (Object.assign(call, { op: "update", row }), q),
    delete: () => ((call.op = "delete"), q),
    maybeSingle: async () => answer(),
    then: (resolve: (v: unknown) => void) => resolve(answer()),
  });
  return q;
}
const mockRpc = async (name: string, row: unknown) => (calls.push({ table: name, op: "rpc", row, where: {} }), { data: null, error: null, ...answers[name] });
const mockUser = async () => ({ data: { user } });

jest.mock("next/server", () => ({ ...jest.requireActual("next/server"), after: (job: () => unknown) => jobs.push(job) }));
jest.mock("@/lib/mailer", () => ({ sendOwnerMail: (m: never) => mail(m) }));
jest.mock("@/lib/supabase", () => ({ supabase: { from: (t: string) => mockTable(t) } }));
jest.mock("@/lib/supabase/server", () => ({ createClient: async () => ({ auth: { getUser: () => mockUser() } }) }));
jest.mock("@/lib/supabaseAdmin", () => ({ supabaseAdmin: { from: (t: string) => mockTable(t), rpc: (n: string, a: unknown) => mockRpc(n, a) } }));

import * as review from "@/app/api/quizzes/[quizId]/review/route";
import * as feedback from "@/app/api/site-feedback/route";
import * as inbox from "@/app/api/admin/site-feedback/route";
import * as timings from "@/app/api/hymn-timings/route";

const send = (path: string, method: string, body?: unknown, headers: Record<string, string> = {}) =>
  new Request(`http://localhost${path}`, { method, headers: { origin: "http://localhost", host: "localhost", "content-type": "application/json", ...headers }, ...(body !== undefined && { body: JSON.stringify(body) }) });
const QUIZ = id(10);
const params = { params: Promise.resolve({ quizId: QUIZ }) };
const [A, B] = [id(11), id(12)];

beforeEach(() => {
  __resetRateLimitsForTests();
  process.env.NEXT_PUBLIC_GMAIL = "admin@example.com";
  jest.spyOn(console, "error").mockImplementation(() => undefined);
  user = OWNER;
  calls = [];
  jobs.length = 0;
  mail.mockClear();
  mail.mockResolvedValue("sent");
  answers = {
    "quizzes.select": { data: { title: "مسابقة", created_by: OWNER.id, questions: [{ text: "س", choices: ["أ", "ب"], timeLimit: 20 }] } },
    "quiz_answer_keys.select": { data: { answers: [0] } },
    "quiz_groups.select": { data: [{ id: A, group_name: "مار جرجس", score: 1000, joined_at: "1" }, { id: B, group_name: "مار مينا", score: 0, joined_at: "2" }] },
    "quiz_responses.select": { data: [{ group_id: A, question_index: 0, choice_index: 0, time_taken: 0 }, { group_id: B, question_index: 0, choice_index: 1, time_taken: 10 }] },
    "quiz_score_revisions.select": { data: [] },
    apply_quiz_review: { data: 1 },
  };
});
afterEach(() => jest.restoreAllMocks());
const wrote = () => calls.filter((c) => c.op !== "select");

describe("/api/quizzes/[id]/review", () => {
  const save = (body: unknown) => review.POST(send(`/api/quizzes/${QUIZ}/review`, "POST", body), params);
  const fix = { review: { questions: { 0: { accepted: [1] } }, adjustments: [] }, revision: 0, note: "الإجابة كانت غلط" };

  it("opens for the account that made the quiz and for the admin, for nobody else", async () => {
    const status = async (who: User | null) => ((user = who), (await review.GET(send(`/api/quizzes/${QUIZ}/review`, "GET"), params)).status);
    expect([await status(OWNER), await status(ADMIN), await status(OTHER), await status(null)]).toEqual([200, 200, 403, 401]);
    user = OTHER;
    expect((await save(fix)).status).toBe(403);
    // A quiz without an owner: its code is what the players type, so it proves nothing.
    answers["quizzes.select"] = { data: { title: "x", created_by: "guest", questions: [] } };
    expect((await save(fix)).status).toBe(403);
    expect(wrote()).toEqual([]);
  });

  it("calculates from the saved answers, and writes everything in one call", async () => {
    const res = await save({ ...fix, rows: [{ groupId: A, after: 1_000_000 }] });
    expect(res.status).toBe(200);
    expect(wrote()).toEqual([
      {
        table: "apply_quiz_review",
        op: "rpc",
        where: {},
        row: { p_quiz: QUIZ, p_last: 0, p_answers: 2, p_changes: { questions: { 0: { accepted: [1] } }, adjustments: [] }, p_scores: [{ group_id: B, score: 500 }, { group_id: A, score: 0 }], p_accepted: { 0: [1] }, p_note: "الإجابة كانت غلط", p_by: OWNER.id },
      },
    ]);
  });

  it("refuses an old page, an adjustment without a reason, and says when the migration is missing", async () => {
    expect((await save({ ...fix, revision: 3 })).status).toBe(409);
    expect((await save({ ...fix, review: { questions: {}, adjustments: [{ groupId: A, points: 5, reason: "" }] } })).status).toBe(400);
    answers.apply_quiz_review = { error: { code: "P0001", message: "changed_meanwhile" } };
    expect((await save(fix)).status).toBe(409);
    answers["quiz_score_revisions.select"] = { error: { code: "PGRST205" } };
    expect(await (await save(fix)).json()).toMatchObject({ code: "not_ready" });
    expect(await (await review.GET(send(`/api/quizzes/${QUIZ}/review`, "GET"), params)).json()).toMatchObject({ ready: false, revision: 0 });
  });
});

describe("/api/site-feedback", () => {
  const good = { category: "text", message: "كلمة غلط في الآية", contact: "01000000000", elapsed: 9000, website: "", context: { route: "https://x.app/bible?book=3&token=SECRET", selection: "في البدء", viewport: "390×844", hacker: "x" }, screenshot: "data:image/jpeg;base64,/9j/4AAQ" };
  const post = (body: unknown, headers?: Record<string, string>) => feedback.POST(send("/api/site-feedback", "POST", body, headers));

  it("saves a cleaned note once, with the queue's key, and mails the owner", async () => {
    user = null;
    const res = await post(good, { "idempotency-key": id(77) });
    expect(res.status).toBe(200);
    expect(wrote()[0].row).toEqual({ id: id(77), category: "text", message: good.message, contact: good.contact, context: { route: "/bible?book=3", selection: "في البدء", viewport: "390×844" }, screenshot: good.screenshot, status: "new", user_id: null });
    expect(jobs).toHaveLength(1);
    answers["site_feedback.insert"] = { error: { code: "23505" } };
    expect((await post(good, { "idempotency-key": id(77) })).status).toBe(200);
    expect(jobs).toHaveLength(1);
  });

  it("keeps what looks like a robot apart, and never mails it", async () => {
    for (const bad of [{ website: "x" }, { elapsed: 10 }, { elapsed: undefined }, { message: "http://a http://b http://c www.d" }]) await post({ ...good, ...bad });
    expect(wrote().map((c) => (c.row as Row).status)).toEqual(["spam", "spam", "spam", "spam"]);
    expect(jobs).toHaveLength(0);
  });

  it("without the table the owner's e-mail gets it; without both the visitor's mail app is asked", async () => {
    answers["site_feedback.insert"] = { error: { code: "PGRST205" } };
    expect((await post(good)).status).toBe(200);
    expect(mail).toHaveBeenCalledTimes(1);
    mail.mockResolvedValue("not_configured");
    expect((await post(good)).status).toBe(503);
  });

  it("refuses junk, other sites and floods, and a picture that is not one", async () => {
    expect((await post({ category: "x", message: "abc" })).status).toBe(400);
    expect((await post({ category: "bug", message: " " })).status).toBe(400);
    expect((await post(good, { "sec-fetch-site": "cross-site", origin: "https://evil.example" })).status).toBe(403);
    await post({ ...good, screenshot: "data:text/html;base64,PGI+" });
    expect((wrote()[0].row as Row).screenshot).toBeNull();
    __resetRateLimitsForTests();
    const codes: number[] = [];
    for (let i = 0; i < 6; i++) codes.push((await post(good)).status);
    expect(codes[5]).toBe(429);
  });

  it("the inbox is for the admin only", async () => {
    answers["site_feedback.select"] = { data: [{ id: id(5), message: "x" }], count: 1 };
    const all = async () => [(await inbox.GET(send("/api/admin/site-feedback?status=new&category=bug", "GET"))).status, (await inbox.PATCH(send("/api/admin/site-feedback", "PATCH", { id: id(5), status: "resolved" }))).status, (await inbox.DELETE(send(`/api/admin/site-feedback?id=${id(5)}`, "DELETE"))).status];
    expect(await all()).toEqual([403, 403, 403]);
    expect(calls).toEqual([]);
    user = ADMIN;
    expect(await all()).toEqual([200, 200, 200]);
    expect(calls[0].where).toEqual({ status: "new", category: "bug" });
    expect(calls[1]).toMatchObject({ op: "update", row: { status: "resolved" }, where: { id: id(5) } });
    expect((await inbox.PATCH(send("/api/admin/site-feedback", "PATCH", { id: "x' or 1", status: "resolved" }))).status).toBe(400);
  });
});

describe("/api/hymn-timings", () => {
  const rows = (JSON.parse(fs.readFileSync("public/data/hymns.json", "utf8")).hymns as { id: string; rows: unknown[] }[]).find((h) => h.id === "tenen")!.rows.length;
  const timing = { level: "row", exact: true, marks: Array.from({ length: rows }, (_, i) => [i * 1000, (i + 1) * 1000, i]) };
  const put = (body: unknown) => timings.PUT(send("/api/hymn-timings", "PUT", body));

  it("gives everybody the good ones, and an empty list before the migration", async () => {
    answers["hymn_timings.select"] = { data: [{ hymn_id: "tenen", timing }, { hymn_id: "tenen-2", timing }, { hymn_id: "semouti", timing: { level: "row", marks: [[5, 1, 0]] } }] };
    expect(await (await timings.GET(send("/api/hymn-timings", "GET"))).json()).toEqual({ tenen: timing });
    answers["hymn_timings.select"] = { error: { code: "PGRST205" } };
    const res = await timings.GET(send("/api/hymn-timings", "GET"));
    expect([res.status, await res.json()]).toEqual([200, {}]);
  });
  it("only the admin saves one or takes it back", async () => {
    expect((await put({ id: "tenen", timing })).status).toBe(403);
    user = ADMIN;
    expect((await put({ id: "tenen", timing: { ...timing, marks: [] } })).status).toBe(400);
    expect((await put({ id: "nothing", timing })).status).toBe(400);
    expect((await put({ id: "tenen", timing })).status).toBe(200);
    expect((await put({ id: "tenen", timing: null })).status).toBe(200);
    expect(wrote().map((c) => c.op)).toEqual(["upsert", "delete"]);
  });
});
