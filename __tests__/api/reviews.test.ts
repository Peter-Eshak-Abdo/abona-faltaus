/**
 * /api/reviews: members only, one review per account, cleaned text, and the owner's e-mail for every new or changed
 * review: sent once, after the answer, never in its way.
 *
 * @jest-environment node
 */
import { NextRequest } from "next/server";
import { __resetRateLimitsForTests } from "@/lib/rate-limit";

const USER = { id: "00000000-0000-4000-8000-0000000000a1", email: "mina@example.com", user_metadata: { full_name: "مينا <b>جرجس</b>", avatar_url: "https://lh3.googleusercontent.com/a/x" } };
type Row = Record<string, unknown>;
let user: typeof USER | null;
let rows: Row[];
let dbError: { code: string; message: string } | null;
const mail = jest.fn(async (_mail: { subject: string; rows: [string, string][]; idempotencyKey?: string }) => "sent");
const jobs: (() => Promise<unknown>)[] = [];

jest.mock("next/server", () => ({ ...jest.requireActual("next/server"), after: (job: () => Promise<unknown>) => jobs.push(job) }));
jest.mock("@/lib/mailer", () => ({ sendOwnerMail: (m: never) => mail(m) }));
jest.mock("@/lib/onesignal", () => ({ sendAdminNotification: jest.fn(async () => undefined) }));
/** The few PostgREST calls the route makes, on an array. */
jest.mock("@/lib/supabase/server", () => ({
  createClient: async () => ({
    auth: { getUser: async () => ({ data: { user } }) },
    from: () => {
      let act = (): Row[] => rows;
      let mine: Row[] | null = null;
      const answer = () => (dbError ? { data: null, error: dbError, count: null } : { data: act(), error: null, count: rows.length });
      const q = {
        select: () => q,
        order: () => q,
        range: () => q,
        eq: (col: string, value: unknown) => {
          if (col === "user_id") mine = rows.filter((r) => r.user_id === value);
          return q;
        },
        insert: (v: Row) => ((act = () => (rows.push({ id: "r1", admin_reply: null, created_at: "2026-12-18T10:00:00Z", updated_at: "2026-12-18T10:00:00Z", ...v }), rows.slice(-1))), q),
        update: (v: Row) => ((act = () => (mine ?? []).map((r) => Object.assign(r, v, { updated_at: "2026-12-18T12:00:00Z" }))), q),
        delete: () => ((act = () => (rows = rows.filter((r) => !mine?.includes(r)))), q),
        maybeSingle: async () => (dbError ? answer() : { data: mine?.[0] ? { ...mine[0] } : null, error: null }),
        single: async () => {
          const { data, error } = answer();
          return { data: data?.[0] ?? null, error };
        },
        then: (resolve: (v: unknown) => void) => resolve(answer()),
      };
      return q;
    },
  }),
}));

// eslint-disable-next-line @typescript-eslint/no-require-imports
const route = require("@/app/api/reviews/route") as typeof import("@/app/api/reviews/route");
const send = (body: unknown, method = "POST") =>
  route[method as "POST" | "DELETE"](
    new NextRequest("http://localhost/api/reviews", { method, headers: { origin: "http://localhost", host: "localhost", "content-type": "application/json", "x-forwarded-for": "198.51.100.9" }, ...(method === "POST" && { body: JSON.stringify(body) }) }),
  );
const settle = async () => {
  while (jobs.length) await jobs.shift()!();
};

beforeEach(() => {
  user = USER;
  rows = [];
  dbError = null;
  jobs.length = 0;
  __resetRateLimitsForTests();
  jest.spyOn(console, "error").mockImplementation(() => {});
});

it("is for signed-in members only", async () => {
  user = null;
  expect((await send({ rating: 5, comment: "جميل" })).status).toBe(401);
  expect((await send(null, "DELETE")).status).toBe(401);
  expect((await route.GET(new Request("http://localhost/api/reviews"))).status).toBe(401);
  expect(rows).toHaveLength(0);
});

