/**
 * /api/community and /api/admin/community: members only, nothing public before the admin's decision, the filter's answer,
 * one row per queued request, and no way for a member to act on what they cannot see.
 *
 * @jest-environment node
 */
import { NextRequest } from "next/server";
import { __resetRateLimitsForTests } from "@/lib/rate-limit";

const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
type User = { id: string; email: string; email_confirmed_at?: string; user_metadata: Record<string, string> };
const MINA: User = { id: id(1), email: "mina@example.com", user_metadata: { full_name: "مينا جرجس" } };
const ADMIN: User = { id: id(9), email: "admin@example.com", email_confirmed_at: "2026-01-01", user_metadata: {} };
type Row = Record<string, unknown>;
type Call = { table: string; op: string; row?: Row | null; where: Row };
let user: User | null;
let calls: Call[];
let answers: Record<string, { data?: unknown; error?: { code?: string; message?: string } }>;
const mail = jest.fn(async (_mail: { subject: string; rows: [string, string][] }) => "sent");
const jobs: (() => Promise<unknown>)[] = [];

jest.mock("next/server", () => ({ ...jest.requireActual("next/server"), after: (job: () => Promise<unknown>) => jobs.push(job) }));
jest.mock("@/lib/mailer", () => ({ sendOwnerMail: (m: never) => mail(m) }));
jest.mock("@/lib/onesignal", () => ({ sendAdminNotification: jest.fn(async () => undefined), sendPushNotification: jest.fn(async () => undefined) }));
jest.mock("@/lib/supabase/server", () => ({ createClient: async () => ({ auth: { getUser: async () => ({ data: { user } }) } }) }));
jest.mock("@/lib/supabaseAdmin", () => {
  const answer = (key: string) => ({ data: null, error: null, ...answers[key] });
  return {
    supabaseAdmin: {
      rpc: async (name: string, args: Row) => (calls.push({ table: name, op: "rpc", row: args, where: {} }), answer(name)),
      from: (table: string) => {
        const call: Call = { table, op: "select", where: {} };
        calls.push(call);
        const q = {
          select: () => q,
          eq: (c: string, v: unknown) => ((call.where[c] = v), q),
          match: (w: Row) => (Object.assign(call.where, w), q),
          insert: (row: Row) => (Object.assign(call, { op: "insert", row }), q),
          upsert: (row: Row) => (Object.assign(call, { op: "upsert", row }), q),
          update: (row: Row) => (Object.assign(call, { op: "update", row }), q),
          delete: () => ((call.op = "delete"), q),
          maybeSingle: async () => answer(`${table}.${call.op}`),
          then: (resolve: (v: unknown) => void) => resolve(answer(`${table}.${call.op}`)),
        };
        return q;
      },
    },
  };
});

/* eslint-disable @typescript-eslint/no-require-imports */
const route = require("@/app/api/community/route") as typeof import("@/app/api/community/route");
const admin = require("@/app/api/admin/community/route") as typeof import("@/app/api/admin/community/route");
/* eslint-enable @typescript-eslint/no-require-imports */
const request = (path: string, method: string, body?: unknown, headers: Record<string, string> = {}) =>
  new NextRequest(`http://localhost${path}`, { method, headers: { origin: "http://localhost", host: "localhost", "content-type": "application/json", "x-forwarded-for": "198.51.100.7", ...headers }, ...(body !== undefined && { body: JSON.stringify(body) }) });
const post = (body: unknown, headers?: Record<string, string>) => route.POST(request("/api/community", "POST", body, headers));
const act = (body: unknown) => route.PATCH(request("/api/community", "PATCH", body));
const decide = (body: unknown) => admin.POST(request("/api/admin/community", "POST", body));
const GOOD = { kind: "prayer", title: "صلوا من أجل أمي", body: "عندها عملية بكرة، صلوا معانا.", anonymous: true };
const settle = async () => {
  while (jobs.length) await jobs.shift()!();
};

beforeEach(() => {
  process.env.NEXT_PUBLIC_GMAIL = ADMIN.email;
  user = MINA;
  calls = [];
  answers = {};
  jobs.length = 0;
  mail.mockClear();
  __resetRateLimitsForTests();
  jest.spyOn(console, "error").mockImplementation(() => {});
});

