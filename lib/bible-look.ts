// How the Bible page looks for this reader: width, letters, lines, colours. Kept on the device and with the account
// (lib/preference-sync.ts), as short text: the account's metadata has little room.
import type { CSSProperties } from "react";

export const BIBLE_LOOK_KEY = "bible_look";

const CHOICES = {
  width: ["narrow", "comfortable", "wide", "full"],
  fontAr: ["site", "amiri", "naskh", "cairo", "tajawal"],
  fontEn: ["site", "serif", "sans"],
  fontCop: ["regular", "bold"],
  theme: ["site", "navy", "parchment", "light", "contrast"],
  numbers: ["inline", "raised", "badge", "hidden"],
} as const;
export const LOOK_CHOICES = CHOICES;
type Choice = { [K in keyof typeof CHOICES]: (typeof CHOICES)[K][number] };

export interface BibleLook extends Choice {
  /** Letters of the text, in pixels at the browser's normal size. */
  size: number;
  /** Line height × 10. */
  leading: number;
  headings: boolean;
}

export const SIZE = { min: 14, max: 56, step: 1 } as const;
export const LEADING = { min: 14, max: 32, step: 1 } as const;

export const DEFAULT_LOOK: BibleLook = {
  width: "comfortable",
  fontAr: "site",
  fontEn: "site",
  fontCop: "regular",
  theme: "site",
  numbers: "inline",
  size: 24,
  leading: 22,
  headings: true,
};

const clamp = (v: unknown, { min, max }: { min: number; max: number }, fallback: number) => (typeof v === "number" && Number.isFinite(v) ? Math.min(max, Math.max(min, Math.round(v))) : fallback);

/** Anything stored by another version, or edited by hand, becomes a valid look. */
export function parseLook(raw: string): BibleLook {
  let v: Record<string, unknown> = {};
  try {
    const parsed: unknown = JSON.parse(raw);
    if (parsed && typeof parsed === "object") v = parsed as Record<string, unknown>;
  } catch {
    // not readable: the defaults
  }
  const look = { ...DEFAULT_LOOK };
  for (const key of Object.keys(CHOICES) as (keyof Choice)[]) {
    if ((CHOICES[key] as readonly unknown[]).includes(v[key])) Object.assign(look, { [key]: v[key] });
  }
  look.size = clamp(v.size, SIZE, DEFAULT_LOOK.size);
  look.leading = clamp(v.leading, LEADING, DEFAULT_LOOK.leading);
  look.headings = v.headings !== false;
  return look;
}

/** Only what differs from the default. */
export const serializeLook = (look: BibleLook): string => JSON.stringify(Object.fromEntries(Object.entries(look).filter(([k, v]) => DEFAULT_LOOK[k as keyof BibleLook] !== v)));

export const WIDTH_CLASS: Record<BibleLook["width"], string> = { narrow: "max-w-xl", comfortable: "max-w-3xl", wide: "max-w-6xl", full: "max-w-none" };

const FONT_AR: Record<BibleLook["fontAr"], string | undefined> = { site: undefined, amiri: "Amiri", naskh: "var(--font-naskh)", cairo: "Cairo", tajawal: "Tajawal" };
const FONT_EN: Record<BibleLook["fontEn"], string | undefined> = { site: undefined, serif: "Georgia, 'Times New Roman', serif", sans: "system-ui, sans-serif" };

/** rem, so that the site's own text size and the browser's zoom still count. */
export const lookStyle = (look: BibleLook): CSSProperties =>
  ({
    fontSize: `${look.size / 16}rem`,
    lineHeight: look.leading / 10,
    ...(FONT_AR[look.fontAr] && { "--bible-ar": FONT_AR[look.fontAr] }),
    ...(FONT_EN[look.fontEn] && { "--bible-en": FONT_EN[look.fontEn] }),
    ...(look.fontCop === "bold" && { "--bible-cop-weight": 700 }),
  }) as CSSProperties;

// ── Highlights ──────────────────────────────────────────────────────────────────────────────────────────────────────
export const HIGHLIGHTS_KEY = "bible_highlights";
export const HIGHLIGHT_COLOURS = ["gold", "green", "blue", "rose"] as const;
export type HighlightColour = (typeof HIGHLIGHT_COLOURS)[number];
/** "jn:3:16" (chapter and verse from 1) → colour. */
export type Highlights = Record<string, HighlightColour>;

export function paint(all: Highlights, book: string, chapter: number, verses: readonly number[], colour: HighlightColour | null): Highlights {
  const next = { ...all };
  for (const v of verses) {
    const at = `${book}:${chapter + 1}:${v}`;
    if (colour) next[at] = colour;
    else delete next[at];
  }
  return next;
}
