import EN from "./labels-en.json";

/** English (or Coptic-UI) name of a label that lives in Arabic data files; the Arabic itself when unknown. */
export function labelFor(ar: string, locale: string): string {
  return locale === "ar" ? ar : ((EN as Record<string, string>)[ar] ?? ar);
}
