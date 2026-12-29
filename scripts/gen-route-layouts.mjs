#!/usr/bin/env node
// scripts/gen-route-layouts.mjs — (re)generates app/[locale]/<route>/layout.tsx for every entry in
// lib/route-metadata.ts. Add a route to ROUTE_METADATA, then run: npm run routes:layouts
import fs from "fs";
import path from "path";

const src = fs.readFileSync("lib/route-metadata.ts", "utf8");
const block = src.slice(src.indexOf("export const ROUTE_METADATA"), src.indexOf("} satisfies"));
const routes = [...block.matchAll(/^  "([^"]+)": \{/gm)].map((m) => m[1]);
// Pages that export their own metadata: the layout only adds the hidden <h1>.
const OWN_METADATA = new Set([]);

let created = 0;
for (const route of routes) {
  const dir = path.join("app", "[locale]", ...route.split("/").filter(Boolean));
  const file = path.join(dir, "layout.tsx");
  if (!fs.existsSync(path.join(dir, "page.tsx"))) throw new Error("no page for " + route);
  if (fs.existsSync(file) && !fs.readFileSync(file, "utf8").startsWith("// Generated from lib/route-metadata.ts"))
    throw new Error("hand-written layout exists: " + file);
  const isDynamic = route.includes("[");
  // Pages kept out of search engines have no structured data.
  const entry = block.slice(block.indexOf(`\n  "${route}": {`) + 1);
  const listed = !entry.slice(0, entry.indexOf("\n  },")).includes("noindex: true");
  const meta = OWN_METADATA.has(route)
    ? ""
    : `
export async function generateMetadata({ params }: Props): Promise<Metadata> {
  ${isDynamic ? "const { locale, ...rest } = await params;" : "const { locale } = await params;"}
  return routeMetadata(ROUTE, locale${isDynamic ? ", rest" : ""});
}
`;
  const imports = (OWN_METADATA.has(route)
    ? `import { routeHiddenH1 } from "@/lib/route-metadata";`
    : `import type { Metadata } from "next";\nimport { routeHiddenH1, routeMetadata } from "@/lib/route-metadata";`) +
    `\n${listed ? `import { pageData } from "@/lib/structured-data";\nimport RouteJsonLd from "@/components/RouteJsonLd";\n` : ""}import RouteHiddenH1 from "@/components/RouteHiddenH1";`;
  const body = `// Generated from lib/route-metadata.ts — per-route <title>/description/canonical (client pages
// cannot export metadata) and, where the page has none, a visually hidden <h1>.
${imports}

const ROUTE = "${route}" as const;
type Props = { children: React.ReactNode; params: Promise<Record<string, string>> };
${meta}
export default async function RouteLayout({ children, params }: Props) {
  const { locale } = await params;
  const h1 = routeHiddenH1(ROUTE, locale);
  return (
    <>
${listed ? "      <RouteJsonLd route={ROUTE} data={pageData(ROUTE, locale)} />\n" : ""}      {h1 && <RouteHiddenH1 route={ROUTE} text={h1} />}
      {children}
    </>
  );
}
`;
  fs.writeFileSync(file, body.replace(/^\s*\n(export async function generateMetadata)/m, "\n$1"));
  created++;
}
console.log("layouts created:", created);
