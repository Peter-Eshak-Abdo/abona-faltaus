/**
 * /api/forms and /api/saraha: identity comes ONLY from the cookie session (IDOR), the routes never
 * touch the service-role client (its absence used to turn every load into a 500), cross-site
 * mutations are refused (CSRF), and spam/quotas answer 429.
 */
const mockGetUser = jest.fn();
const calls: Array<{ table: string; ops: Array<[string, unknown[]]> }> = [];
let nextResult: (table: string, ops: Array<[string, unknown[]]>) => { data: unknown; error: unknown; count?: number } = () => ({
  data: [],
  error: null,
});
const mockRpc = jest.fn();

function builder(table: string) {
  const entry = { table, ops: [] as Array<[string, unknown[]]> };
  calls.push(entry);
  const result = () => nextResult(table, entry.ops);
  const proxy: Record<string, unknown> = {};
  for (const op of ["select", "eq", "or", "order", "limit", "gte", "insert", "update", "delete", "in"]) {
    proxy[op] = (...args: unknown[]) => {
      entry.ops.push([op, args]);
      return proxy;
    };
  }
  proxy.single = () => Promise.resolve(result());
  proxy.maybeSingle = () => Promise.resolve(result());
  proxy.then = (resolve: (v: unknown) => unknown, reject: (e: unknown) => unknown) => Promise.resolve(result()).then(resolve, reject);
  return proxy;
}

jest.mock("@/lib/supabase/server", () => ({
  createClient: jest.fn(async () => ({
    auth: { getUser: (...a: unknown[]) => mockGetUser(...a) },
    from: (t: string) => builder(t),
    rpc: (...a: unknown[]) => mockRpc(...a),
  })),
}));

// Any use of the service-role client is a test failure.
jest.mock("@/lib/supabaseAdmin", () => ({
  supabaseAdmin: new Proxy(
    {},
    {
      get() {
        throw new Error("service role must not be used by forms/saraha");
      },
    },
  ),
}));

import { GET as formsGET, POST as formsPOST } from "@/app/api/forms/route";
import { GET as sarahaGET, POST as sarahaPOST } from "@/app/api/saraha/route";
import { __resetRateLimitsForTests } from "@/lib/rate-limit";

const ORIGIN = "https://site.example";
const ME = "11111111-1111-4111-8111-111111111111";
const OTHER = "22222222-2222-4222-8222-222222222222";
const FORM = "33333333-3333-4333-8333-333333333333";
const LINK = "44444444-4444-4444-8444-444444444444";

const post = (path: string, body: unknown, headers: Record<string, string> = {}) =>
  new Request(`${ORIGIN}${path}`, {
    method: "POST",
    headers: { "content-type": "application/json", origin: ORIGIN, ...headers },
    body: JSON.stringify(body),
  });

beforeEach(() => {
  __resetRateLimitsForTests();
  calls.length = 0;
  mockGetUser.mockReset();
  mockRpc.mockReset();
  nextResult = () => ({ data: [], error: null });
  jest.spyOn(console, "error").mockImplementation(() => {});
});

describe("GET /api/forms?mine", () => {
  it("401 without a session", async () => {
    mockGetUser.mockResolvedValue({ data: { user: null } });
    const res = await formsGET(new Request(`${ORIGIN}/api/forms?userId=${OTHER}`));
    expect(res.status).toBe(401);
  });

  it("ignores a foreign ?userId and lists the session user's forms", async () => {
    mockGetUser.mockResolvedValue({ data: { user: { id: ME, email: "Me@Example.com" } } });
    const res = await formsGET(new Request(`${ORIGIN}/api/forms?userId=${OTHER}&userEmail=victim@x.com`));
    expect(res.status).toBe(200);
    const or = calls[0].ops.find(([op]) => op === "or");
    expect(String(or?.[1][0])).toContain(`user_id.eq.${ME}`);
    expect(String(or?.[1][0])).toContain('"me@example.com"');
    expect(JSON.stringify(calls)).not.toContain(OTHER);
    expect(JSON.stringify(calls)).not.toContain("victim");
    expect(calls[0].ops.some(([op]) => op === "limit")).toBe(true);
  });

  it("a DB failure is a generic 503, not a 500 with details", async () => {
    mockGetUser.mockResolvedValue({ data: { user: { id: ME, email: "me@example.com" } } });
    nextResult = () => ({ data: null, error: { message: "relation secret_table does not exist" } });
    const res = await formsGET(new Request(`${ORIGIN}/api/forms?mine=1`));
    expect(res.status).toBe(503);
    expect(JSON.stringify(await res.json())).not.toContain("secret_table");
  });
});

