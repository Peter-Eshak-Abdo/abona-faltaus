import { defineRouting } from "next-intl/routing";

export const locales = ["ar", "en", "cop"] as const;
export type AppLocale = (typeof locales)[number];

export const routing = defineRouting({
  locales,
  defaultLocale: "ar",
  localePrefix: "as-needed",
  localeDetection: true,
});

/** Only Arabic: Coptic is written left to right, and so is the English the `cop` interface falls back to. */
export function isRtlLocale(locale: string): boolean {
  return locale === "ar";
}

export function htmlLang(locale: string): string {
  if (locale === "cop") return "cop";
  if (locale === "en") return "en";
  return "ar";
}
