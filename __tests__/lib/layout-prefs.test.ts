/** @jest-environment jsdom */
// The reader's own arrangement of the site: nothing stored can break a page or hide the way back.
import { ALL_BLOCKS, ALL_RESET_KEYS, ALL_SECTIONS, arrange, DEFAULT_PINS, homeOf, isUsualHome, LAYOUT_KEYS, looksOf, MAX_PINS, moveItem, packArrangement, packLooks, pinsOf, PROFILES, sectionLookScript, sectionOfPath, sectionsOf, toggleItem, USUALLY_HIDDEN } from "@/lib/layout-prefs";
import { applyPreferences, PREF_KEYS, preferencesBootScript } from "@/lib/preferences";
import { SYNCED_KEYS, takeSnapshot } from "@/lib/preference-sync";
import { SITE_SECTIONS } from "@/lib/site-sections";

const sorted = (s: string) => [...s].sort().join("");

describe("arrangements", () => {
  it("every section and block has a letter of its own", () => {
    expect(new Set(ALL_SECTIONS).size).toBe(SITE_SECTIONS.length);
    expect(SITE_SECTIONS.every((s) => s.code.length === 1)).toBe(true);
    expect(sectionsOf(null)).toEqual({ shown: SITE_SECTIONS.filter((s) => s.home).map((s) => s.code).join(""), hidden: USUALLY_HIDDEN, folded: "" });
    expect(isUsualHome(homeOf(null))).toBe(true);
  });

  it("whatever is stored, each entry is there exactly once", () => {
    for (const raw of [null, 7, {}, "", "|||", "zzzz", "hh|h|h", "héلا|🙂", "w|hvqczwrx|w", `${ALL_BLOCKS}${ALL_BLOCKS}`]) {
      const a = homeOf(raw);
      expect(sorted(a.shown + a.hidden)).toBe(sorted(ALL_BLOCKS));
      expect([...a.folded].every((c) => a.shown.includes(c))).toBe(true);
      expect(homeOf(packArrangement(a))).toEqual(a);
    }
  });

  it("an entry added to the site later appears in its usual place, without touching the reader's order", () => {
    expect(arrange("ba", "abc")).toEqual({ shown: "bac", hidden: "", folded: "" });
    expect(arrange("ba", "abc", "c")).toEqual({ shown: "ba", hidden: "c", folded: "" });
  });

  it("moves, hides and shows", () => {
    expect(moveItem("abcd", "d", 0)).toBe("dabc");
    expect(moveItem("abcd", "a", 99)).toBe("bcda");
    const hidden = toggleItem({ shown: "abc", hidden: "", folded: "b" }, "b");
    expect(hidden).toEqual({ shown: "ac", hidden: "b", folded: "" });
    expect(toggleItem(hidden, "b")).toEqual({ shown: "acb", hidden: "", folded: "" });
  });

  it("pins: known pages only, none twice, at most five; none is a choice too", () => {
    expect(pinsOf(null)).toBe(DEFAULT_PINS);
    expect([...DEFAULT_PINS].every((c) => ALL_SECTIONS.includes(c))).toBe(true);
    expect(pinsOf("")).toBe("");
    expect(pinsOf("bb?أb")).toBe("b");
    expect(pinsOf(ALL_SECTIONS)).toHaveLength(MAX_PINS);
  });
});

describe("profiles", () => {
  it("are whole arrangements, and every key of theirs can be reset", () => {
    for (const values of Object.values(PROFILES)) {
      for (const [key, value] of Object.entries(values)) {
        expect(ALL_RESET_KEYS as readonly string[]).toContain(key);
        if (key === LAYOUT_KEYS.home) expect(packArrangement(homeOf(value))).toBe(value);
        if (key === LAYOUT_KEYS.sections) expect(packArrangement(sectionsOf(value))).toBe(value);
        if (key === LAYOUT_KEYS.pins) expect(pinsOf(value)).toBe(value);
      }
    }
  });
});