describe("GET /api/forms?id", () => {
  it("visitors get the public form via RPC and never the responses", async () => {
    mockGetUser.mockResolvedValue({ data: { user: null } });
    mockRpc.mockResolvedValue({ data: [{ id: FORM, title: "t", description: "", fields: [], is_active: true }], error: null });
    const res = await formsGET(new Request(`${ORIGIN}/api/forms?id=${FORM}`));
    const body = await res.json();
    expect(res.status).toBe(200);
    expect(body.responses).toEqual([]);
    expect(body.form.admin_collaborators).toEqual([]);
    expect(calls.find((c) => c.table === "church_form_responses")).toBeUndefined();
  });

  it("rejects a malformed id with 404", async () => {
    mockGetUser.mockResolvedValue({ data: { user: null } });
    expect((await formsGET(new Request(`${ORIGIN}/api/forms?id=not-a-uuid`))).status).toBe(404);
  });
});

describe("POST /api/forms", () => {
  it("refuses cross-site requests (CSRF)", async () => {
    mockGetUser.mockResolvedValue({ data: { user: { id: ME } } });
    const res = await formsPOST(post("/api/forms", { action: "create_form", title: "x" }, { origin: "https://evil.example" }));
    expect(res.status).toBe(403);
    const res2 = await formsPOST(post("/api/forms", { action: "create_form", title: "x" }, { "sec-fetch-site": "cross-site" }));
    expect(res2.status).toBe(403);
  });

  it("create_form ignores a client user_id and enforces the daily quota", async () => {
    mockGetUser.mockResolvedValue({ data: { user: { id: ME, email: "me@example.com" } } });
    nextResult = (_t, ops) => (ops.some(([op]) => op === "gte") ? { data: null, error: null, count: 15 } : { data: null, error: null, count: 0 });
    const res = await formsPOST(
      post("/api/forms", { action: "create_form", userId: OTHER, title: "t", fields: [{ id: "a", label: "A", type: "text" }] }),
    );
    expect(res.status).toBe(429);
    expect(calls.some((c) => c.ops.some(([op]) => op === "insert"))).toBe(false);
  });

  it("create_form inserts with the session user id", async () => {
    mockGetUser.mockResolvedValue({ data: { user: { id: ME, email: "me@example.com" } } });
    nextResult = (_t, ops) =>
      ops.some(([op]) => op === "insert") ? { data: { id: FORM }, error: null } : { data: null, error: null, count: 0 };
    const res = await formsPOST(
      post("/api/forms", { action: "create_form", userId: OTHER, title: "<b>t</b>", fields: [{ id: "a", label: "A", type: "evil" }] }),
    );
    expect(res.status).toBe(200);
    const insert = calls.flatMap((c) => c.ops).find(([op]) => op === "insert");
    const row = insert?.[1][0] as { user_id: string; title: string; fields: Array<{ type: string }> };
    expect(row.user_id).toBe(ME);
    expect(row.title).toBe("t");
    expect(row.fields[0].type).toBe("text");
  });

  it("submit_response is throttled per form per IP", async () => {
    mockGetUser.mockResolvedValue({ data: { user: null } });
    mockRpc.mockResolvedValue({ data: [{ id: FORM, is_active: true }], error: null });
    const statuses: number[] = [];
    for (let i = 0; i < 7; i++) {
      const res = await formsPOST(post("/api/forms", { action: "submit_response", formId: FORM, responses: { a: "x" } }));
      statuses.push(res.status);
    }
    expect(statuses.slice(0, 5).every((s) => s === 200)).toBe(true);
    expect(statuses[6]).toBe(429);
  });

  it("add_admin is owner-only", async () => {
    mockGetUser.mockResolvedValue({ data: { user: { id: ME, email: "me@example.com" } } });
    nextResult = () => ({ data: { user_id: OTHER, admin_collaborators: [] }, error: null });
    const res = await formsPOST(post("/api/forms", { action: "add_admin", formId: FORM, newAdminEmail: "a@b.com" }));
    expect(res.status).toBe(403);
  });
});

