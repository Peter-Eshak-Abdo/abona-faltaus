/** Creating an account and signing in with Google: what Supabase answers, and what the visitor is told. */
import fs from "node:fs";
import { AuthApiError, AuthRetryableFetchError, AuthWeakPasswordError } from "@supabase/supabase-js";
import { errorParam, isOAuthProvider, probeProvider, providerRefused, returnedError } from "@/lib/auth/oauth";
import { emailValid, failedRules, passwordValid } from "@/lib/auth/password-policy";
import { signUp } from "@/lib/auth/sign-up";

const form = { name: "  يوسف ماهر ", email: " Youssef@Example.COM ", password: "Abcdef1!" };
const auth = (reply: unknown) => ({ signUp: jest.fn(async () => { if (reply instanceof Error && reply.name === "TypeError") throw reply; return reply; }) });
const user = { id: "u1", identities: [{}] };
const run = async (reply: unknown) => signUp(auth(reply) as never, form);

describe("signUp", () => {
  it("creates a valid account, with a clean address and name", async () => {
    const a = auth({ data: { user, session: { access_token: "t" } }, error: null });
    expect(await signUp(a as never, form)).toEqual({ status: "signed_in" });
    expect(a.signUp).toHaveBeenCalledWith({ email: "youssef@example.com", password: form.password, options: { data: { full_name: "يوسف ماهر" } } });
  });
  it("says when the address must be confirmed first", async () => {
    expect(await run({ data: { user, session: null }, error: null })).toEqual({ status: "confirm" });
  });
  it.each([
    ["duplicate e-mail", new AuthApiError("User already registered", 422, "user_already_exists"), "auth.email_exists"],
    ["weak password", new AuthWeakPasswordError("Password should contain at least one character of each", 422, ["characters"]), "auth.weak_password"],
    ["invalid e-mail", new AuthApiError("Email address is invalid", 400, "email_address_invalid"), "auth.invalid_email"],
    ["network failure", new AuthRetryableFetchError("Failed to fetch", 0), "network.failed"],
    ["rate limit", new AuthApiError("email rate limit exceeded", 429, "over_email_send_rate_limit"), "auth.rate_limited"],
    ["sign-ups switched off", new AuthApiError("Signups not allowed for this instance", 422, "signup_disabled"), "auth.signup_disabled"],
    ["database trigger", new AuthApiError("Database error saving new user", 500, "unexpected_failure"), "auth.signup_failed"],
  ])("%s", async (_n, error, code) => {
    expect(await run({ data: { user: null, session: null }, error })).toEqual({ status: "error", code });
  });
  it("finds a taken address that Supabase hides (a user without identities)", async () => {
    expect(await run({ data: { user: { id: "x", identities: [] }, session: null }, error: null })).toEqual({ status: "error", code: "auth.email_exists" });
  });
  it("survives a thrown error", async () => {
    expect(await run(new TypeError("Failed to fetch"))).toEqual({ status: "error", code: "network.failed" });
  });
});

describe("form rules", () => {
  it("ask for exactly what this project's Supabase asks for", () => {
    expect(failedRules("")).toEqual(["length", "lower", "upper", "digit", "symbol"]);
    expect(failedRules("abc123")).toEqual(["length", "upper", "symbol"]); // what the old form accepted
    expect(failedRules("كلمةسر1!")).toEqual(["lower", "upper"]);
    for (const p of ["Abcdef1!", "aB3$aB3$", "Ab1-Ab1-", 'Ab1"Ab1"']) expect([p, passwordValid(p)]).toEqual([p, true]);
  });
  it("e-mail", () => {
    for (const e of ["a@b.co", "name.x+1@mail.example.com"]) expect([e, emailValid(e)]).toEqual([e, true]);
    for (const e of ["", "a", "a@b", "a b@c.de", "a@b..c", "a@@b.co", "@b.co", `${"a".repeat(260)}@b.co`]) expect([e, emailValid(e)]).toEqual([e, false]);
  });
});

describe("Google", () => {
  const go = (location: string | null, status = 302) => new Response(null, { status, headers: location ? { location } : {} });
  const net = (...answers: (Response | Error)[]) => jest.fn(async () => { const a = answers.shift()!; if (a instanceof Error) throw a; return a; }) as unknown as typeof fetch;
  const AUTH = "https://accounts.google.com/o/oauth2/v2/auth?client_id=x";
  const DEAD = "https://accounts.google.com/signin/oauth/error?authError=ZGVsZXRlZF9jbGllbnQ";

  it("a deleted client is seen before the visitor leaves", async () => {
    expect(await probeProvider("google", "https://p.supabase.co", net(go(AUTH), go(DEAD)))).toBe(false);
    expect(await probeProvider("google", "https://p.supabase.co", net(go(AUTH), go("https://accounts.google.com/v3/signin/identifier")))).toBe(true);
    expect(await probeProvider("google", "https://p.supabase.co", net(go(null, 400)))).toBe(false); // provider switched off
  });
  it("a check that fails never blocks signing in, and other hosts are not followed", async () => {
    expect(await probeProvider("google", "https://p.supabase.co", net(new Error("timeout")))).toBe(true);
    const f = net(go("https://evil.example/oauth/error"));
    expect(await probeProvider("google", "https://p.supabase.co", f)).toBe(true);
    expect(f).toHaveBeenCalledTimes(1);
    expect(providerRefused("google", "https://google.com.evil.example/signin/oauth/error")).toBe(false);
    expect([isOAuthProvider("google"), isOAuthProvider("constructor")]).toEqual([true, false]);
  });
  it.each([
    ["error=access_denied", "auth.oauth_cancelled"],
    ["error=access_denied&error_code=otp_expired&error_description=Email+link+is+invalid", "auth.link_expired"],
    ["error=server_error&error_description=Unable+to+exchange+external+code", "auth.oauth_failed"],
    ["error=invalid_client&error_description=deleted_client", "auth.oauth_misconfigured"],
    ["error=oauth_misconfigured", "auth.oauth_misconfigured"],
    ["error=%3Cscript%3E", "auth.oauth_failed"],
    ["code=abc", null],
  ])("return with %s", (query, code) => expect(returnedError(new URLSearchParams(query))).toBe(code));
  it("puts only our own word in the address", () => expect([errorParam("auth.link_expired"), errorParam("network.failed")]).toEqual(["link_expired", "oauth_failed"]));
});

describe("repository", () => {
  it("has no OAuth client id in the code", () => {
    const files = ["supabase/config.toml", "components/auth/SocialSignIn.tsx", "lib/auth/oauth.ts", ".env.example"];
    for (const f of files) expect([f, /\d{6,}-[a-z0-9]{20,}\.apps\.googleusercontent\.com/.test(fs.readFileSync(f, "utf8"))]).toEqual([f, false]);
  });
  it("the profiles trigger cannot undo a signup, and profiles are private", () => {
    const sql = fs.readFileSync("supabase/migrations/20261218010000_fix_auth_profiles_trigger.sql", "utf8");
    expect(sql).toMatch(/EXCEPTION WHEN OTHERS THEN[\s\S]*RETURN NEW;/);
    expect(sql).toMatch(/SECURITY DEFINER\s+SET search_path = ''/);
    expect(sql).not.toMatch(/USING \(true\)/i);
    expect(sql).toContain("REVOKE ALL ON public.profiles FROM anon");
  });
  it("the session cookie can be read by the browser client", () => expect(fs.readFileSync("lib/supabase/server.ts", "utf8")).not.toContain("httpOnly: true"));
});
