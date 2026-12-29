// lib/verse-card.ts — a verse as a picture, drawn on a canvas in the browser: works without a connection and with the
// site's own fonts. Three looks from the Coptic church: a page of a manuscript with its plaited frame and red reference,
// a dome painted as the night sky, and the curtain of the sanctuary. The logo is at the top left in every one.

export const CARD_STYLES = ["manuscript", "dome", "curtain"] as const;
export type CardStyle = (typeof CARD_STYLES)[number];
export const CARD_SIZES = { square: [1080, 1080], portrait: [1080, 1350], story: [1080, 1920] } as const;
export type CardSize = keyof typeof CARD_SIZES;
export interface CardText {
  lang: "ar" | "en" | "cop";
  text: string;
  ref: string;
}

const PALETTE: Record<CardStyle, { paper: string; ink: string; accent: string; line: string }> = {
  manuscript: { paper: "#f4e8cf", ink: "#14344f", accent: "#9c2f22", line: "#14344f" },
  dome: { paper: "#0f2d52", ink: "#fbf3df", accent: "#ecc66b", line: "#ecc66b" },
  curtain: { paper: "#651320", ink: "#fff4e0", accent: "#ecc66b", line: "#ecc66b" },
};
const LANGS = {
  ar: { dir: "rtl", font: "--font-naskh", fallback: "'Noto Naskh Arabic', serif", weight: 700, scale: 1, leading: 1.78 },
  en: { dir: "ltr", font: "--font-libre-caslon", fallback: "'Libre Caslon Text', Georgia, serif", weight: 400, scale: 0.8, leading: 1.5 },
  cop: { dir: "ltr", font: "", fallback: "'Noto Sans Coptic', 'Segoe UI Historic', sans-serif", weight: 400, scale: 0.84, leading: 1.6 },
} as const;
export const MAX_FONT = 88;
export const MIN_FONT = 30;

// ---- Layout (no canvas: tested) ---------------------------------------------------------------------------------------

type Measure = (text: string, lang: CardText["lang"], size: number) => number;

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
const BLOCK_GAP = 44;

function layoutAt(size: number, texts: readonly CardText[], width: number, measure: Measure, balanced: boolean): Block[] {
  return texts.map(({ lang, text, ref }) => {
    const own = Math.round(size * LANGS[lang].scale);
    const lines = (balanced ? balance : wrap)(text, width, (s) => measure(s, lang, own));
    const leading = own * LANGS[lang].leading;
    const refSize = Math.max(26, Math.min(44, own * 0.62));
    return { lang, lines, size: own, leading, ref, refSize, height: lines.length * leading + refSize * 2.1 };
  });
}
const heightOf = (blocks: Block[]) => blocks.reduce((sum, b) => sum + b.height, 0) + BLOCK_GAP * (blocks.length - 1);

/** The largest letters with which the texts fill the box; null when they do not fit even in the smallest. */
export function fitTexts(texts: readonly CardText[], width: number, height: number, measure: Measure): Block[] | null {
  const fits = (size: number) => {
    const blocks = layoutAt(size, texts, width, measure, false);
    return heightOf(blocks) <= height && blocks.every((b) => b.lines.every((l) => measure(l, b.lang, b.size) <= width));
  };
  if (!fits(MIN_FONT)) return null;
  let [low, high] = [MIN_FONT, MAX_FONT];
  while (low < high) {
    const mid = Math.ceil((low + high) / 2);
    if (fits(mid)) low = mid;
    else high = mid - 1;
  }
  return layoutAt(low, texts, width, measure, true);
}

// ---- Drawing ----------------------------------------------------------------------------------------------------------

type Ctx = CanvasRenderingContext2D;
const CROSS = "M12 0 14.5 3 13.2 4.8V10.8H19.2L21 9.5 24 12 21 14.5 19.2 13.2H13.2V19.2L14.5 21 12 24 9.5 21 10.8 19.2V13.2H4.8L3 14.5 0 12 3 9.5 4.8 10.8H10.8V4.8L9.5 3Z";

function cross(ctx: Ctx, x: number, y: number, size: number, color: string, alpha = 1) {
  ctx.save();
  ctx.translate(x - size / 2, y - size / 2);
  ctx.scale(size / 24, size / 24);
  ctx.globalAlpha = alpha;
  ctx.fillStyle = color;
  ctx.fill(new Path2D(CROSS));
  ctx.restore();
}

