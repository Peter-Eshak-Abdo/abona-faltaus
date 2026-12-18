/** The problem report: nothing secret ever leaves, whatever the page or the visitor put in it. */
import { cleanReport, egyptTime, redact, reportMailto, safeRoute } from "@/lib/errors/report";

const JWT = "eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxMjM0NTY3ODkwIn0.dozjgNryP4J3jVmNHl0w5N_XgL0n3I9PlFUP0THsR8U";

describe("redaction", () => {
  it.each([
    ["JWT", `failed with ${JWT}`, JWT],
    ["bearer", "Authorization: Bearer abc.def-123", "abc.def-123"],
    ["supabase cookie", "sb-xyz-auth-token=base64-abcdef; theme=gold", "base64-abcdef"],
    ["json password", '{"password":"Secret1!","n":"a"}', "Secret1!"],
    ["password with spaces around", "password = hunter2", "hunter2"],
    ["access token in a query", "/x?access_token=qwerty&y=1", "qwerty"],
    ["refresh token", "refresh_token: zzz9", "zzz9"],
    ["api key", "apikey: 12345abc", "12345abc"],
    ["Arabic", "كلمة المرور: سر123", "سر123"],
    ["cookie header", "cookie: a=b", "a=b"],
  ])("%s", (_n, text, secret) => expect(redact(text)).not.toContain(secret));

  it("leaves ordinary text alone", () => {
    const text = "TypeError: Cannot read properties of undefined (reading 'chapter') — ضغطت على اللحن";
    expect(redact(text)).toBe(text);
  });

  it("stays fast on hostile input", () => {
    const t = Date.now();
    for (const s of ["eyJ".repeat(700), "password".repeat(250), "a-".repeat(1000), '"'.repeat(2000)]) for (let i = 0; i < 20; i++) redact(s);
    expect(Date.now() - t).toBeLessThan(1_500);
  });
});

it("the route keeps the place and drops codes, tokens and the hash", () => {
  expect(safeRoute("https://x.app/en/bible?book=3&chapter=2&code=SECRET&token_hash=abc#access_token=T")).toBe("/en/bible?book=3&chapter=2");
  expect(safeRoute("http://[")).toBe("/");
});

describe("cleanReport", () => {
  it("refuses what is not a report and bounds the rest", () => {
    for (const bad of [null, 1, "x", [], {}, { code: "" }]) expect(cleanReport(bad)).toBeNull();
    const r = cleanReport({ code: "audio.tts<script>", note: `p ${"ن".repeat(5000)}`, summary: `x\u0000 ${JWT}`, userAgent: 5, online: false, cookies: "all", password: "p" });
    expect(r).toMatchObject({ code: "audio.ttsscript", online: false, userAgent: "" });
    expect(r!.note.length).toBeLessThanOrEqual(1000);
    expect(JSON.stringify(r)).not.toContain("eyJ");
    expect(Object.keys(r!)).not.toContain("cookies");
    expect(Object.keys(r!)).not.toContain("password");
  });

  it("writes Egypt time and a ready message for the visitor's mail app", () => {
    expect(egyptTime(new Date("2026-12-18T19:05:09Z"))).toBe("2026-12-18 21:05:09 (Africa/Cairo)");
    process.env.NEXT_PUBLIC_GMAIL = "owner@example.com";
    const link = reportMailto(cleanReport({ code: "network.failed", route: "/al7an", note: "سؤال & جواب" })!);
    expect(link.startsWith("mailto:owner@example.com?subject=")).toBe(true);
    expect(decodeURIComponent(link)).toContain("سؤال & جواب");
    expect(link).not.toMatch(/[\s<>]/);
  });
});
