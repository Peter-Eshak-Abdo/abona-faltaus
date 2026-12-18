/** /api/report-issue and the mailer behind it: cleaned, bounded, rate limited, and never an exception for the visitor. */
import { POST } from "@/app/api/report-issue/route";
import { escapeHtml, headerText, mailConfigured, renderMail, sendOwnerMail } from "@/lib/mailer";
import { __resetRateLimitsForTests } from "@/lib/rate-limit";

const sendMail = jest.fn();
jest.mock("nodemailer", () => ({ createTransport: jest.fn(() => ({ sendMail: (...a: unknown[]) => sendMail(...a), close: jest.fn() })) }));

const KEY = "0f8fad5b-d9cb-469f-a165-70867728950e";
const post = (body: unknown, headers: Record<string, string> = {}) =>
  POST(new Request("https://site.example/api/report-issue", { method: "POST", headers: { "Content-Type": "application/json", ...headers }, body: typeof body === "string" ? body : JSON.stringify(body) }));
const report = { code: "audio.file", summary: "password=abc123 MEDIA_ERR", route: "/al7an?code=zz", note: "<img src=x onerror=1>", time: "t", online: true };

const realFetch = global.fetch;
const env = { ...process.env };
beforeEach(() => {
  __resetRateLimitsForTests();
  jest.spyOn(console, "warn").mockImplementation(() => {});
  jest.spyOn(console, "error").mockImplementation(() => {});
  process.env = { ...env, NEXT_PUBLIC_GMAIL: "owner@example.com" };
  for (const k of ["RESEND_API_KEY", "SMTP_HOST", "SMTP_USER", "SMTP_PASS", "NOTIFY_EMAIL", "MAIL_FROM"]) delete process.env[k];
});
afterEach(() => {
  global.fetch = realFetch;
  process.env = env;
  jest.restoreAllMocks();
});

describe("POST /api/report-issue", () => {
  it("sends one cleaned e-mail through Resend, with the queue's key", async () => {
    process.env.RESEND_API_KEY = "test";
    const calls: RequestInit[] = [];
    global.fetch = jest.fn(async (_u, init) => (calls.push(init as RequestInit), new Response("{}"))) as never;
    const res = await post(report, { "Idempotency-Key": KEY });
    expect(res.status).toBe(200);
    expect((calls[0].headers as Record<string, string>)["Idempotency-Key"]).toBe(KEY);
    const mail = JSON.parse(calls[0].body as string);
    expect(mail.to).toEqual(["owner@example.com"]);
    expect(mail.subject).toContain("audio.file");
    expect(calls[0].body).not.toContain("abc123");
    expect(mail.html).not.toContain("<img");
    expect(mail.html).toContain("&lt;img");
    expect(mail.text).toContain("Page: /al7an\n");
  });

  it("asks the visitor's own mail app to send it when no mail service is set up, or it fails", async () => {
    expect(await (await post(report)).json()).toMatchObject({ error: "mail_unavailable", code: "not_configured" });
    process.env.RESEND_API_KEY = "test";
    global.fetch = jest.fn(async () => new Response("no", { status: 500 })) as never;
    const res = await post(report);
    expect([res.status, (await res.json()).code]).toEqual([503, "failed"]);
  });

  it("refuses junk, other sites, and floods", async () => {
    expect((await post("{")).status).toBe(400);
    expect((await post({})).status).toBe(400);
    expect((await post("x".repeat(9000))).status).toBe(413);
    expect((await post(report, { "sec-fetch-site": "cross-site" })).status).toBe(403);
    __resetRateLimitsForTests();
    const codes = [];
    for (let i = 0; i < 6; i++) codes.push((await post(report)).status);
    expect(codes[5]).toBe(429);
  });
});

describe("mailer", () => {
  it("uses SMTP when that is what is configured, and never throws", async () => {
    Object.assign(process.env, { SMTP_HOST: "smtp.example.com", SMTP_USER: "u@example.com", SMTP_PASS: "p" });
    expect(mailConfigured()).toBe(true);
    sendMail.mockResolvedValueOnce({});
    expect(await sendOwnerMail({ subject: "a\r\nBcc: x@example.com", rows: [["k", "v"]], replyTo: "bad,<x>" })).toBe("sent");
    const mail = sendMail.mock.calls[0][0];
    expect(mail).toMatchObject({ to: "owner@example.com", subject: "a Bcc: x@example.com" });
    expect(mail.replyTo).toBeUndefined();
    sendMail.mockRejectedValueOnce(new Error("refused"));
    expect(await sendOwnerMail({ subject: "a", rows: [] })).toBe("failed");
  });

  it("escapes what visitors write", () => {
    expect(escapeHtml(`<a href="x">'&`)).toBe("&lt;a href=&quot;x&quot;&gt;&#39;&amp;");
    expect(headerText("a\u0000\n b")).toBe("a b");
    expect(renderMail({ subject: "<s>", rows: [["<k>", "<v>"]] }).html).not.toMatch(/<[skv]>/);
  });
});