/** A plait of two strands along a straight side, each going over and under the other in turn. */
function plait(ctx: Ctx, x: number, y: number, length: number, angle: number, color: string, paper: string) {
  const [amplitude, cells] = [11, Math.round(length / 34)];
  const step = length / cells;
  const strand = (cell: number, sign: number) => {
    ctx.beginPath();
    for (let i = 0; i <= 12; i++) ctx.lineTo((cell + i / 12) * step, sign * amplitude * Math.cos((i / 12) * Math.PI));
  };
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  ctx.lineCap = "butt";
  for (let cell = 0; cell < cells; cell++) {
    // Which strand starts at the top changes from cell to cell; so does the one that passes over.
    for (const over of [false, true]) {
      strand(cell, over ? 1 : -1);
      if (over) {
        ctx.strokeStyle = paper;
        ctx.lineWidth = 15;
        ctx.stroke();
      }
      ctx.strokeStyle = color;
      ctx.lineWidth = 7;
      ctx.stroke();
    }
  }
  ctx.restore();
}

function star(ctx: Ctx, x: number, y: number, r: number) {
  ctx.beginPath();
  for (let i = 0; i < 16; i++) {
    const radius = i % 2 ? r * 0.38 : r;
    ctx.lineTo(x + radius * Math.cos((i * Math.PI) / 8), y + radius * Math.sin((i * Math.PI) / 8));
  }
  ctx.fill();
}

function background(ctx: Ctx, style: CardStyle, w: number, h: number) {
  const { paper, line } = PALETTE[style];
  ctx.fillStyle = paper;
  ctx.fillRect(0, 0, w, h);
  if (style === "manuscript") {
    const age = ctx.createRadialGradient(w / 2, h / 2, w * 0.3, w / 2, h / 2, h * 0.75);
    age.addColorStop(0, "rgba(255,250,235,0.75)");
    age.addColorStop(1, "rgba(150,105,50,0.28)");
    ctx.fillStyle = age;
    ctx.fillRect(0, 0, w, h);
    const m = 46;
    for (const [inset, width] of [[m - 22, 3], [m + 22, 3]] as const) {
      ctx.strokeStyle = line;
      ctx.lineWidth = width;
      ctx.strokeRect(inset, inset, w - 2 * inset, h - 2 * inset);
    }
    const page = "#ecdcb9";
    ctx.fillStyle = page;
    for (const [x, y, bw, bh] of [[m - 20, m - 20, w - 2 * m + 40, 40], [m - 20, h - m - 20, w - 2 * m + 40, 40], [m - 20, m - 20, 40, h - 2 * m + 40], [w - m - 20, m - 20, 40, h - 2 * m + 40]] as const) ctx.fillRect(x, y, bw, bh);
    plait(ctx, m + 24, m, w - 2 * m - 48, 0, line, page);
    plait(ctx, m + 24, h - m, w - 2 * m - 48, 0, line, page);
    plait(ctx, m, m + 24, h - 2 * m - 48, Math.PI / 2, line, page);
    plait(ctx, w - m, m + 24, h - 2 * m - 48, Math.PI / 2, line, page);
    for (const [x, y] of [[m, m], [w - m, m], [m, h - m], [w - m, h - m]]) cross(ctx, x, y, 36, PALETTE.manuscript.accent);
    return;
  }
  if (style === "dome") {
    const sky = ctx.createRadialGradient(w / 2, 0, 0, w / 2, 0, h * 1.05);
    sky.addColorStop(0, "#1d4f86");
    sky.addColorStop(0.55, "#0f2d52");
    sky.addColorStop(1, "#081a33");
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, w, h);
    // Rings of stars round the crown of the dome, fainter towards the text.
    ctx.fillStyle = line;
    for (let ring = 1; ring <= 16; ring++) {
      const radius = ring * h * 0.075;
      const count = Math.round(6 + ring * 5);
      for (let i = 0; i < count; i++) {
        const angle = ((i + (ring % 2) / 2) / count) * Math.PI * 2;
        const [x, y] = [w / 2 + radius * Math.cos(angle), radius * Math.sin(angle)];
        // None on the frame, none behind the site's address.
        if (x < 66 || x > w - 66 || y < 66 || y > h - 66) continue;
        if (y > h - 230 && Math.abs(x - w / 2) < w * 0.24) continue;
        const middle = Math.max(0, 1 - Math.hypot((x - w / 2) / (w * 0.5), (y - h / 2) / (h * 0.42)));
        ctx.globalAlpha = 0.55 * (1 - middle) ** 2.2 + 0.05;
        star(ctx, x, y, ring % 3 ? 7 : 10);
      }
    }
    ctx.globalAlpha = 1;
  } else {
    // The folds of the cloth.
    const folds = ctx.createLinearGradient(0, 0, w, 0);
    for (let i = 0; i <= 56; i++) folds.addColorStop(i / 56, `rgba(${i % 4 < 2 ? "20,0,6" : "255,120,110"},${[0.3, 0.12, 0.1, 0.02][i % 4]})`);
    ctx.fillStyle = folds;
    ctx.fillRect(0, 0, w, h);
    const shade = ctx.createLinearGradient(0, 0, 0, h);
    shade.addColorStop(0, "rgba(20,0,6,0.45)");
    shade.addColorStop(0.4, "rgba(20,0,6,0)");
    shade.addColorStop(1, "rgba(20,0,6,0.5)");
    ctx.fillStyle = shade;
    ctx.fillRect(0, 0, w, h);
    cross(ctx, w / 2, h / 2, w * 0.8, line, 0.09);
  }
  ctx.strokeStyle = line;
  for (const [inset, width] of [[34, 4], [48, 1.5]] as const) {
    ctx.lineWidth = width;
    ctx.strokeRect(inset, inset, w - 2 * inset, h - 2 * inset);
  }
}

