// lib/layout-prefs.ts — the reader's own arrangement of the site: which shortcuts, which blocks of the home page, in
// what order, and how each section looks. Pure and tested. Every value is a short text in localStorage, so it applies at
// once without an account or a connection, and follows the account with the other preferences (lib/preference-sync.ts).
// The menu always lists every section and Settings, whatever is hidden here: nobody can lock themselves out.
import { scriptJson } from "./inline-script";
import { FONT_SCALES, type Leading } from "./reading-comfort";
import { SITE_SECTIONS, type SiteSection } from "./site-sections";

export const LAYOUT_KEYS = {
  sections: "layout_sections",
  home: "layout_home",
  pins: "layout_pins",
  bar: "layout_bar",
  header: "layout_header",
  looks: "layout_looks",
  font: "pref_font",
  density: "pref_density",
  icons: "pref_icons",
  iconSize: "pref_icon_size",
} as const;

// ---- Ordered lists with hidden and folded entries, one letter each: "abc|d|b" -------------------------------------------

export interface Arrangement {
  /** What is shown, in order. */
  shown: string;
  hidden: string;
  /** Shown as a closed heading (home page blocks). */
  folded: string;
}

/** What was stored, made whole: unknown and repeated letters go, and letters it does not know yet take their usual place. */
export function arrange(stored: unknown, all: string, hiddenByDefault = ""): Arrangement {
  const [shown = "", hidden = "", folded = ""] = typeof stored === "string" ? stored.split("|") : [];
  const seen = new Set<string>();
  const take = (list: string) => [...list].filter((c) => all.includes(c) && !seen.has(c) && seen.add(c)).join("");
  const out = { shown: take(shown), hidden: take(hidden), folded: "" };
  for (const c of all) if (!seen.has(c)) out[hiddenByDefault.includes(c) ? "hidden" : "shown"] += c;
  out.folded = [...new Set(folded)].filter((c) => out.shown.includes(c)).join("");
  return out;
}
export const packArrangement = (a: Arrangement): string => [a.shown, a.hidden, a.folded].join("|");

export function moveItem(list: string, item: string, to: number): string {
  const rest = [...list].filter((c) => c !== item);
  rest.splice(Math.max(0, Math.min(rest.length, to)), 0, item);
  return rest.join("");
}
export function toggleItem(a: Arrangement, item: string): Arrangement {
  const without = (s: string) => s.replace(item, "");
  return a.shown.includes(item)
    ? { shown: without(a.shown), hidden: a.hidden + item, folded: without(a.folded) }
    : { ...a, shown: a.shown + item, hidden: without(a.hidden) };
}

// ---- Sections (home wheel), shortcuts, home page blocks ------------------------------------------------------------------

const BY_CODE = new Map(SITE_SECTIONS.map((s) => [s.code, s]));
export const sectionByCode = (code: string): SiteSection | undefined => BY_CODE.get(code);
export const ALL_SECTIONS = SITE_SECTIONS.map((s) => s.code).join("");
export const USUALLY_HIDDEN = SITE_SECTIONS.filter((s) => !s.home).map((s) => s.code).join("");
export const sectionsOf = (stored: unknown) => arrange(stored, ALL_SECTIONS, USUALLY_HIDDEN);
/** Sections the ring of the home page has room for; more are shown as a grid. */
export const RING_ROOM = SITE_SECTIONS.filter((s) => s.home).length;

export const MAX_PINS = 5;
export const DEFAULT_PINS = "ahbrv";
export function pinsOf(stored: unknown): string {
  if (typeof stored !== "string") return DEFAULT_PINS;
  return [...new Set(stored)].filter((c) => BY_CODE.has(c)).slice(0, MAX_PINS).join("");
}

/** Blocks of the home page. The name, the greeting, the menu and the links at the end of the page always stay. */
export const HOME_BLOCKS = { h: "hours", v: "verse", q: "quote", c: "continue", z: "quiz", w: "sections", r: "reviews", x: "corner" } as const;
export type HomeBlock = keyof typeof HOME_BLOCKS;
export const ALL_BLOCKS = Object.keys(HOME_BLOCKS).join("");
export const homeOf = (stored: unknown) => arrange(stored, ALL_BLOCKS, "q");
export const isUsualHome = (a: Arrangement): boolean => packArrangement(a) === packArrangement(homeOf(null));

