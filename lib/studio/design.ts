// lib/studio/design.ts — everything a picture of a verse or a saying can look like, without a canvas: templates, sizes,
// colours, fonts, and the check of what was saved. Pure and tested; lib/studio/draw.ts paints it.

import { ART_COLOURS, ART_NAMES, type ArtColour, type ArtName } from "./art";

export const SIZES = {
  story: [1080, 1920],
  square: [1080, 1080],
  portrait: [1080, 1350],
  wide: [1920, 1080],
  compact: [1200, 900],
} as const;
export type SizeName = keyof typeof SIZES | "custom";
/** Safe bounds of a custom picture, in pixels. */
export const CUSTOM = { min: 320, max: 4096 } as const;
/** iOS gives a blank canvas above about 16.7 million pixels. */
export const MAX_PIXELS = 16_000_000;

/** Shows what each font looks like, in every language of the interface. */
export const FONT_SAMPLE = "الله محبة";
export const ARABIC_FONTS = ["naskh", "amiri", "cairo", "tajawal", "ruqaa", "vazirmatn"] as const;
export type ArabicFont = (typeof ARABIC_FONTS)[number];
export const PATTERNS = ["none", "crosses", "stars", "weave", "rays"] as const;
export type Pattern = (typeof PATTERNS)[number];
export const CORNERS = ["top-left", "top-right", "bottom-left", "bottom-right"] as const;
export type Corner = (typeof CORNERS)[number];
/** Gradient directions as canvas vectors: from → to, in parts of the picture. */
export const DIRECTIONS = { down: [0, 0, 0, 1], right: [0, 0, 1, 0], diagonal: [0, 0, 1, 1], rise: [0, 1, 1, 0], centre: null } as const;
export type Direction = keyof typeof DIRECTIONS;
export const FRAMES = ["plait", "double", "scroll", "corners", "arch", "glass", "panes", "rule", "branch", "none"] as const;
export type Frame = (typeof FRAMES)[number];
/** Paintings that belong to one template; they give way to a background of the user's own. */
export type Scene = "manuscript" | "parchment" | "dome" | "curtain" | "window" | "glow" | "plain";

interface Template {
  from: string;
  to: string;
  direction: Direction;
  ink: string;
  accent: string;
  frame: Frame;
  pattern: Pattern;
  scene: Scene;
  font: ArabicFont;
  ornament: boolean;
}
const t = (from: string, to: string, direction: Direction, ink: string, accent: string, frame: Frame, rest: Partial<Template> = {}): Template => ({
  from, to, direction, ink, accent, frame, pattern: "none", scene: "plain", font: "naskh", ornament: true, ...rest,
});

/** The ground and the ink of each template have a contrast of at least 4.5:1 (tested). */
export const TEMPLATES = {
  manuscript: t("#f4e8cf", "#ecdcb9", "centre", "#14344f", "#9c2f22", "plait", { scene: "manuscript" }),
  parchment: t("#efdcb4", "#d9ba85", "centre", "#3b2412", "#8a2b1d", "scroll", { scene: "parchment", font: "amiri" }),
  navy: t("#16305c", "#070f24", "down", "#f8efd8", "#e3bd63", "double", { pattern: "stars", font: "amiri" }),
  curtain: t("#7a1626", "#4a0b17", "down", "#fff4e0", "#ecc66b", "double", { scene: "curtain" }),
  burgundy: t("#fbf4e6", "#f3e6cd", "down", "#5c0f20", "#7a1630", "corners", { font: "amiri" }),
  glass: t("#2b5876", "#4e4376", "diagonal", "#ffffff", "#ffe3a3", "glass", { scene: "glow", font: "cairo", ornament: false }),
  window: t("#101632", "#2a1238", "down", "#fffaf0", "#ffcf5c", "panes", { scene: "window" }),
  dome: t("#1d4f86", "#081a33", "centre", "#fbf3df", "#ecc66b", "double", { scene: "dome" }),
  morning: t("#fdebdc", "#dfe9f5", "down", "#3c3a55", "#a2475a", "none", { scene: "glow", font: "tajawal" }),
  olive: t("#eef0dc", "#d3d9b4", "down", "#2c3a1c", "#6a4a1e", "branch", { font: "amiri" }),
  cedar: t("#24382b", "#121d16", "diagonal", "#f3ecd8", "#d4b063", "branch", { pattern: "weave" }),
  paper: t("#ffffff", "#f7f5f0", "down", "#1b1b1b", "#8c1d38", "rule", { font: "ruqaa", ornament: false }),
  night: t("#17171a", "#0c0c0e", "down", "#f6f3ec", "#d9b25f", "rule", { font: "ruqaa", ornament: false }),
  arch: t("#f6ead2", "#e2c998", "down", "#40210f", "#96331f", "arch", { pattern: "crosses" }),
  dawn: t("#7c2d4e", "#a8481c", "rise", "#fffaf2", "#ffe2a0", "none", { font: "cairo", pattern: "rays" }),
  nile: t("#0b4f57", "#0a2b3d", "diagonal", "#f2fbf8", "#f2c879", "corners", { font: "tajawal", pattern: "crosses" }),
} as const satisfies Record<string, Template>;
export type TemplateName = keyof typeof TEMPLATES;
export const TEMPLATE_NAMES = Object.keys(TEMPLATES) as TemplateName[];

