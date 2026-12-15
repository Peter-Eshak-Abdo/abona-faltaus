import { localeFromPath } from "@/lib/url-locale";
// Safe message extraction for `catch (err)` (err is `unknown` under strict TypeScript).
export function errorMessage(err: unknown, fallback = "حدث خطأ غير متوقع"): string {
  if (err instanceof Error && err.message) return err.message;
  if (typeof err === "string" && err) return err;
  if (err && typeof err === "object" && "message" in err && typeof (err as { message: unknown }).message === "string") {
    return (err as { message: string }).message;
  }
  return fallback;
}

const ARABIC = /[\u0621-\u064A]/;
/** Wording of browsers, JSON.parse and the database, never meant for a visitor. */
const TECHNICAL = /fetch|timed? ?out|abort|network|load failed|json|token|undefined|null|violates|constraint|permission|jwt|relation/i;

/**
 * The text to show for a failed request. API error texts are written in Arabic, so Arabic readers see
 * them and everyone else gets the translated `fallback` of the screen they are on. Technical messages
 * ("Failed to fetch", "Unexpected token <") are always replaced by the fallback.
 */
export function serverMessage(message: unknown, fallback: string): string {
  if (typeof message !== "string" || !message) return fallback;
  if (ARABIC.test(message)) {
    const arabicPage = typeof window === "undefined" || localeFromPath(window.location.pathname) === "ar";
    return arabicPage ? message : fallback;
  }
  return TECHNICAL.test(message) ? fallback : message;
}
