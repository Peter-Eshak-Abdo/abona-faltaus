// The admin client must be importable without secrets (CI builds, preview envs) and fail only
// when actually used.
describe("lib/supabaseAdmin (lazy)", () => {
  const saved = { ...process.env };
  afterEach(() => {
    process.env = { ...saved };
    jest.resetModules();
  });

  it("imports without env vars and throws a clear error on first use", () => {
    delete process.env.SUPABASE_SERVICE_ROLE_KEY;
    delete process.env.SUPABASE_SERVICE_ROLE_SECRET;
    delete process.env.SUPABASE_SERVIC_ROLE_SECRET;
    let mod: typeof import("@/lib/supabaseAdmin") | undefined;
    jest.isolateModules(() => {
      mod = require("@/lib/supabaseAdmin");
    });
    expect(mod).toBeDefined();
    expect(() => mod!.supabaseAdmin.from("quizzes")).toThrow(/not configured/);
  });

  it("creates the client once, with the service-role key, on first use", () => {
    process.env.NEXT_PUBLIC_SUPABASE_URL = "https://example.supabase.co";
    process.env.SUPABASE_SERVICE_ROLE_KEY = "service-key";
    const createClient = jest.fn(() => ({ from: jest.fn(() => "builder") }));
    jest.isolateModules(() => {
      jest.doMock("@supabase/supabase-js", () => ({ createClient }));
      const { supabaseAdmin } = require("@/lib/supabaseAdmin");
      expect(createClient).not.toHaveBeenCalled();
      expect(supabaseAdmin.from("x")).toBe("builder");
      supabaseAdmin.from("y");
      expect(createClient).toHaveBeenCalledTimes(1);
      expect(createClient).toHaveBeenCalledWith("https://example.supabase.co", "service-key", expect.any(Object));
    });
  });
});
