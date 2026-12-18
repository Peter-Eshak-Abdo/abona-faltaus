/** Every failure has a clear text and steps in both languages, and what is caught lands on the right entry. */
import fs from "node:fs";
import path from "node:path";
import { ACTION_HREF, ACTION_LABEL, classifyError, ERROR_CATALOG, errorCopy, type ErrorArea, type ErrorCode } from "@/lib/errors/error-catalog";

const ARABIC = /[ء-ي]/;

describe("catalogue", () => {
  it.each(Object.keys(ERROR_CATALOG) as ErrorCode[])("%s explains itself in Arabic and English", (code) => {
    const { ar, en, action } = ERROR_CATALOG[code];
    expect(ar.title).toMatch(ARABIC);
    expect(`${en.title}${en.steps}`).not.toMatch(ARABIC);
    expect(ar.steps.length).toBeGreaterThanOrEqual(2);
    expect(ar.steps).toHaveLength(en.steps.length);
    for (const s of [...ar.steps, ...en.steps]) expect(s.trim().length).toBeGreaterThan(8);
    if (action !== "none") expect(ACTION_LABEL[action].ar).toMatch(ARABIC);
    if (action !== "none" && action !== "retry" && action !== "reload") expect(ACTION_HREF[action]).toMatch(/^\//);
  });

  it("covers every kind of failure and gives Coptic readers the English text", () => {
    const groups = new Set(Object.keys(ERROR_CATALOG).map((c) => c.split(".")[0]));
    expect([...groups].sort()).toEqual(["ai", "app", "audio", "auth", "network", "server"]);
    expect(errorCopy("network.offline", "cop")).toBe(ERROR_CATALOG["network.offline"].en);
  });
});

describe("classification", () => {
  const err = (name: string, message: string) => Object.assign(new Error(message), { name });
  const cases: [string, unknown, ErrorArea, ErrorCode][] = [
    ["code", { code: "user_already_exists", status: 422, message: "User already registered" }, "signup", "auth.email_exists"],
    ["old answer without a code", { status: 400, message: "User already registered" }, "signup", "auth.email_exists"],
    ["weak password", { code: "weak_password", status: 422, message: "Password should contain at least one character of each" }, "signup", "auth.weak_password"],
    ["bad email", { code: "email_address_invalid", status: 400, message: "Email address is invalid" }, "signup", "auth.invalid_email"],
    ["email text only", { status: 422, message: "Unable to validate email address: invalid format" }, "signup", "auth.invalid_email"],
    ["trigger failure", { code: "unexpected_failure", status: 500, message: "Database error saving new user" }, "signup", "auth.signup_failed"],
    ["not confirmed", { code: "email_not_confirmed", status: 400, message: "Email not confirmed" }, "signin", "auth.email_unconfirmed"],
    ["wrong password", { code: "invalid_credentials", status: 400, message: "Invalid login credentials" }, "signin", "auth.invalid_credentials"],
    ["rate limit", { status: 429, message: "x" }, "signin", "auth.rate_limited"],
    ["Supabase not reached", { name: "AuthRetryableFetchError", status: 0, message: "Failed to fetch" }, "signup", "network.failed"],
    ["deleted client", { code: "", message: "deleted_client" }, "oauth", "auth.oauth_misconfigured"],
    ["fetch", new TypeError("Failed to fetch"), "server", "network.failed"],
    ["Safari fetch", new TypeError("Load failed"), "tts", "network.failed"],
    ["timeout", err("TimeoutError", "signal timed out"), "ai", "network.timeout"],
    ["autoplay", err("NotAllowedError", "play() failed"), "audio", "audio.blocked"],
    ["old build", err("ChunkLoadError", "Loading chunk 12 failed"), "app", "app.outdated"],
    ["quota of the disk", err("QuotaExceededError", "full"), "app", "app.storage_full"],
    ["daily AI limit", { status: 429, code: "daily_limit" }, "ai", "ai.quota"],
    ["AI limit", { status: 429 }, "ai", "ai.rate_limited"],
    ["AI down", { status: 503 }, "ai", "ai.unavailable"],
    ["speech down", { status: 503 }, "tts", "audio.tts"],
    ["hymn", { message: "MEDIA_ERR" }, "audio", "audio.file"],
    ["400", { status: 400 }, "server", "server.invalid"],
    ["401", { status: 401 }, "server", "auth.session_expired"],
    ["403", { status: 403 }, "server", "server.forbidden"],
    ["404", { status: 404 }, "server", "server.not_found"],
    ["500", { status: 500 }, "server", "server.error"],
    ["crash", new TypeError("Cannot read properties of undefined"), "app", "app.crash"],
    ["nothing known", undefined, "app", "app.unknown"],
  ];
  it.each(cases)("%s", (_name, value, area, expected) => expect(classifyError(value, area, true)).toBe(expected));

  it("says offline first, whatever failed", () => {
    expect(classifyError({ status: 503 }, "tts", false)).toBe("network.offline");
    expect(classifyError(err("ChunkLoadError", "Loading chunk 1 failed"), "app", false)).toBe("network.offline");
  });
});

describe("every error can be reported", () => {
  const walk = (dir: string): string[] => fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(path.join(dir, e.name)) : /\.tsx?$/.test(e.name) ? [path.join(dir, e.name)] : []));
  const read = (f: string) => fs.readFileSync(f, "utf8");

  it("toasts come from lib/toast, which adds the report button", () => {
    const direct = ["app", "components", "lib"].flatMap(walk).filter((f) => /from ["']sonner["']/.test(read(f)));
    expect(direct.map((f) => f.replace(/\\/g, "/")).sort()).toEqual(["components/errors/ReportIssueDialog.tsx", "components/ui/sonner.tsx", "lib/toast.ts"]);
  });

  it("error pages and shared failure states use the card", () => {
    for (const f of ["app/error.tsx", "app/global-error.tsx", "app/[locale]/error.tsx", "components/shell/States.tsx", "components/LoadFailed.tsx", "components/UnavailableCard.tsx", "components/liturgy-reader/LoadBoundary.tsx"])
      expect([f, /ActionableErrorCard|ErrorCardView/.test(read(f))]).toEqual([f, true]);
  });
});