/** Ready-made colours: ground (two stops), ink, accent. */
export const PALETTES = [
  ["#f4e8cf", "#e2c998", "#3b2412", "#9c2f22"],
  ["#16305c", "#070f24", "#f8efd8", "#e3bd63"],
  ["#7a1626", "#3a0711", "#fff4e0", "#ecc66b"],
  ["#eef0dc", "#c9d1a3", "#2c3a1c", "#6a4a1e"],
  ["#0b4f57", "#08222f", "#f2fbf8", "#f2c879"],
  ["#fdebdc", "#dfe9f5", "#3c3a55", "#a2475a"],
  ["#ffffff", "#f1eee7", "#1b1b1b", "#8c1d38"],
  ["#17171a", "#0c0c0e", "#f6f3ec", "#d9b25f"],
  ["#4b2a63", "#1d1033", "#fbf3ff", "#f0c56a"],
] as const;

/** Where the sacred drawing stands: over or under the words (they make room for it), behind them, or where it was dragged to. */
export const ART_PLACES = ["above", "below", "behind", "free"] as const;
export type ArtPlace = (typeof ART_PLACES)[number];

export interface Design {
  art: ArtName | null;
  artColour: ArtColour;
  artPlace: ArtPlace;
  /** Of a third of the shorter side. */
  artSize: number;
  artOpacity: number;
  /** Middle of a dragged drawing, in parts of the picture. */
  artX: number;
  artY: number;
  template: TemplateName;
  size: SizeName;
  width: number;
  height: number;
  /** null: as the template has it. */
  from: string | null;
  to: string | null;
  direction: Direction | null;
  ink: string | null;
  accent: string | null;
  pattern: Pattern | null;
  font: ArabicFont | null;
  ornament: boolean | null;
  /** Of the size that fits by itself. */
  scale: number;
  leading: number;
  /** Of the template's own margin. */
  margin: number;
  align: "center" | "start";
  /** Brackets or a line around the reference or the author. */
  credit: "plain" | "line" | "pill";
  logo: boolean;
  corner: Corner;
  logoOpacity: number;
  /** The site's address under the text. */
  address: boolean;
}
export const DEFAULT_DESIGN: Design = {
  art: null, artColour: "original", artPlace: "above", artSize: 1, artOpacity: 1, artX: 0.5, artY: 0.2,
  template: "manuscript", size: "square", width: 1080, height: 1080,
  from: null, to: null, direction: null, ink: null, accent: null, pattern: null, font: null, ornament: null,
  scale: 1, leading: 1, margin: 1, align: "center", credit: "plain",
  logo: true, corner: "top-left", logoOpacity: 1, address: true,
};
export const RANGES = { scale: [0.5, 1.6], leading: [0.8, 1.5], margin: [0.5, 1.8], logoOpacity: [0.3, 1], artSize: [0.4, 2.8], artOpacity: [0.05, 1], part: [0, 1] } as const;

const HEX = /^#[0-9a-f]{6}$/i;
const clamp = (n: unknown, [min, max]: readonly [number, number], fallback: number) => (typeof n === "number" && Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : fallback);
const oneOf = <T extends string>(v: unknown, list: readonly T[]): T | null => list.find((x) => x === v) ?? null;

