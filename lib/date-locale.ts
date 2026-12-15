/** BCP-47 tag for dates and times: Coptic has no Intl data, so it uses the English format like its UI strings. */
export function dateLocale(locale: string): string {
  return locale === "ar" ? "ar-EG" : "en-GB";
}
