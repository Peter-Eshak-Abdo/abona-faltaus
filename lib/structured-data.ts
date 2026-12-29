// lib/structured-data.ts — schema.org data (JSON-LD) written into the HTML of the pages.
import { localizedPath, routeCopy, type RouteKey } from "@/lib/route-metadata";
import { SITE_URL } from "@/lib/site";

const ID = `${SITE_URL}/#site`;

/** The site itself: on every page. */
export function siteData(locale: string) {
  const ar = locale === "ar";
  return {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "WebSite",
        "@id": ID,
        url: SITE_URL,
        name: ar ? "أبونا فلتاؤس السرياني" : "Abouna Faltaous",
        alternateName: ar ? "Abouna Faltaous" : "أبونا فلتاؤس السرياني",
        inLanguage: ["ar", "en", "cop"],
        publisher: { "@id": `${SITE_URL}/#publisher` },
      },
      { "@type": "Organization", "@id": `${SITE_URL}/#publisher`, name: "أبونا فلتاؤس السرياني", url: SITE_URL, logo: `${SITE_URL}/images/logo.webp` },
    ],
  };
}

/** One page: what it is about, its language, and its place under the home page. */
export function pageData(route: RouteKey, locale: string) {
  const { title, description, lang } = routeCopy(route, locale);
  const url = SITE_URL + localizedPath(route, locale);
  const home = SITE_URL + localizedPath("/", locale);
  const parent = (route === "/community/guidelines" ? "/community" : null) as RouteKey | null;
  const trail = [
    { name: lang === "ar" ? "الرئيسية" : "Home", item: home },
    ...(parent ? [{ name: routeCopy(parent, locale).title, item: SITE_URL + localizedPath(parent, locale) }] : []),
    { name: title, item: url },
  ];
  return {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "WebPage",
        "@id": url,
        url,
        name: title,
        description,
        inLanguage: lang,
        isPartOf: { "@id": ID },
        // Coptic is one of the texts of these pages, whatever the language of the interface is.
        ...(["/liturgies", "/tasbeha", "/bible", "/readings", "/daily-verse"].includes(route) && { about: { "@type": "Thing", name: "Coptic Orthodox Church", alternateName: ["الكنيسة القبطية الأرثوذكسية", "Ϯⲉⲕⲕⲗⲏⲥⲓⲁ ⲛ̀ⲣⲉⲙⲛ̀ⲭⲏⲙⲓ"] } }),
      },
      { "@type": "BreadcrumbList", itemListElement: trail.map((t, i) => ({ "@type": "ListItem", position: i + 1, ...t })) },
    ],
  };
}
