// The admin client must be importable without secrets (CI builds, preview envs) and fail only
// when actually used.
describe("lib/supabaseAdmin (lazy)", () => {
  const saved = { ...process.env };
  afterEach(() => {
    process.env = { ...saved };
    jest.resetModules();
  });

  it("imports without env vars and throws a clear error on first use", async () => {
    delete process.env.SUPABASE_SERVICE_ROLE_KEY;
    delete process.env.SUPABASE_SERVICE_ROLE_SECRET;
    delete process.env.SUPABASE_SERVIC_ROLE_SECRET;
    let mod: typeof import("@/lib/supabaseAdmin") | undefined;
    await jest.isolateModulesAsync(async () => {
      mod = await import("@/lib/supabaseAdmin");
    });
    expect(mod).toBeDefined();
    expect(() => mod!.supabaseAdmin.from("quizzes")).toThrow(/not configured/);
  });

  it("creates the client once, with the service-role key, on first use", async () => {
    process.env.NEXT_PUBLIC_SUPABASE_URL = "https://example.supabase.co";
    process.env.SUPABASE_SERVICE_ROLE_KEY = "service-key";
    const createClient = jest.fn(() => ({ from: jest.fn(() => "builder") }));
    await jest.isolateModulesAsync(async () => {
      jest.doMock("@supabase/supabase-js", () => ({ createClient }));
      const { supabaseAdmin } = await import("@/lib/supabaseAdmin");
      expect(createClient).not.toHaveBeenCalled();
      expect(supabaseAdmin.from("x")).toBe("builder");
      supabaseAdmin.from("y");
      expect(createClient).toHaveBeenCalledTimes(1);
      expect(createClient).toHaveBeenCalledWith("https://example.supabase.co", "service-key", expect.any(Object));
    });
  });

  const jwt = (claims: object) => `h.${Buffer.from(JSON.stringify(claims)).toString("base64url")}.s`;
  const URL_ = "https://abcdefgh.supabase.co";

  it("prefers a real service key of this project over whatever stands in the first name", async () => {
    const { serviceKeys } = await import("@/lib/supabaseAdmin");
    const good = jwt({ role: "service_role", ref: "abcdefgh" });
    expect(serviceKeys(URL_, { SUPABASE_SERVICE_ROLE_KEY: jwt({ role: "anon", ref: "abcdefgh" }), SUPABASE_SERVIC_ROLE_SECRET: ` "${good}"\n` })[0]).toBe(good);
    expect(serviceKeys(URL_, { SUPABASE_SERVICE_ROLE_KEY: jwt({ role: "service_role", ref: "other" }), SUPABASE_SERVICE_ROLE_SECRET: "sb_secret_x" })[0]).toBe("sb_secret_x");
    expect(serviceKeys(URL_, {})).toEqual([]);
  });

  it("a key the database refuses is replaced by the next one, and the working one is remembered", async () => {
    const { withKeys } = await import("@/lib/supabaseAdmin");
    const log = jest.spyOn(console, "error").mockImplementation(() => undefined);
    const used: string[] = [];
    const fake = (async (_input: unknown, init?: RequestInit) => {
      const key = new Headers(init?.headers).get("apikey")!;
      used.push(key);
      return key === "new" ? new Response("[]") : new Response('{"message":"Invalid API key"}', { status: 401 });
    }) as unknown as typeof fetch;
    const send = withKeys(["old", "new"], fake);
    expect((await send("https://x")).status).toBe(200);
    expect((await send("https://x")).status).toBe(200);
    expect(used).toEqual(["old", "new", "new"]);
    // Another 401 (an expired user token) is an answer, not a reason to change keys.
    const strict = withKeys(["a", "b"], (async () => new Response('{"message":"JWT expired"}', { status: 401 })) as unknown as typeof fetch);
    expect((await strict("https://x")).status).toBe(401);
    // No key works: the refusal is returned, without going round for ever.
    expect((await withKeys(["old", "older"], fake)("https://x")).status).toBe(401);
    log.mockRestore();
  });
});