// ---- Look ----------------------------------------------------------------------------------------------------------------

export const THEMES = ["system", "light", "parchment", "gold", "dark"] as const;
export type Theme = (typeof THEMES)[number];
export const FONTS = ["usual", "amiri", "cairo", "tajawal", "naskh"] as const;
export type SiteFont = (typeof FONTS)[number];
export const DENSITIES = ["compact", "balanced", "relaxed"] as const;
export type Density = (typeof DENSITIES)[number];
export const ICON_STYLES = ["line", "filled", "badge"] as const;
export type IconStyle = (typeof ICON_STYLES)[number];
export const ICON_SIZES = ["small", "medium", "large"] as const;
export type IconSize = (typeof ICON_SIZES)[number];
export const oneOf = <T extends string>(value: unknown, list: readonly T[], fallback: T): T => list.find((x) => x === value) ?? fallback;

/** What one section has of its own; a missing part follows the rest of the site. */
export interface SectionLook {
  theme?: Exclude<Theme, "system">;
  font?: SiteFont;
  /** Index in FONT_SCALES. */
  scale?: number;
  leading?: Leading;
}
// Five letters a section: its code, then theme, font, size and line spacing; "." = as the rest of the site.
const THEME_LETTERS = { l: "light", s: "parchment", g: "gold", d: "dark" } as const;
const FONT_LETTERS = { u: "usual", a: "amiri", c: "cairo", t: "tajawal", n: "naskh" } as const;
const LEADING_LETTERS = { n: "normal", r: "relaxed", l: "loose" } as const;
const letterOf = (map: Record<string, string>, value?: string) => Object.keys(map).find((k) => map[k] === value) ?? ".";

export function looksOf(stored: unknown): Record<string, SectionLook> {
  const out: Record<string, SectionLook> = {};
  if (typeof stored !== "string") return out;
  for (const [, code, t, f, s, l] of stored.matchAll(/(.)(.)(.)(.)(.)/g)) {
    if (!BY_CODE.has(code)) continue;
    const look: SectionLook = {};
    if (Object.hasOwn(THEME_LETTERS, t)) look.theme = THEME_LETTERS[t as keyof typeof THEME_LETTERS];
    if (Object.hasOwn(FONT_LETTERS, f)) look.font = FONT_LETTERS[f as keyof typeof FONT_LETTERS];
    if (/\d/.test(s) && Number(s) < FONT_SCALES.length) look.scale = Number(s);
    if (Object.hasOwn(LEADING_LETTERS, l)) look.leading = LEADING_LETTERS[l as keyof typeof LEADING_LETTERS];
    if (Object.keys(look).length) out[code] = look;
  }
  return out;
}
export function packLooks(looks: Record<string, SectionLook>): string {
  return Object.entries(looks)
    .filter(([, look]) => Object.values(look).some((v) => v !== undefined))
    .map(([code, { theme, font, scale, leading }]) => code + letterOf(THEME_LETTERS, theme) + letterOf(FONT_LETTERS, font) + (scale ?? ".") + letterOf(LEADING_LETTERS, leading))
    .join("");
}

/** The section an address belongs to: "/en/bible/day/x" → Bible. */
export function sectionOfPath(pathname: string): SiteSection | undefined {
  const path = pathname.replace(/^\/(?:ar|en|cop)(?=\/|$)/, "") || "/";
  return SITE_SECTIONS.find((s) => path === s.href || path.startsWith(`${s.href}/`));
}

/**
 * Before the first paint, after next-themes' own script: the look of the section that is opening. The components keep it
 * in step afterwards (components/a11y/PreferencesEffect.tsx).
 */
