import fs from "node:fs";
import path from "node:path";
import robots from "@/app/robots";
import sitemap from "@/app/sitemap";
import { ROUTE_METADATA, routeMetadata, routeHiddenH1, type RouteKey } from "@/lib/route-metadata";
import { pageData } from "@/lib/structured-data";

const routes = Object.keys(ROUTE_METADATA) as RouteKey[];
const dirOf = (r: string) => path.join(process.cwd(), "app", "[locale]", ...r.split("/").filter(Boolean));

describe("route metadata", () => {
  it("every <title> is unique per locale", () => {
    for (const locale of ["ar", "en"]) {
      const titles = routes.map((r) => String((routeMetadata(r, locale).title as { absolute: string }).absolute));
      const dupes = titles.filter((t, i) => titles.indexOf(t) !== i);
      expect(dupes).toEqual([]);
    }
  });

  it("every route exists and has its generated layout", () => {
    for (const r of routes) {
      expect(fs.existsSync(path.join(dirOf(r), "page.tsx"))).toBe(true);
      const layout = path.join(dirOf(r), "layout.tsx");
      expect(fs.existsSync(layout)).toBe(true);
      expect(fs.readFileSync(layout, "utf8")).toContain(`const ROUTE = "${r}"`);
    }
  });

  it("builds locale-aware canonical URLs (ar has no prefix) and fills dynamic params", () => {
    expect(routeMetadata("/bible", "ar").alternates?.canonical).toBe("/bible");
    expect(routeMetadata("/bible", "en").alternates?.canonical).toBe("/en/bible");
    expect(routeMetadata("/bible/day/[code]", "ar", { code: "AB C" }).alternates?.canonical).toBe("/bible/day/AB%20C");
  });

  it("has English copy for every route, also used by the Coptic locale", () => {
    for (const r of routes) {
      for (const locale of ["en", "cop"]) {
        expect(`${r} ${(routeMetadata(r, locale).title as { absolute: string }).absolute}`).not.toMatch(/[\u0621-\u064A]/);
      }
    }
  });

  it("keeps private and per-user pages out of search engines", () => {
    for (const r of ["/admin", "/auth/login", "/auth/profile", "/settings", "/exam/quiz/quiz/[quizId]/host", "/saraha/[slug]"] as RouteKey[]) {
      expect(routeMetadata(r, "ar").robots).toEqual({ index: false, follow: true });
    }
    expect(routeMetadata("/bible", "ar").robots).toBeUndefined();
  });

  it("hidden <h1> only for routes flagged srH1", () => {
    expect(routeHiddenH1("/bible/day/[code]", "ar")).toBeTruthy();
    expect(routeHiddenH1("/bible", "ar")).toBeNull(); // its header has a visible one
    expect(routeHiddenH1("/about", "ar")).toBeNull();
  });

  it("a shared link of any page shows a picture and the page's own words", () => {
    for (const r of routes) {
      const m = routeMetadata(r, "ar");
      const title = (m.title as { absolute: string }).absolute;
      expect(m.openGraph).toMatchObject({ title, images: [{ url: "/images/og-ar.jpg", width: 1200, height: 630 }] });
      expect(m.twitter).toMatchObject({ title, card: "summary_large_image" });
    }
    for (const lang of ["ar", "en"]) expect(fs.existsSync(path.join(process.cwd(), "public", "images", `og-${lang}.jpg`))).toBe(true);
  });

  it("the sitemap has the public pages in both languages: no redirects, no private pages, each naming the other", () => {
    const entries = sitemap();
    const paths = entries.map((e) => new URL(e.url).pathname);
    expect(paths).toEqual(expect.arrayContaining(["/", "/en", "/bible", "/en/bible", "/community/guidelines"]));
    expect(new Set(paths).size).toBe(paths.length);
    expect(paths.filter((p) => /^\/ar(\/|$)|admin|auth|\[|offline|^\/(en\/)?settings/.test(p))).toEqual([]);
    expect(paths.filter((p) => p !== "/" && p.endsWith("/"))).toEqual([]);
    for (const e of entries) expect(Object.values(e.alternates?.languages ?? {})).toContain(e.url);
    expect(robots().sitemap).toMatch(/\/sitemap\.xml$/);
  });

  it("structured data names the page, its language and its place", () => {
    const [page, trail] = pageData("/readings", "en")["@graph"] as unknown as [Record<string, unknown>, { itemListElement: { name: string }[] }];
    expect(page).toMatchObject({ "@type": "WebPage", inLanguage: "en", url: expect.stringMatching(/\/en\/readings$/) });
    expect(trail.itemListElement.map((i) => i.name)).toEqual(["Home", page.name]);
  });
});
