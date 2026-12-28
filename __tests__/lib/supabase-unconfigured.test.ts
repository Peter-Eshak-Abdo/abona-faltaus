/** @jest-environment jsdom */
// A deployment without the Supabase settings must still open: the header reads the session on every page.
test("the browser client is created without its settings", async () => {
  const { NEXT_PUBLIC_SUPABASE_URL: url, NEXT_PUBLIC_SUPABASE_ANON_KEY: key } = process.env;
  delete process.env.NEXT_PUBLIC_SUPABASE_URL;
  delete process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  jest.resetModules();
  try {
    const { getSupabaseClient } = await import("@/lib/supabase");
    expect(typeof getSupabaseClient().auth.getSession).toBe("function");
  } finally {
    if (url) process.env.NEXT_PUBLIC_SUPABASE_URL = url;
    if (key) process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = key;
  }
});