/** The round logo (its circle fills 427 of the picture's 512 half-width), ringed so that it sits well on any ground. */
function drawLogo(ctx: Ctx, logo: CanvasImageSource, x: number, y: number, r: number, ring: string) {
  ctx.save();
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.clip();
  const half = (r * 512) / 424;
  ctx.drawImage(logo, x - half, y - half, half * 2, half * 2);
  ctx.restore();
  ctx.strokeStyle = ring;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(x, y, r + 6, 0, Math.PI * 2);
  ctx.stroke();
}

function fontOf(lang: CardText["lang"], size: number, weight: number = LANGS[lang].weight): string {
  const { font, fallback } = LANGS[lang];
  const own = font && getComputedStyle(document.documentElement).getPropertyValue(font).trim();
  return `${weight} ${size}px ${own ? `${own}, ` : ""}${fallback}`;
}

let logoOnce: Promise<HTMLImageElement> | null = null;
const loadLogo = () =>
  (logoOnce ??= new Promise<HTMLImageElement>((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => {
      logoOnce = null;
      reject(new Error("logo not loaded"));
    };
    img.src = "/images/logo.webp";
  }));

export interface Card {
  style: CardStyle;
  size: CardSize;
  texts: readonly CardText[];
  site: string;
}

/** Draws the card; false when the text is too long for this size (the canvas then keeps its last picture). */
export async function drawVerseCard(canvas: HTMLCanvasElement, { style, size, texts, site }: Card): Promise<boolean> {
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("no 2d canvas");
  const [w, h] = CARD_SIZES[size];
  const { ink, accent } = PALETTE[style];
  const [logo] = await Promise.all([loadLogo(), ...texts.map((t) => document.fonts.load(fontOf(t.lang, 48), t.text.slice(0, 200)).catch(() => []))]);

  const measure: Measure = (s, lang, px) => {
    ctx.font = fontOf(lang, px);
    return ctx.measureText(s).width;
  };
  // In a story the phone's own controls lie over the top and the bottom edge.
  const edge = size === "story" ? 170 : 96;
  const logoRadius = 76;
  const top = edge + logoRadius * 2 + 40;
  const bottom = h - edge - 60;
  const blocks = fitTexts(texts, w - 2 * 120, bottom - top - 90, measure);
  if (!blocks) return false;

  canvas.width = w;
  canvas.height = h;
  background(ctx, style, w, h);
  drawLogo(ctx, logo, 96 + logoRadius, edge + logoRadius, logoRadius, accent);

  let y = top + (bottom - top - 90 - heightOf(blocks)) / 2;
  const rule = (from: number, to: number) => {
    const fade = ctx.createLinearGradient(from, 0, to, 0);
    fade.addColorStop(0, `${accent}00`);
    fade.addColorStop(1, accent);
    ctx.strokeStyle = fade;
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(from, y + 22);
    ctx.lineTo(to, y + 22);
    ctx.stroke();
  };
  cross(ctx, w / 2, y + 22, 44, accent);
  rule(w / 2 - 230, w / 2 - 44);
  rule(w / 2 + 230, w / 2 + 44);
  y += 90;

  ctx.textAlign = "center";
  ctx.textBaseline = "alphabetic";
  for (const block of blocks) {
    ctx.direction = LANGS[block.lang].dir;
    ctx.font = fontOf(block.lang, block.size);
    ctx.fillStyle = ink;
    for (const line of block.lines) {
      ctx.fillText(line, w / 2, y + block.leading * 0.68);
      y += block.leading;
    }
    ctx.font = fontOf(block.lang, block.refSize, block.lang === "ar" ? 700 : undefined);
    ctx.fillStyle = accent;
    ctx.fillText(block.ref, w / 2, y + block.refSize * 1.35);
    y += block.refSize * 2.1 + BLOCK_GAP;
  }

  ctx.direction = "ltr";
  ctx.font = fontOf("en", 26);
  ctx.fillStyle = ink;
  ctx.globalAlpha = 0.8;
  ctx.fillText(site, w / 2, h - edge + 4);
  ctx.globalAlpha = 1;
  return true;
}
