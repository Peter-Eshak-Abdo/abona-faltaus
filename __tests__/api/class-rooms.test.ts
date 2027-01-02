/**
 * /api/class-rooms: a register of children. Only signed-in accounts, every query under row level security, nobody writes
 * over somebody else's save, and only the owner deletes.
 *
 * @jest-environment node
 */
import { __resetRateLimitsForTests } from "@/lib/rate-limit";

const ME = "11111111-1111-4111-8111-111111111111";
const ROOM = "33333333-3333-4333-8333-333333333333";
type Call = { op: string; row?: Record<string, unknown>; where: Record<string, unknown> };
let user: { id: string; email: string } | null;
let calls: Call[];
let answer: (c: Call) => { data?: unknown; error?: { code?: string; message?: string } };

jest.mock("@/lib/supabase/server", () => ({
  createClient: async () => ({
    auth: { getUser: async () => ({ data: { user } }) },
    from: () => {
      let call: Call | null = null;
      const on = (op: string, row?: Record<string, unknown>) => {
        if (!call) calls.push((call = { op, row, where: {} }));
        return q;
      };
      const done = () => ({ data: null, error: null, ...answer(call!) });
      const q = {
        select: () => on("select"), insert: (r: never) => on("insert", r), update: (r: never) => on("update", r), delete: () => on("delete"),
        eq: (c: string, v: unknown) => ((call!.where[c] = v), q), order: () => q, limit: () => q,
        maybeSingle: async () => done(),
        then: (resolve: (v: unknown) => void) => resolve(done()),
      };
      return q;
    },
  }),
}));
jest.mock("@/lib/supabaseAdmin", () => ({ supabaseAdmin: new Proxy({}, { get() { throw new Error("the register never uses the service role"); } }) }));
import { DELETE, GET, PUT } from "@/app/api/class-rooms/route";

const row = (extra = {}) => ({ id: ROOM, owner_id: ME, name: "ابتدائي", servants: [], data: { members: [] }, version: 2, updated_at: "2027-01-01T00:00:00Z", ...extra });
const request = (method: string, body?: unknown, query = "", headers = {}) => new Request(`http://localhost/api/class-rooms${query}`, { method, headers: { origin: "http://localhost", host: "localhost", "content-type": "application/json", ...headers }, ...(body !== undefined && { body: JSON.stringify(body) }) });
const save = (extra = {}, headers = {}) => PUT(request("PUT", { id: ROOM, name: "ابتدائي", data: { members: [{ id: "a", name: "مينا", at: 1 }] }, version: 0, ...extra }, "", headers));

beforeEach(() => {
  user = { id: ME, email: "me@example.com" };
  calls = [];
  answer = () => ({ data: row() });
  __resetRateLimitsForTests();
  jest.spyOn(console, "error").mockImplementation(() => {});
});

it("asks for an account, and refuses other sites", async () => {
  user = null;
  expect([(await GET(request("GET"))).status, (await save()).status, (await DELETE(request("DELETE", undefined, `?id=${ROOM}`))).status]).toEqual([401, 401, 401]);
  user = { id: ME, email: "me@example.com" };
  expect((await save({}, { origin: "https://evil.example", "sec-fetch-site": "cross-site" })).status).toBe(403);
  expect(calls).toEqual([]);
});
it("saves a new class, without what does not belong in it", async () => {
  const res = await save({ servants: ["Helper@Example.com", "me@example.com", "not-mail"], owner_id: "x", data: { members: [{ id: "a", name: "مينا", at: 1, evil: 1 }], evil: 1 } });
  expect(res.status).toBe(200);
  expect(calls[0]).toMatchObject({ op: "insert", row: { id: ROOM, servants: ["helper@example.com"], data: { members: [{ id: "a", name: "مينا", at: 1 }] } } });
  expect(JSON.stringify(calls[0].row)).not.toMatch(/evil|owner_id/);
});
it("an old copy does not write over a newer one: the newer one comes back", async () => {
  answer = (c) => ({ data: c.op === "update" ? null : row({ version: 7 }) });
  const res = await save({ version: 3 });
  expect(calls[0]).toMatchObject({ op: "update", where: { id: ROOM, version: 3 } });
  expect([res.status, (await res.json()).room.version]).toEqual([409, 7]);
  answer = () => ({ data: null });
  expect((await save({ version: 3 })).status).toBe(404);
});
it("says that the table is not there yet, and never why in the database's words", async () => {
  answer = () => ({ error: { code: "PGRST205", message: "secret_table" } });
  for (const res of [await GET(request("GET")), await save()]) {
    const text = JSON.stringify(await res.json());
    expect([res.status, text.includes("not_ready"), text.includes("secret_table")]).toEqual([503, true, false]);
  }
});
it("refuses what is no register, and deletes only the owner's", async () => {
  expect([(await save({ data: [] })).status, (await save({ name: " " })).status, (await save({ id: "x" })).status]).toEqual([400, 400, 400]);
  expect((await DELETE(request("DELETE", undefined, `?id=${ROOM}`))).status).toBe(200);
  expect(calls.at(-1)).toMatchObject({ op: "delete", where: { id: ROOM, owner_id: ME } });
});
