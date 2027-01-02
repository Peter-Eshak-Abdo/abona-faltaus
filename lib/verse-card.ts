// lib/verse-card.ts — how a verse or a saying is laid out on a picture: lines, letter sizes, space. No canvas here, so it is
// tested as it is; lib/studio/draw.ts paints it.

export interface CardText {
  lang: "ar" | "en" | "cop";
  text: string;
  /** The reference of a verse, the author of a saying; empty for a text of the user's own. */
  ref: string;
}

const LANGS = {
  ar: { scale: 1, leading: 1.78 },
  en: { scale: 0.8, leading: 1.5 },
  cop: { scale: 0.84, leading: 1.6 },
} as const;
export const MAX_FONT = 88;
export const MIN_FONT = 30;

export type Measure = (text: string, lang: CardText["lang"], size: number) => number;

/** Breaks a text into lines of at most `width`. A single word wider than that keeps its own line. */
export function wrap(text: string, width: number, measure: (s: string) => number): string[] {
  const lines: string[] = [];
  for (const paragraph of text.split("\n")) {
    let line = "";
    for (const word of paragraph.split(/\s+/).filter(Boolean)) {
      const longer = line ? `${line} ${word}` : word;
      if (line && measure(longer) > width) {
        lines.push(line);
        line = word;
      } else line = longer;
    }
    if (line) lines.push(line);
  }
  return lines;
}

/** The same number of lines in the narrowest column: no last line with one lonely word. */
export function balance(text: string, width: number, measure: (s: string) => number): string[] {
  const best = wrap(text, width, measure);
  if (best.length < 2 || text.includes("\n")) return best;
  let [low, high] = [width * 0.5, width];
  let lines = best;
  for (let i = 0; i < 8; i++) {
    const mid = (low + high) / 2;
    const tried = wrap(text, mid, measure);
    if (tried.length > best.length || tried.some((l) => measure(l) > mid)) low = mid;
    else [high, lines] = [mid, tried];
  }
  return lines;
}

export interface Block {
  lang: CardText["lang"];
  lines: string[];
  size: number;
  leading: number;
  ref: string;
  refSize: number;
  height: number;
}
export const BLOCK_GAP = 44;

export interface FitOptions {
  /** The reader's own size: 1 is the one that fits by itself. */
  scale?: number;
  /** Times the usual distance between lines. */
  leading?: number;
  /** Letters of some Arabic fonts are smaller, or their marks need more room. */
  face?: { scale: number; leading: number };
}

function layoutAt(size: number, texts: readonly CardText[], width: number, measure: Measure, balanced: boolean, { leading: loose = 1, face }: FitOptions): Block[] {
  return texts.map(({ lang, text, ref }) => {
    const own = Math.round(size * (lang === "ar" && face ? face.scale : LANGS[lang].scale));
    const lines = (balanced ? balance : wrap)(text, width, (s) => measure(s, lang, own));
    const leading = own * (lang === "ar" && face ? face.leading : LANGS[lang].leading) * loose;
    const refSize = Math.max(26, Math.min(44, own * 0.62));
    return { lang, lines, size: own, leading, ref, refSize, height: lines.length * leading + (ref ? refSize * 2.1 : 0) };
  });
}
export const heightOf = (blocks: readonly Block[]) => blocks.reduce((sum, b) => sum + b.height, 0) + BLOCK_GAP * (blocks.length - 1);

/** The largest letters with which the texts fill the box; null when they do not fit even in the smallest. */
export function fitTexts(texts: readonly CardText[], width: number, height: number, measure: Measure, options: FitOptions = {}): Block[] | null {
  const fits = (size: number) => {
    const blocks = layoutAt(size, texts, width, measure, false, options);
    return heightOf(blocks) <= height && blocks.every((b) => b.lines.every((l) => measure(l, b.lang, b.size) <= width));
  };
  const largest = (from: number, to: number) => {
    let [low, high] = [from, to];
    while (low < high) {
      const mid = Math.ceil((low + high) / 2);
      if (fits(mid)) low = mid;
      else high = mid - 1;
    }
    return low;
  };
  if (!fits(MIN_FONT)) return null;
  const { scale = 1 } = options;
  const own = largest(MIN_FONT, MAX_FONT);
  const size = scale < 1 ? Math.max(20, Math.round(own * scale)) : scale > 1 ? largest(own, Math.round(own * scale)) : own;
  return layoutAt(size, texts, width, measure, true, options);
}