it("stores plain text under the account's own name and e-mails the owner after the answer", async () => {
  const res = await send({ rating: 4, comment: "  <script>alert(1)</script>موقع <i>جميل</i>\u202e  " });
  expect(res.status).toBe(201);
  const { review } = await res.json();
  expect(review).toMatchObject({ rating: 4, comment: "موقع جميل", name: "مينا جرجس", mine: true });
  expect(JSON.stringify(review)).not.toMatch(/example\.com|0000000000a1/);
  expect(mail).not.toHaveBeenCalled();
  await settle();
  const sent = mail.mock.calls[0][0];
  expect(sent.subject).toContain("★★★★☆");
  expect(Object.fromEntries(sent.rows)).toMatchObject({ البريد: USER.email, "معرّف الحساب": USER.id, التعليق: "موقع جميل" });
  expect(Object.fromEntries(sent.rows)["الوقت"]).toMatch(/2026/);
});

it("a second review changes the first; the same one again changes and sends nothing", async () => {
  await send({ rating: 4, comment: "موقع جميل" });
  const changed = await send({ rating: 5, comment: "موقع جميل جدًا" });
  expect([changed.status, (await changed.json()).state]).toEqual([200, "updated"]);
  const again = await send({ rating: 5, comment: "موقع جميل جدًا" });
  expect((await again.json()).state).toBe("unchanged");
  expect(rows).toHaveLength(1);
  await settle();
  expect(mail).toHaveBeenCalledTimes(2);
  expect(mail.mock.calls[0][0].idempotencyKey).not.toBe(mail.mock.calls[1][0].idempotencyKey);
});

it("a broken mail server does not undo the review", async () => {
  mail.mockRejectedValueOnce(new Error("smtp down"));
  expect((await send({ rating: 3, comment: "لا بأس" })).status).toBe(201);
  await expect(settle()).resolves.toBeUndefined();
});

it.each([
  [{ rating: 0, comment: "نص كافٍ" }],
  [{ rating: 6, comment: "نص كافٍ" }],
  [{ rating: 4.5, comment: "نص كافٍ" }],
  [{ rating: "5", comment: "نص كافٍ" }],
  [{ rating: 5, comment: "<b></b>" }],
  [{ rating: 5, comment: "ا".repeat(1001) }],
  [null],
])("refuses %j", async (body) => {
  expect((await send(body)).status).toBe(400);
  expect(rows).toHaveLength(0);
});

it("stops a flood and a foreign site", async () => {
  let status = 0;
  for (let i = 0; i < 8; i++) status = (await send({ rating: 5, comment: `رسالة ${i}` })).status;
  expect(status).toBe(429);
  __resetRateLimitsForTests();
  const foreign = await route.POST(new NextRequest("http://localhost/api/reviews", { method: "POST", headers: { origin: "https://evil.example", host: "localhost" }, body: "{}" }));
  expect(foreign.status).toBe(403);
});

it("says so, without database text, when the table is missing", async () => {
  dbError = { code: "PGRST205", message: "Could not find the table 'public.reviews'" };
  const res = await send({ rating: 5, comment: "جميل" });
  expect(res.status).toBe(503);
  expect(await res.json()).toEqual({ error: expect.not.stringContaining("table"), code: "not_ready" });
});

it("lists pages without user ids, marks the member's own, and deletes it", async () => {
  await send({ rating: 5, comment: "جميل" });
  const body = await (await route.GET(new Request("http://localhost/api/reviews?page=1"))).json();
  expect(body).toMatchObject({ total: 1, pages: 1, mine: { mine: true }, reviews: [{ mine: true, rating: 5 }] });
  expect(body.reviews).toHaveLength(1);
  expect(JSON.stringify(body)).not.toContain(USER.id);
  expect((await send(null, "DELETE")).status).toBe(200);
  expect(rows).toHaveLength(0);
});