/** What was saved (by an older version, another device, or by hand) as a design that can be drawn. */
export function safeDesign(raw: unknown): Design {
  const d = (raw && typeof raw === "object" ? raw : {}) as Partial<Record<keyof Design, unknown>>;
  const colour = (v: unknown) => (typeof v === "string" && HEX.test(v) ? v.toLowerCase() : null);
  const flag = (v: unknown, fallback: boolean) => (typeof v === "boolean" ? v : fallback);
  const side = (v: unknown) => Math.round(clamp(v, [CUSTOM.min, CUSTOM.max], 1080));
  return {
    art: oneOf(d.art, ART_NAMES),
    artColour: oneOf(d.artColour, ART_COLOURS) ?? "original",
    artPlace: oneOf(d.artPlace, ART_PLACES) ?? "above",
    artSize: clamp(d.artSize, RANGES.artSize, 1),
    artOpacity: clamp(d.artOpacity, RANGES.artOpacity, 1),
    artX: clamp(d.artX, RANGES.part, 0.5),
    artY: clamp(d.artY, RANGES.part, 0.2),
    template: oneOf(d.template, TEMPLATE_NAMES) ?? DEFAULT_DESIGN.template,
    size: oneOf(d.size, [...(Object.keys(SIZES) as SizeName[]), "custom"]) ?? DEFAULT_DESIGN.size,
    width: side(d.width),
    height: side(d.height),
    from: colour(d.from), to: colour(d.to), ink: colour(d.ink), accent: colour(d.accent),
    direction: oneOf(d.direction, Object.keys(DIRECTIONS) as Direction[]),
    pattern: oneOf(d.pattern, PATTERNS),
    font: oneOf(d.font, ARABIC_FONTS),
    ornament: typeof d.ornament === "boolean" ? d.ornament : null,
    scale: clamp(d.scale, RANGES.scale, 1),
    leading: clamp(d.leading, RANGES.leading, 1),
    margin: clamp(d.margin, RANGES.margin, 1),
    align: d.align === "start" ? "start" : "center",
    credit: oneOf(d.credit, ["plain", "line", "pill"] as const) ?? "plain",
    logo: flag(d.logo, true),
    corner: oneOf(d.corner, CORNERS) ?? "top-left",
    logoOpacity: clamp(d.logoOpacity, RANGES.logoOpacity, 1),
    address: flag(d.address, true),
  };
}

export interface Look extends Template {
  /** The user chose a ground of their own: the template's painting would hide it. */
  ownGround: boolean;
}
/** The template with the user's own choices over it. */
export function lookOf(d: Design): Look {
  const base: Template = TEMPLATES[d.template];
  return {
    ...base,
    from: d.from ?? base.from,
    to: d.to ?? d.from ?? base.to,
    direction: d.direction ?? base.direction,
    ink: d.ink ?? base.ink,
    accent: d.accent ?? base.accent,
    pattern: d.pattern ?? base.pattern,
    font: d.font ?? base.font,
    ornament: d.ornament ?? base.ornament,
    ownGround: !!(d.from || d.to || d.direction),
  };
}

export function sizeOf(d: Pick<Design, "size" | "width" | "height">): readonly [number, number] {
  return d.size === "custom" ? [d.width, d.height] : SIZES[d.size];
}

/** Pixels per design pixel when exported: 1, 2 or 3 times, as far as every phone can hold the picture. */
export function exportScale(w: number, h: number, wanted: 1 | 2 | 3): number {
  return Math.min(wanted, Math.sqrt(MAX_PIXELS / (w * h)));
}

/** WCAG contrast of two colours. */
export function contrast(a: string, b: string): number {
  const light = (hex: string) => {
    const [r, g, bl] = [1, 3, 5].map((i) => {
      const c = parseInt(hex.slice(i, i + 2), 16) / 255;
      return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * r + 0.7152 * g + 0.0722 * bl;
  };
  const [x, y] = [light(a), light(b)];
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
}
/** The user's own colours hide the words. */
export const hardToRead = (d: Design): boolean => {
  const look = lookOf(d);
  return Math.min(contrast(look.ink, look.from), contrast(look.ink, look.to)) < 3;
};