it("is for signed-in members; the queue is for the admin", async () => {
  user = null;
  expect((await route.GET(request("/api/community", "GET"))).status).toBe(401);
  expect((await post(GOOD)).status).toBe(401);
  expect((await act({ action: "pray", id: id(5), on: true })).status).toBe(401);
  for (const u of [null, MINA, { ...ADMIN, email_confirmed_at: undefined }]) {
    user = u;
    expect((await admin.GET(request("/api/admin/community", "GET"))).status).toBe(403);
    expect((await decide({ action: "approved", target: "post", id: id(5) })).status).toBe(403);
  }
  expect(calls).toEqual([]);
});

it("another site cannot post in a member's name", async () => {
  expect((await post(GOOD, { origin: "https://evil.example", "sec-fetch-site": "cross-site" })).status).toBe(403);
  expect(calls).toEqual([]);
});

it("stores a post for review, under the request's own id, and tells the owner; a sender cannot approve it", async () => {
  const res = await post({ ...GOOD, title: "<b>صلوا</b> من أجل أمي", status: "approved", user_id: id(3) }, { "idempotency-key": id(77) });
  expect([res.status, await res.json()]).toEqual([201, { id: id(77), status: "pending", crisis: false }]);
  expect(calls[0].row).toEqual({ id: id(77), user_id: MINA.id, kind: "prayer", title: GOOD.title, body: GOOD.body, anonymous: true, display_name: "مينا جرجس", flags: [] });
  await settle();
  expect(mail).toHaveBeenCalledTimes(1);
  // The mail about an anonymous request does not name its author.
  expect(JSON.stringify(mail.mock.calls[0][0])).not.toContain("مينا");
});

it("a post replayed by the offline queue is accepted once and mailed once", async () => {
  answers["community_posts.insert"] = { error: { code: "23505", message: "duplicate key" } };
  expect((await post(GOOD, { "idempotency-key": id(77) })).status).toBe(200);
  expect(jobs).toHaveLength(0);
});

it("refuses what the filter is sure about, before it reaches the database", async () => {
  const res = await post({ ...GOOD, body: "كلام ك.س.م.ك كلام" });
  expect([res.status, await res.json()]).toMatchObject([422, { code: "blocked", flags: ["profanity"] }]);
  expect((await act({ action: "comment", id: id(5), body: "يا شرموطة" })).status).toBe(422);
  expect(calls).toEqual([]);
});

it("a cry for help is stored, answered with help and mailed as urgent", async () => {
  expect(await (await post({ ...GOOD, body: "أنا تعبت وعايز أموت" })).json()).toMatchObject({ crisis: true });
  await settle();
  expect(mail.mock.calls[0][0].subject).toContain("عاجل");
});

it.each([
  ["تعليق جميل، ربنا يباركك", undefined, "approved"],
  ["كلمني على 01012345678", undefined, "pending"],
  ["تعليق عادي", "Admin", "pending"],
  ["تعليق عادي", "أبونا فلتاؤس", "pending"],
])("comment %s by %s → %s", async (body, name, status) => {
  if (name) user = { ...MINA, user_metadata: { full_name: name } };
  expect(await (await act({ action: "comment", id: id(5), body })).json()).toMatchObject({ status });
  expect(calls[0].row).toMatchObject({ post_id: id(5), user_id: MINA.id, status });
  expect(jobs).toHaveLength(status === "pending" ? 1 : 0);
});

it("praying for and reporting need a post that is public; reporting twice is harmless", async () => {
  expect((await act({ action: "pray", id: id(5), on: true })).status).toBe(404);
  expect((await act({ action: "report", target: "comment", id: id(5), reason: "abuse" })).status).toBe(404);
  expect(calls.every((c) => c.op === "select" && c.where.status === "approved")).toBe(true);
  answers["community_posts.select"] = { data: { id: id(5) } };
  expect((await act({ action: "pray", id: id(5), on: true })).status).toBe(200);
  answers["community_reports.insert"] = { error: { code: "23505" } };
  expect((await act({ action: "report", target: "post", id: id(5), reason: "abuse" })).status).toBe(200);
  expect(jobs).toHaveLength(0);
});

it("a member deletes only what is theirs", async () => {
  await act({ action: "delete", target: "post", id: id(5) });
  expect(calls[0]).toMatchObject({ op: "delete", where: { id: id(5), user_id: MINA.id } });
});

it.each([
  ["community_banned", 403],
  ["community_limit", 429],
  ["community_closed", 404],
])("explains the rule %s", async (rule, status) => {
  answers["community_comments.insert"] = { error: { code: "P0001", message: rule } };
  const res = await act({ action: "comment", id: id(5), body: "تعليق" });
  expect([res.status, await res.json()]).toMatchObject([status, { code: rule }]);
});