describe("/api/saraha", () => {
  it("inbox: 401 without a session, ignores foreign ?userId", async () => {
    mockGetUser.mockResolvedValue({ data: { user: null } });
    expect((await sarahaGET(new Request(`${ORIGIN}/api/saraha?userId=${OTHER}`))).status).toBe(401);

    mockGetUser.mockResolvedValue({ data: { user: { id: ME } } });
    const res = await sarahaGET(new Request(`${ORIGIN}/api/saraha?userId=${OTHER}`));
    expect(res.status).toBe(200);
    const filters = calls.flatMap((c) => c.ops.filter(([op]) => op === "eq").map(([, a]) => a[1]));
    expect(filters).toContain(ME);
    expect(filters).not.toContain(OTHER);
  });

  it("public slug lookup never returns the owner id", async () => {
    mockRpc.mockResolvedValue({ data: [{ id: LINK, slug: "abc", title: "t", description: null }], error: null });
    const res = await sarahaGET(new Request(`${ORIGIN}/api/saraha?slug=abc`));
    const body = await res.json();
    expect(res.status).toBe(200);
    expect(body.link).not.toHaveProperty("user_id");
    expect(body.link).not.toHaveProperty("owner_id");
  });

  it("send_message goes through the DB function (recipient never from the client)", async () => {
    mockRpc.mockResolvedValue({ data: true, error: null });
    const res = await sarahaPOST(
      post("/api/saraha", { action: "send_message", linkId: LINK, servantId: OTHER, content: "سؤال مهم" }),
    );
    expect(res.status).toBe(200);
    expect(mockRpc).toHaveBeenCalledWith("send_saraha_message", { p_link_id: LINK, p_content: expect.any(String) });
    expect(JSON.stringify(mockRpc.mock.calls)).not.toContain(OTHER);
  });

  it("honeypot submissions are dropped silently", async () => {
    const res = await sarahaPOST(post("/api/saraha", { action: "send_message", linkId: LINK, content: "hi there", website: "http://spam" }));
    expect(res.status).toBe(200);
    expect(mockRpc).not.toHaveBeenCalled();
  });

  it("floods are rate limited (per IP per link, and DB-side)", async () => {
    mockRpc.mockResolvedValue({ data: true, error: null });
    const statuses: number[] = [];
    for (let i = 0; i < 6; i++) {
      statuses.push((await sarahaPOST(post("/api/saraha", { action: "send_message", linkId: LINK, content: `سؤال ${i}` }))).status);
    }
    expect(statuses[5]).toBe(429);

    __resetRateLimitsForTests();
    mockRpc.mockResolvedValue({ data: null, error: { code: "P0001", message: "rate_limited" } });
    const res = await sarahaPOST(post("/api/saraha", { action: "send_message", linkId: LINK, content: "سؤال" }));
    expect(res.status).toBe(429);
  });

  it("refuses cross-site mutations", async () => {
    const res = await sarahaPOST(post("/api/saraha", { action: "delete_message", messageId: LINK }, { origin: "https://evil.example" }));
    expect(res.status).toBe(403);
  });
});