describe("a look for one section", () => {
  const looks = { b: { theme: "parchment", font: "amiri", scale: 3, leading: "loose" }, c: { theme: "dark" } } as const;
  it("is kept in five letters and read back; nonsense is left out", () => {
    expect(packLooks(looks)).toBe("bsa3lcd...");
    expect(looksOf(packLooks(looks))).toEqual(looks);
    expect(looksOf("?sa3lb....b9999")).toEqual({});
    expect(looksOf(12)).toEqual({});
    expect(packLooks({ b: {} })).toBe("");
  });
  it("belongs to the section's pages in every language", () => {
    expect(sectionOfPath("/bible/day/x")?.key).toBe("bible");
    expect(sectionOfPath("/en/bible")?.key).toBe("bible");
    expect(sectionOfPath("/biblex")).toBeUndefined();
    expect(sectionOfPath("/")).toBeUndefined();
  });
  it("is on the page before the first paint, and only on that section", () => {
    const root = document.documentElement;
    const open = (path: string) => {
      root.removeAttribute("style");
      root.removeAttribute("data-font");
      root.className = "light";
      window.history.replaceState(null, "", path);
      window.eval(sectionLookScript());
      return [root.className, root.getAttribute("data-font"), root.style.fontSize, root.getAttribute("data-reading-leading")];
    };
    localStorage.setItem(LAYOUT_KEYS.looks, JSON.stringify(packLooks(looks)));
    expect(open("/en/bible")).toEqual(["parchment", "amiri", "125%", "loose"]);
    root.removeAttribute("data-reading-leading");
    expect(open("/agpeya")).toEqual(["light", null, "", null]);
    localStorage.setItem(LAYOUT_KEYS.looks, "{broken");
    expect(open("/bible")[0]).toBe("light");
    localStorage.clear();
  });
});

describe("on the document", () => {
  const base = { scale: 1, leading: "normal", motion: false, contrast: false, readingMode: false, copticScale: 1, font: "usual", density: "balanced", icons: "line", iconSize: "medium" };
  const attributes = () => document.documentElement.getAttributeNames().filter((n) => n.startsWith("data-")).sort();
  it("a default leaves no trace; the boot script and the component agree", () => {
    applyPreferences(document.documentElement, base);
    expect(attributes()).toEqual([]);
    const mine = { ...base, motion: "calm", font: "cairo", density: "compact", icons: "badge", iconSize: "large" };
    applyPreferences(document.documentElement, mine);
    const byComponent = document.documentElement.outerHTML;
    applyPreferences(document.documentElement, base);
    for (const k of ["motion", "font", "density", "icons", "iconSize"] as const) localStorage.setItem(PREF_KEYS[k], JSON.stringify(mine[k]));
    window.eval(preferencesBootScript());
    expect(attributes()).toEqual(["data-density", "data-font", "data-icon-size", "data-icons", "data-motion"]);
    expect(document.documentElement.outerHTML.length).toBe(byComponent.length);
    applyPreferences(document.documentElement, { ...base, font: "javascript:", density: 5 });
    expect(attributes()).toEqual([]);
  });
});

it("the whole arrangement follows the account: no value is too long to be carried", () => {
  const every: Record<string, string> = {
    [LAYOUT_KEYS.sections]: JSON.stringify(`${ALL_SECTIONS}||`),
    [LAYOUT_KEYS.looks]: JSON.stringify(packLooks(Object.fromEntries([...ALL_SECTIONS].map((c) => [c, { theme: "parchment" as const, font: "amiri" as const, scale: 5, leading: "loose" as const }])))),
  };
  expect(Object.keys(takeSnapshot((k) => every[k] ?? null)).sort()).toEqual(Object.keys(every).sort());
  for (const key of ALL_RESET_KEYS) expect(SYNCED_KEYS as readonly string[]).toContain(key);
});
