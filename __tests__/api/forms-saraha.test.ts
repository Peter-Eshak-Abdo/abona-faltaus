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
    for (let i = 0; i < 42; i++) {
      const res = await formsPOST(post("/api/forms", { action: "submit_response", formId: FORM, responses: { a: "x" } }));
      statuses.push(res.status);
    }
    expect(statuses.slice(0, 40).every((s) => s === 200)).toBe(true); // a whole class on one Wi-Fi
    expect(statuses[41]).toBe(429);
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
    expect(mockRpc).toHaveBeenCalledWith("send_saraha_message", expect.objectContaining({ p_link_id: LINK, p_content: expect.any(String) }));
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
    for (let i = 0; i < 16; i++) {
      statuses.push((await sarahaPOST(post("/api/saraha", { action: "send_message", linkId: LINK, content: `سؤال ${i}` }))).status);
    }
    expect(statuses[15]).toBe(429);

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

describe("managing a form", () => {
  const ops = () => calls.flatMap((c) => c.ops);
  const signedIn = () => mockGetUser.mockResolvedValue({ data: { user: { id: ME, email: "me@example.com" } } });

  it("checks the answers again on the server and gives a receipt", async () => {
    const fields = [{ id: "n", label: "الاسم", type: "text", required: true }, { id: "p", label: "التليفون", type: "phone", required: false }];
    mockRpc.mockResolvedValue({ data: [{ id: FORM, fields, is_active: true }], error: null });
    mockGetUser.mockResolvedValue({ data: { user: null } });
    const send = (responses: unknown) => formsPOST(post("/api/forms", { action: "submit_response", formId: FORM, responses }, { "idempotency-key": OTHER }));
    const wrong = await send({ n: " ", p: "123" });
    expect([wrong.status, (await wrong.json()).errors]).toEqual([422, { n: "required", p: "phone" }]);
    expect(calls).toHaveLength(0);
    const right = await send({ n: "مينا", p: "+20 100 123 4567", status: "accepted" });
    expect([right.status, await right.json()]).toEqual([200, { success: true, id: OTHER }]);
    expect(ops().find(([op]) => op === "insert")?.[1][0]).toEqual({ id: OTHER, form_id: FORM, responses: { n: "مينا", p: "01001234567" } });
  });

  it.each(["update_form", "set_active", "delete_form"])("%s is for the owner only", async (action) => {
    mockGetUser.mockResolvedValue({ data: { user: null } });
    const body = { action, formId: FORM, title: "ع", fields: [{ id: "a", label: "س", type: "text" }], active: false };
    expect((await formsPOST(post("/api/forms", body))).status).toBe(401);
    signedIn();
    nextResult = () => ({ data: null, error: null });
    expect((await formsPOST(post("/api/forms", body))).status).toBe(404);
    expect(ops()).toContainEqual(["eq", ["user_id", ME]]);
    nextResult = () => ({ data: { id: FORM }, error: null });
    expect((await formsPOST(post("/api/forms", body))).status).toBe(200);
  });

  it("marks an answer; before the migration it says that it is not ready", async () => {
    signedIn();
    const mark = (status: string) => formsPOST(post("/api/forms", { action: "mark_response", responseId: OTHER, status, note: "<b>دفع</b>" }));
    nextResult = () => ({ data: { id: OTHER }, error: null });
    expect((await mark("accepted")).status).toBe(200);
    expect(ops().find(([op]) => op === "update")?.[1][0]).toEqual({ status: "accepted", note: "دفع" });
    expect((await mark("owner")).status).toBe(400);
    nextResult = () => ({ data: null, error: { code: "PGRST204" } });
    expect((await (await mark("seen")).json()).code).toBe("not_ready");
  });

  it("lists the answers without their status while the column does not exist", async () => {
    signedIn();
    nextResult = (table, done) =>
      table === "church_forms"
        ? { data: { id: FORM, user_id: ME }, error: null }
        : String(done.find(([op]) => op === "select")?.[1][0]).includes("status")
          ? { data: null, error: { code: "42703" } }
          : { data: [{ id: OTHER }], error: null };
    const body = await (await formsGET(new Request(`${ORIGIN}/api/forms?id=${FORM}`))).json();
    expect(body).toMatchObject({ marks: false, owner: true, responses: [{ id: OTHER }] });
  });
});

describe("a box of questions", () => {
  const sent = () => mockRpc.mock.calls.map(([name, args]) => [name, args]);
  const send = (extra: object) => sarahaPOST(post("/api/saraha", { action: "send_message", linkId: LINK, content: "سؤال مهم جدًا", ...extra }));

  it("refuses an insult, and lets a cry for help arrive with an answer at once", async () => {
    mockRpc.mockResolvedValue({ data: true, error: null });
    const insult = await send({ content: "يا ابن الكلب يا حمار" });
    expect([insult.status, (await insult.json()).code]).toEqual([422, "blocked"]);
    expect(mockRpc).not.toHaveBeenCalled();
    expect(await (await send({ content: "انا عايز اموت" })).json()).toMatchObject({ success: true, crisis: true });
  });

  it("sends a digest of the device, another in every box, never the device's own number", async () => {
    mockRpc.mockResolvedValue({ data: true, error: null });
    await send({ device: OTHER, name: "مينا" });
    await sarahaPOST(post("/api/saraha", { action: "send_message", linkId: FORM, content: "سؤال مهم جدًا", device: OTHER }));
    const [a, b] = sent().map(([, args]) => args as { p_sender: string; p_name: string | null });
    expect(a.p_sender).toMatch(/^[0-9a-f]{40}$/);
    expect(a.p_sender).not.toBe(b.p_sender);
    expect([a.p_name, b.p_name]).toEqual(["مينا", null]);
    expect(JSON.stringify(sent())).not.toContain(OTHER);
  });

  it("works with the functions of before the migrations", async () => {
    mockRpc.mockImplementation(async (_name, args) => ("p_id" in args ? { data: null, error: { code: "PGRST202" } } : { data: true, error: null }));
    expect((await send({})).status).toBe(200);
    expect(mockRpc).toHaveBeenCalledTimes(3);
  });

  it("only the owner answers, shows, hides and blocks", async () => {
    mockGetUser.mockResolvedValue({ data: { user: null } });
    for (const action of ["update_message", "block_sender", "unblock_all", "report_message", "update_link", "delete_link"])
      expect((await sarahaPOST(post("/api/saraha", { action, messageId: OTHER, linkId: LINK, reply: "رد" }))).status).toBe(401);
    mockGetUser.mockResolvedValue({ data: { user: { id: ME } } });
    nextResult = () => ({ data: { id: OTHER }, error: null });
    expect((await sarahaPOST(post("/api/saraha", { action: "update_message", messageId: OTHER, reply: " ربنا معاك ", public: true }))).status).toBe(200);
    const ops = calls.at(-1)!.ops;
    expect(ops.find(([op]) => op === "update")?.[1][0]).toMatchObject({ reply_text: "ربنا معاك", is_public: true, is_read: true });
    expect(ops).toContainEqual(["eq", ["servant_id", ME]]);
  });

  it("gives a sender the answers to known ids only", async () => {
    mockRpc.mockResolvedValue({ data: [{ id: OTHER, reply_text: "رد" }], error: null });
    const res = await sarahaGET(new Request(`${ORIGIN}/api/saraha?replies=${OTHER},x,1`));
    expect(await res.json()).toEqual({ success: true, replies: [{ id: OTHER, reply_text: "رد" }] });
    expect(mockRpc).toHaveBeenCalledWith("get_saraha_replies", { p_ids: [OTHER] });
  });
});