export function sectionLookScript(): string {
  const sections = scriptJson(SITE_SECTIONS.map((s) => [s.href, s.code]));
  return `(function(){try{var d=document.documentElement,p=location.pathname.replace(/^\\/(ar|en|cop)(?=\\/|$)/,"")||"/",c=null;${sections}.forEach(function(s){if(p===s[0]||p.indexOf(s[0]+"/")===0)c=c||s[1]});var l=JSON.parse(localStorage.getItem(${scriptJson(LAYOUT_KEYS.looks)})||'""');if(!c||typeof l!=="string")return;for(var i=0;i<l.length;i+=5)if(l[i]===c){var t=${scriptJson(THEME_LETTERS)}[l[i+1]],f=${scriptJson(FONT_LETTERS)}[l[i+2]],z=${scriptJson(FONT_SCALES)}[l[i+3]],h=${scriptJson(LEADING_LETTERS)}[l[i+4]];if(t){d.classList.remove("light","dark","gold","parchment");d.classList.add(t)}if(f)f==="usual"?d.removeAttribute("data-font"):d.setAttribute("data-font",f);if(z)d.style.fontSize=z===1?"":Math.round(z*100)+"%";if(h)h==="normal"?d.removeAttribute("data-reading-leading"):d.setAttribute("data-reading-leading",h)}}catch(e){}})();`;
}

// ---- Ready-made arrangements ----------------------------------------------------------------------------------------------

const codes = (...keys: string[]) => keys.map((k) => SITE_SECTIONS.find((s) => s.key === k)!.code).join("");
/** Each is a set of stored values. What a profile does not name goes back to its default. */
export const PROFILES: Record<"reading" | "servant" | "full", Record<string, unknown>> = {
  reading: {
    [LAYOUT_KEYS.home]: "hvqcwx|zr|",
    [LAYOUT_KEYS.sections]: `${codes("agpeya", "bible", "readings", "synaxarium", "liturgies", "tasbeha", "hymns", "calendar", "dailyVerse")}|${codes("chat", "preparation", "library", "exams", "coordinator", "forms", "community", "saraha", "articles", "icons", "slides", "studio")}|`,
    [LAYOUT_KEYS.pins]: codes("agpeya", "bible", "readings", "synaxarium", "tasbeha"),
    [LAYOUT_KEYS.bar]: true,
    [LAYOUT_KEYS.density]: "relaxed",
    theme: "parchment",
    reading_line_height: "relaxed",
    pref_reduced_motion: "calm",
  },
  servant: {
    [LAYOUT_KEYS.home]: "wvhcz|qrx|",
    [LAYOUT_KEYS.sections]: `${codes("coordinator", "preparation", "library", "exams", "forms", "slides", "bible", "readings", "synaxarium", "calendar", "chat", "studio", "community", "saraha", "liturgies", "agpeya")}|${codes("tasbeha", "hymns", "dailyVerse", "articles", "icons")}|`,
    [LAYOUT_KEYS.pins]: codes("coordinator", "preparation", "bible", "exams", "forms"),
    [LAYOUT_KEYS.bar]: true,
    [LAYOUT_KEYS.header]: true,
    [LAYOUT_KEYS.density]: "compact",
  },
  full: {
    [LAYOUT_KEYS.home]: `${ALL_BLOCKS}||`,
    [LAYOUT_KEYS.sections]: `${ALL_SECTIONS}||`,
    [LAYOUT_KEYS.bar]: true,
    [LAYOUT_KEYS.header]: true,
  },
};
/** Everything the customiser can change; "back to default" removes these and nothing else. */
export const RESET_KEYS = {
  home: [LAYOUT_KEYS.home, LAYOUT_KEYS.sections],
  shortcuts: [LAYOUT_KEYS.pins, LAYOUT_KEYS.bar, LAYOUT_KEYS.header],
  look: [LAYOUT_KEYS.font, LAYOUT_KEYS.density, LAYOUT_KEYS.icons, LAYOUT_KEYS.iconSize, "theme", "reading_font_scale", "reading_line_height", "pref_reduced_motion", "pref_high_contrast"],
  sections: [LAYOUT_KEYS.looks],
} as const;
export type ResetPart = keyof typeof RESET_KEYS;
export const ALL_RESET_KEYS = Object.values(RESET_KEYS).flat();
