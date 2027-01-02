/**
 * /api/account and the idempotency of everything the offline queue sends again.
 *
 * @jest-environment node
 */
import { POST as account } from "@/app/api/account/route";
import { POST as forms } from "@/app/api/forms/route";
import { POST as saraha } from "@/app/api/saraha/route";
import { __resetRateLimitsForTests } from "@/lib/rate-limit";

const USER = "00000000-0000-4000-8000-0000000000a1";
const KEY = "00000000-0000-4000-8000-0000000000f1";
const LINK = "00000000-0000-4000-8000-0000000000b1";
let user: { id: string; user_metadata: Record<string, unknown> } | null;
const calls: unknown[][] = [];
let insertError: { code: string; message: string } | null = null;
let oldFunction = false;

jest.mock("@/lib/supabase/server", () => ({
  createClient: async () => ({
    auth: {
      getUser: async () => ({ data: { user } }),
      updateUser: async (v: unknown) => (calls.push(["updateUser", v]), { error: null }),
    },
    rpc: async (name: string, args: Record<string, unknown>) => {
      if (name === "get_public_church_form") return { data: [{ id: args.p_id, is_active: true, fields: [{ id: "q", type: "text", label: "؟" }] }], error: null };
      calls.push([name, args]);
      return oldFunction && "p_id" in args ? { data: null, error: { code: "PGRST202", message: "" } } : { data: true, error: null };
    },
    from: (table: string) => ({
      insert: async (v: unknown) => (calls.push([table, "insert", v]), { error: insertError }),
      upsert: async (v: unknown) => (calls.push([table, "upsert", v]), { error: null }),
      update: (v: unknown) => ({ eq: async (c: string, id: string) => (calls.push([table, "update", v, c, id]), { error: null }) }),
      delete: () => ({ match: async (v: unknown) => (calls.push([table, "delete", v]), { error: null }) }),
    }),
  }),
}));

const post = (handler: (r: Request) => Promise<Response>, body: unknown, headers: Record<string, string> = {}) =>
  handler(new Request("http://localhost/api/x", { method: "POST", headers: { "content-type": "application/json", "idempotency-key": KEY, ...headers }, body: JSON.stringify(body) }));

beforeEach(() => {
  __resetRateLimitsForTests();
  calls.length = 0;
  insertError = null;
  oldFunction = false;
  user = { id: USER, user_metadata: { quiz: { totalScore: 90, highestPassed: 2 } } };
});

describe("/api/account", () => {
  it("is for members, from this site only", async () => {
    expect((await post(account, { action: "name", name: "x" }, { origin: "https://evil.example", host: "localhost" })).status).toBe(403);
    user = null;
    expect((await post(account, { action: "name", name: "مينا" })).status).toBe(401);
    expect(calls).toEqual([]);
  });

  it("writes only the signed-in member's own rows, whatever the body says", async () => {
    await post(account, { action: "favorites", user_id: "someone", add: [{ book: 1, chapter: 2, verse: 3, user_id: "someone" }], remove: [{ book: 1, chapter: 2, verse: 4 }] });
    expect(calls).toEqual([
      ["bible_favorites", "upsert", [{ book_idx: 1, chapter_idx: 2, verse_num: 3, user_id: USER }]],
      ["bible_favorites", "delete", { book_idx: 1, chapter_idx: 2, verse_num: 4, user_id: USER }],
    ]);
  });

  it("cleans the name and keeps known preferences only", async () => {
    await post(account, { action: "name", name: " <b>مينا</b> " });
    await post(account, { action: "preferences", preferences: { theme: "dark", admin: "true" } });
    expect(calls).toEqual([
      ["profiles", "update", { full_name: "مينا" }, "id", USER],
      ["updateUser", { data: { preferences: { theme: "dark" } } }],
    ]);
  });

  it("never lowers quiz totals: a late, older change is harmless", async () => {
    await post(account, { action: "quiz", totals: { totalScore: 40, highestPassed: 5 } });
    expect(calls).toEqual([["updateUser", { data: { quiz: { highestPassed: 5, totalScore: 90, solvedCount: 0, highestStreak: 0 } } }]]);
  });

  it("refuses anything else", async () => {
    for (const body of [null, {}, { action: "role", role: "admin" }, { action: "favorites", add: [{ book: "1;drop", chapter: 1, verse: 1 }] }, { action: "name", name: "x".repeat(101) }]) expect((await post(account, body)).status).toBe(400);
  });
});

describe("sent twice by the offline queue, stored once", () => {
  const answer = { action: "submit_response", formId: LINK, responses: { q: "نعم" } };

  it("form answers: the key is the row's id, and a repeated one counts as sent", async () => {
    expect((await post(forms, answer)).status).toBe(200);
    expect(calls[0]).toEqual(["church_form_responses", "insert", { id: KEY, form_id: LINK, responses: { q: "نعم" } }]);
    insertError = { code: "23505", message: "duplicate key" };
    expect((await post(forms, answer)).status).toBe(200);
    await post(forms, answer, { "idempotency-key": "not-a-uuid" }); // not a key: a new answer
    expect(JSON.stringify(calls.at(-1))).not.toMatch(new RegExp(`${KEY}|not-a-uuid`));
  });

  it("anonymous questions: the key goes to the database, and the older function still works", async () => {
    const question = { action: "send_message", linkId: LINK, content: "سؤال" };
    expect((await post(saraha, question)).status).toBe(200);
    expect(calls).toEqual([["send_saraha_message", { p_link_id: LINK, p_content: "سؤال", p_id: KEY, p_name: null, p_sender: null }]]);
    oldFunction = true;
    expect((await post(saraha, question)).status).toBe(200);
    expect(calls.at(-1)).toEqual(["send_saraha_message", { p_link_id: LINK, p_content: "سؤال" }]);
  });
});