it("a missing migration says so, and no database text leaves the server", async () => {
  answers.community_feed = { error: { code: "PGRST202", message: "secret detail" } };
  const res = await route.GET(request("/api/community", "GET"));
  const text = await res.text();
  expect([res.status, JSON.parse(text).code]).toEqual([503, "not_ready"]);
  expect(text).not.toContain("secret");
});

it.each([null, {}, { ...GOOD, kind: "politics" }, { ...GOOD, title: "ا" }, { ...GOOD, body: "ا".repeat(3001) }, { ...GOOD, body: "<p></p>" }])("refuses %j", async (body) => {
  expect((await post(body)).status).toBe(400);
});

it("the admin decides and stops an account, never their own", async () => {
  user = ADMIN;
  answers.community_moderate = { data: MINA.id };
  answers["community_posts.select"] = { data: { user_id: MINA.id, title: "عنوان" } };
  expect((await decide({ action: "rejected", target: "post", id: id(5), note: "سبب" })).status).toBe(200);
  expect(calls[1].row).toEqual({ p_target: "post", p_id: id(5), p_status: "rejected", p_admin: ADMIN.id, p_note: "سبب" });
  expect((await decide({ action: "ban", user: MINA.id, days: 30 })).status).toBe(200);
  const bans = () => calls.filter((c) => c.table === "community_bans");
  expect(bans()[0]).toMatchObject({ op: "upsert" });
  expect((await decide({ action: "ban", user: MINA.id, days: 0 })).status).toBe(200);
  expect(bans()[1]).toMatchObject({ op: "delete", where: { user_id: MINA.id } });
  expect((await decide({ action: "ban", user: ADMIN.id, days: 30 })).status).toBe(400);
});

it("writes every decision of the admin down, and goes on while the log does not exist yet", async () => {
  user = ADMIN;
  answers["community_posts.select"] = { data: { user_id: MINA.id, title: "عنوان ".repeat(60) } };
  answers.community_moderate = { data: MINA.id };
  expect((await decide({ action: "approved", target: "post", id: id(5) })).status).toBe(200);
  expect((await decide({ action: "deleted", target: "post", id: id(5), note: "مخالف" })).status).toBe(200);
  expect((await decide({ action: "ban", user: MINA.id, days: 0 })).status).toBe(200);
  const log = calls.filter((c) => c.table === "community_audit").map((c) => c.row!);
  expect(log.map((r) => [r.admin_id, r.action, r.target])).toEqual([[ADMIN.id, "approved", "post"], [ADMIN.id, "deleted", "post"], [ADMIN.id, "unbanned", "member"]]);
  expect(String(log[1].excerpt)).toHaveLength(150);
  expect(log[1].note).toBe("مخالف");
  expect(calls.find((c) => c.table === "community_posts" && c.op === "delete")?.where).toEqual({ id: id(5) });
  answers["community_audit.insert"] = { error: { code: "PGRST205" } };
  expect((await decide({ action: "rejected", target: "post", id: id(5) })).status).toBe(200);
});

it("a member hides another without learning who it is, and brings everybody back", async () => {
  answers.community_mute = { data: true };
  const res = await act({ action: "mute", target: "post", id: id(5) });
  expect([res.status, await res.json()]).toEqual([200, { ok: true }]);
  expect(calls[0].row).toEqual({ p_viewer: MINA.id, p_target: "post", p_id: id(5) });
  answers.community_mute = { data: false };
  expect((await act({ action: "mute", target: "comment", id: id(5) })).status).toBe(404);
  answers.community_mute = { error: { code: "PGRST202" } };
  expect(((await (await act({ action: "mute", target: "post", id: id(5) })).json()) as { code: string }).code).toBe("not_ready");
  expect((await act({ action: "unmute_all" })).status).toBe(200);
  expect(calls.at(-1)).toMatchObject({ table: "community_mutes", op: "delete", where: { user_id: MINA.id } });
});

it("a changed post waits for the admin again, and only its author changes it", async () => {
  answers["community_posts.update"] = { data: { id: id(5) } };
  const edit = { action: "edit", id: id(5), title: "عنوان جديد", body: "نص جديد فيه كلام كفاية" };
  expect(await (await act(edit)).json()).toMatchObject({ status: "pending" });
  expect(calls[0]).toMatchObject({ row: { status: "pending", title: "عنوان جديد" }, where: { id: id(5), user_id: MINA.id } });
  answers["community_posts.update"] = { data: null };
  expect((await act(edit)).status).toBe(404);
  calls = [];
  expect((await act({ ...edit, body: "يا كلب يا حمار كسمك" })).status).toBe(422);
  expect(calls).toEqual([]);
});
