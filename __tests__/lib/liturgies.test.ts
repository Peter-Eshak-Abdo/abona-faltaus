import fs from "node:fs";
import path from "node:path";
import { ALL_LITURGIES, LITURGY_SUMMARIES, getLiturgyByIndex } from "@/lib/liturgies";
import { filterLiturgySections } from "@/lib/liturgies/filter";
import { GET, generateStaticParams } from "@/app/api/liturgies/[index]/route";

const call = (index: string) => GET(new Request("http://x/api/liturgies/" + index), { params: Promise.resolve({ index }) });

describe("liturgies: data stays on the server", () => {
  it("summaries carry no groups and are small", () => {
    expect(LITURGY_SUMMARIES).toHaveLength(ALL_LITURGIES.length);
    for (const s of LITURGY_SUMMARIES) expect(s).not.toHaveProperty("groups");
    expect(JSON.stringify(LITURGY_SUMMARIES).length).toBeLessThan(50_000);
  });

  it("getLiturgyByIndex validates bounds", () => {
    expect(getLiturgyByIndex(0)).toBe(ALL_LITURGIES[0]);
    expect(getLiturgyByIndex(-1)).toBeNull();
    expect(getLiturgyByIndex(ALL_LITURGIES.length)).toBeNull();
    expect(getLiturgyByIndex(1.5)).toBeNull();
  });

  it("API prerenders every document and 404s anything else", async () => {
    expect(generateStaticParams()).toHaveLength(ALL_LITURGIES.length);
    const ok = await call(String(ALL_LITURGIES.length - 1));
    expect(ok.status).toBe(200);
    expect((await ok.json()).id).toBe(ALL_LITURGIES[ALL_LITURGIES.length - 1].id);
    for (const bad of ["-1", "abc", "1e3", String(ALL_LITURGIES.length)]) expect((await call(bad)).status).toBe(404);
  });

  it("filterLiturgySections filters by role", () => {
    const doc = ALL_LITURGIES[0];
    const priest = filterLiturgySections(doc, { role: "priest" });
    for (const g of priest) for (const s of g.sections) expect(["priest", "all"]).toContain(s.speaker);
  });

  it("no client component imports the 55 MB data module", () => {
    const offenders: string[] = [];
    const walk = (d: string) => {
      for (const e of fs.readdirSync(d, { withFileTypes: true })) {
        const p = path.join(d, e.name);
        if (e.isDirectory()) walk(p);
        else if (/\.tsx?$/.test(e.name)) {
          const src = fs.readFileSync(p, "utf8");
          if (/^\s*['"]use client['"]/.test(src) && /from\s+['"]@\/lib\/liturgies['"]/.test(src)) offenders.push(p);
        }
      }
    };
    for (const d of ["app", "components"]) walk(path.join(process.cwd(), d));
    expect(offenders).toEqual([]);
  });
});
