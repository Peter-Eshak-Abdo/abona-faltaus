/** Regressions for GitHub code scanning (CodeQL) alerts: each was fixed at its source and must stay fixed. */
import { readFileSync } from "node:fs";
import { scriptJson } from "@/lib/inline-script";
import { liturgicalBootScript } from "@/lib/liturgical-theme-boot";
import { preferencesBootScript } from "@/lib/preferences";
import { cleanField } from "@/lib/prompt-safety";
import { prepareTtsText } from "@/lib/tts/text";

describe("js/bad-code-sanitization: values in inline scripts", () => {
  it("cannot close the script element or break the statement", () => {
    const nasty = { a: "</script><script>alert(1)</script>", b: "<!--", c: "\u2028\u2029" };
    const out = scriptJson(nasty);
    expect(out).not.toMatch(/[<>\u2028\u2029]/);
    expect(JSON.parse(out)).toEqual(nasty);
    expect(new Function(`return ${out}`)()).toEqual(nasty);
  });

  it("is what both boot scripts use", () => {
    for (const file of ["lib/preferences.ts", "lib/liturgical-theme-boot.ts"]) expect(readFileSync(file, "utf8")).not.toContain("${JSON.stringify(");
    for (const script of [preferencesBootScript(), liturgicalBootScript()]) {
      expect(script).not.toMatch(/<\/script|<!--/i);
      expect(() => new Function(script)).not.toThrow();
    }
  });
});

describe("js/polynomial-redos: prompt fences", () => {
  it("reads a megabyte of unfinished tags at once", () => {
    const start = performance.now();
    expect(cleanField("<user_data".repeat(100_000), 1000).length).toBeLessThanOrEqual(1000);
    cleanField("<user_data ".repeat(100_000), 1_000_000);
    expect(performance.now() - start).toBeLessThan(1000);
  });

  it("still removes every fence, finished or not", () => {
    expect(cleanField('a </user_data> b <user_data name="x"> c <user_data x="<"> d </user_data', 500)).not.toMatch(/user_data/);
  });
});

it("js/double-escaping: entities are decoded once", () => {
  expect(prepareTtsText("&amp;lt;b&amp;gt;")).not.toMatch(/[<>]/);
});

it("js/incomplete-url-substring-sanitization: hosts are compared, not searched for", () => {
  expect(readFileSync("scripts/e2e-mock-ai.mjs", "utf8")).not.toMatch(/\.includes\(["'][\w.-]+\.(?:com|co|org)/);
});
