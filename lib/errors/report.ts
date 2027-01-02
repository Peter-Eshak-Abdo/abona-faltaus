// lib/errors/report.ts — "Report issue": what is sent, and what is never sent. Pure and shared by the browser (which
// builds the report) and the server (which cleans it again: the body is untrusted).
import { contactEmail } from "@/lib/contact";

/** What the screen knows about the failure when the visitor presses "Report issue". */
export interface IssueContext {
  code: string;
  /** Technical summary (an exception's name and text). Cleaned before it leaves the device. */
  summary?: string;
  component?: string;
  /** What the visitor was doing, e.g. "signup". */
  action?: string;
}

export interface IssueReport {
  code: string;
  summary: string;
  component: string;
  action: string;
  route: string;
  time: string;
  locale: string;
  theme: string;
  online: boolean;
  viewport: string;
  userAgent: string;
  note: string;
}

const LIMITS: Record<Exclude<keyof IssueReport, "online">, number> = {
  code: 60,
  summary: 500,
  component: 80,
  action: 120,
  route: 300,
  time: 40,
  locale: 5,
  theme: 40,
  viewport: 20,
  userAgent: 300,
  note: 1000,
};

const SECRET_NAME = "pass(?:word|wd|code)?|pwd|secret|token|api[-_]?key|apikey|authorization|cookie|session|credential|code[-_]verifier|otp|كلمة المرور|الباسورد|الرقم السري";
const RULES: [RegExp, string][] = [
  // JSON web tokens, Supabase cookies, bearer headers, provider keys, then "name: value" pairs of every kind.
  [/eyJ[\w-]{5,}\.[\w-]+(?:\.[\w-]*)?/g, "[removed]"],
  [/\bsb-[\w.-]+=[^\s;]+/gi, "[removed]"],
  [/\b(bearer|basic)\s+[\w.~+/=-]+/gi, "$1 [removed]"],
  [/\b(?:sk|pk|re|sb|gh[opsu]|AIza|xox[bp])[-_][\w-]{10,}|\bAIza[\w-]{20,}/g, "[removed]"],
  [new RegExp(`(["']?[\\w-]{0,30}(?:${SECRET_NAME})[\\w-]{0,30}["']?\\s{0,3}[:=]\\s{0,3})(?:"[^"]*"|'[^']*'|[^\\s,;&}]+)`, "gi"), "$1[removed]"],
];

/** Removes passwords, cookies and tokens from a text, whatever put them there. */
export function redact(text: string): string {
  return RULES.reduce((s, [re, to]) => s.replace(re, to), text);
}

const SAFE_PARAM = /^(?:stage|tab|book|chapter|b|c|v|day|date|lang|section|page|error|hymn|hour|slide|part)$/;
/** Path plus the few query parameters that say where the visitor was. The rest (codes, tokens) and the hash go. */
export function safeRoute(href: string): string {
  let url: URL;
  try {
    url = new URL(href, "https://site.invalid");
  } catch {
    return "/";
  }
  const query = [...url.searchParams].filter(([k, v]) => SAFE_PARAM.test(k) && v.length <= 40).map(([k, v]) => `${k}=${encodeURIComponent(v)}`);
  return redact(url.pathname) + (query.length ? `?${query.join("&")}` : "");
}

const CONTROL = /[\u0000-\u0008\u000b-\u001f\u007f]/g;
const clean = (v: unknown, max: number): string => (typeof v === "string" ? redact(v.slice(0, max * 2)).replace(CONTROL, " ").trim().slice(0, max) : "");

/** Egypt time, e.g. "2026-12-18 21:05:09 (Africa/Cairo)". */
export function egyptTime(now: Date = new Date()): string {
  return `${new Intl.DateTimeFormat("sv-SE", { timeZone: "Africa/Cairo", dateStyle: "short", timeStyle: "medium" }).format(now)} (Africa/Cairo)`;
}

/** Whatever arrives becomes a bounded, clean report. `null` when it is not a report at all. */
export function cleanReport(input: unknown): IssueReport | null {
  if (!input || typeof input !== "object" || Array.isArray(input)) return null;
  const raw = input as Record<string, unknown>;
  const text = (k: keyof typeof LIMITS) => clean(raw[k], LIMITS[k]);
  if (!text("code")) return null;
  return {
    code: text("code").replace(/[^\w.-]/g, ""),
    summary: text("summary"),
    component: text("component"),
    action: text("action"),
    route: safeRoute(text("route") || "/").slice(0, LIMITS.route),
    time: text("time"),
    locale: text("locale"),
    theme: text("theme"),
    online: raw.online !== false,
    viewport: text("viewport"),
    userAgent: text("userAgent"),
    note: text("note"),
  };
}

/** Called in the browser. */
export function buildReport(context: IssueContext, note = ""): IssueReport {
  const root = document.documentElement;
  const report = cleanReport({
    ...context,
    code: context.code || "app.unknown",
    note,
    route: window.location.href,
    time: egyptTime(),
    locale: root.lang || "ar",
    theme: [root.dataset.liturgical, root.classList.contains("dark") ? "dark" : "light"].filter(Boolean).join(" / "),
    online: navigator.onLine,
    viewport: `${window.innerWidth}×${window.innerHeight}`,
    userAgent: navigator.userAgent,
  });
  return report as IssueReport;
}

export const reportRows = (r: IssueReport): [string, string][] => [
  ["Error", r.code],
  ["What the visitor wrote", r.note || "—"],
  ["Page", r.route],
  ["Component", r.component || "—"],
  ["Action", r.action || "—"],
  ["Summary", r.summary || "—"],
  ["Egypt time", r.time],
  ["Language", r.locale],
  ["Theme", r.theme || "—"],
  ["Connection", r.online ? "online" : "offline"],
  ["Screen", r.viewport],
  ["Browser", r.userAgent],
];

export const reportSubject = (r: IssueReport): string => `[Abouna Faltaous] Problem: ${r.code} — ${r.route}`;

/** For when the site cannot send e-mail itself: the visitor's own mail app, filled in. */
export function reportMailto(r: IssueReport): string {
  const body = reportRows(r)
    .map(([k, v]) => `${k}: ${v}`)
    .join("\n")
    .slice(0, 1600);
  return `mailto:${contactEmail()}?subject=${encodeURIComponent(reportSubject(r))}&body=${encodeURIComponent(body)}`;
}
