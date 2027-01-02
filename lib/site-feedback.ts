// lib/site-feedback.ts — "Notes and suggestions" (the button on every page): what is sent and how it is cleaned. Pure; the
// browser builds it and the server cleans it again, because the body is untrusted.
import { contactEmail } from "@/lib/contact";
import { redact, safeRoute } from "@/lib/errors/report";

export const FEEDBACK_KINDS = ["text", "bug", "idea", "design", "other"] as const;
export type FeedbackKind = (typeof FEEDBACK_KINDS)[number];
export const FEEDBACK_STATUSES = ["new", "resolved", "spam"] as const;
export type FeedbackStatus = (typeof FEEDBACK_STATUSES)[number];
export const FEEDBACK_LIMITS = { message: 2000, contact: 120, screenshot: 400_000, body: 450_000 } as const;

const CONTEXT_LIMITS = { route: 300, title: 160, place: 200, selection: 400, locale: 5, viewport: 20, app: 20, online: 8, userAgent: 300, time: 40 } as const;
/** Where the visitor was. Empty when they turned it off. */
export type FeedbackContext = Partial<Record<keyof typeof CONTEXT_LIMITS, string>>;
export const CONTEXT_KEYS = Object.keys(CONTEXT_LIMITS) as (keyof FeedbackContext)[];

export interface SiteFeedback {
  category: FeedbackKind;
  message: string;
  contact: string;
  context: FeedbackContext;
  screenshot: string | null;
  spam: boolean;
}
export interface FeedbackItem {
  id: string;
  category: FeedbackKind;
  message: string;
  contact: string | null;
  context: FeedbackContext;
  status: FeedbackStatus;
  created_at: string;
  has_screenshot: boolean;
}

const CONTROL = /[\u0000-\u0008\u000b-\u001f\u007f]/g;
const text = (v: unknown, max: number) => (typeof v === "string" ? v.slice(0, max * 2).replace(CONTROL, " ").trim().slice(0, max) : "");
const PICTURE = /^data:image\/(?:jpeg|png|webp);base64,[A-Za-z0-9+/]+={0,2}$/;

/** What robots do and people do not: the hidden field, a form sent in a moment, a heap of links. Kept apart, never lost. */
export function looksLikeSpam(raw: Record<string, unknown>, message: string): boolean {
  const elapsed = Number(raw.elapsed);
  return Boolean(raw.website) || !(elapsed >= 1500) || (message.match(/https?:\/\/|www\./gi)?.length ?? 0) > 3 || /(.)\1{40}/u.test(message);
}

/** `null` when it is not feedback at all. */
export function cleanFeedback(input: unknown): SiteFeedback | null {
  if (!input || typeof input !== "object" || Array.isArray(input)) return null;
  const raw = input as Record<string, unknown>;
  const category = FEEDBACK_KINDS.find((k) => k === raw.category);
  const message = text(raw.message, FEEDBACK_LIMITS.message);
  if (!category || message.length < 3) return null;
  const given = (raw.context && typeof raw.context === "object" ? raw.context : {}) as Record<string, unknown>;
  const context: FeedbackContext = {};
  for (const key of CONTEXT_KEYS) {
    const value = redact(text(key === "route" && given.route ? safeRoute(String(given.route)) : given[key], CONTEXT_LIMITS[key]));
    if (value) context[key] = value;
  }
  const shot = typeof raw.screenshot === "string" && raw.screenshot.length <= FEEDBACK_LIMITS.screenshot && PICTURE.test(raw.screenshot) ? raw.screenshot : null;
  return { category, message, contact: text(raw.contact, FEEDBACK_LIMITS.contact), context, screenshot: shot, spam: looksLikeSpam(raw, message) };
}

/**
 * Called in the browser when the window opens: the page, what it shows now ([data-place]: a chapter, a hymn, an hour, a
 * slide) and the words that were selected. Nothing that says who the visitor is.
 */
export function currentContext(): FeedbackContext {
  const shown = [...document.querySelectorAll<HTMLElement>("[data-place]")].filter((e) => {
    const box = e.getBoundingClientRect();
    return box.width > 0 && box.bottom > 80 && box.top < innerHeight * 0.7;
  });
  const standalone = matchMedia("(display-mode: standalone)").matches || (navigator as Navigator & { standalone?: boolean }).standalone === true;
  return {
    route: safeRoute(location.href),
    title: (document.querySelector("h1")?.textContent || document.title).trim(),
    place: [...new Set(shown.slice(0, 3).map((e) => e.dataset.place ?? ""))].filter(Boolean).join(" · "),
    selection: getSelection()?.toString().trim() ?? "",
    locale: document.documentElement.lang,
    viewport: `${innerWidth}×${innerHeight}`,
    app: standalone ? "installed" : "browser",
    online: navigator.onLine ? "online" : "offline",
    userAgent: navigator.userAgent,
  };
}

export const feedbackRows = (f: Pick<SiteFeedback, "category" | "message" | "contact" | "context">): [string, string][] => [
  ["Kind", f.category],
  ["Message", f.message],
  ["Contact", f.contact || "—"],
  ...CONTEXT_KEYS.flatMap((k): [string, string][] => (f.context[k] ? [[k, f.context[k]]] : [])),
];

/** When neither the table nor the mail service is there: the visitor's own mail app, filled in. */
export function feedbackMailto(f: Pick<SiteFeedback, "category" | "message" | "contact" | "context">): string {
  const body = feedbackRows(f).map(([k, v]) => `${k}: ${v}`).join("\n").slice(0, 1600);
  return `mailto:${contactEmail()}?subject=${encodeURIComponent(`[Abouna Faltaous] Feedback: ${f.category}`)}&body=${encodeURIComponent(body)}`;
}
