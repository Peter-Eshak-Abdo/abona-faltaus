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

/**
 * API error texts are written in Arabic. Show them to Arabic readers; everyone else gets the translated
 * `fallback` of the screen they are on.
 */
export function serverMessage(message: unknown, fallback: string): string {
  if (typeof message !== "string" || !message) return fallback;
  const arabicPage = typeof window === "undefined" || localeFromPath(window.location.pathname) === "ar";
  return arabicPage || !/[\u0621-\u064A]/.test(message) ? message : fallback;
}
