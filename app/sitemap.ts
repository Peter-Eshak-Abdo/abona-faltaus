import type { MetadataRoute } from "next";
import { indexableRoutes, languageAlternates, localizedPath } from "@/lib/route-metadata";
import { SITE_URL } from "@/lib/site";

/** Every page that search engines may show, in Arabic and English, each naming the other. */
export default function sitemap(): MetadataRoute.Sitemap {
  return indexableRoutes().flatMap((route) => {
    const languages = Object.fromEntries(Object.entries(languageAlternates(route)).map(([lang, path]) => [lang, SITE_URL + path]));
    return ["ar", "en"].map((locale) => ({
      url: SITE_URL + localizedPath(route, locale),
      changeFrequency: ["/", "/readings", "/daily-verse", "/liturgies", "/tasbeha", "/synaxarium"].includes(route) ? ("daily" as const) : ("weekly" as const),
      priority: route === "/" ? 1 : 0.7,
      alternates: { languages },
    }));
  });
}
