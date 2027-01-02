// lib/studio/draw.ts — paints a Design (lib/studio/design.ts) on a canvas in the browser: no server, no connection, the
// site's own fonts, and only pictures of our own origin or from the user's device, so the canvas can always be exported.
// Everything is measured in units of 1/1080 of the shorter side, whatever the size of the picture.
import { ART_SHEET, artColours, artOf, type ArtColour, type ArtName } from "./art";
import { DIRECTIONS, exportScale, lookOf, sizeOf, type ArabicFont, type Design, type Look } from "./design";
import { BLOCK_GAP, fitTexts, heightOf, type CardText, type Measure } from "@/lib/verse-card";

type Ctx = CanvasRenderingContext2D;

const FACES: Record<ArabicFont, { family: string; variable?: string; weight: number; scale: number; leading: number }> = {
  naskh: { family: "'Noto Naskh Arabic'", variable: "--font-naskh", weight: 700, scale: 1, leading: 1.78 },
  amiri: { family: "Amiri", weight: 700, scale: 1.06, leading: 1.72 },
  cairo: { family: "Cairo", weight: 700, scale: 0.88, leading: 1.85 },
  tajawal: { family: "Tajawal", weight: 700, scale: 0.96, leading: 1.75 },
  ruqaa: { family: "'Aref Ruqaa'", weight: 700, scale: 1, leading: 1.75 },
  vazirmatn: { family: "Vazirmatn", variable: "--font-vazirmatn", weight: 700, scale: 0.88, leading: 1.9 },
};
const LATIN = { family: "'Libre Caslon Text', Georgia", variable: "--font-libre-caslon", weight: 400 };
const COPTIC = { family: "'Noto Sans Coptic', 'Segoe UI Historic'", weight: 400 };
/** What a font without Latin signs or a rare mark falls back to. */
const REST = "--font-naskh";

const ownName = (variable?: string) => (variable ? getComputedStyle(document.documentElement).getPropertyValue(variable).trim() : "");
function fontOf(lang: CardText["lang"], size: number, font: ArabicFont): string {
  const face: { family: string; variable?: string; weight: number } = lang === "ar" ? FACES[font] : lang === "en" ? LATIN : COPTIC;
  return `${face.weight} ${size}px ${[ownName(face.variable), face.family, ownName(REST), "serif"].filter(Boolean).join(", ")}`;
}

// ---- Ornaments --------------------------------------------------------------------------------------------------------

const CROSS = "M12 0 14.5 3 13.2 4.8V10.8H19.2L21 9.5 24 12 21 14.5 19.2 13.2H13.2V19.2L14.5 21 12 24 9.5 21 10.8 19.2V13.2H4.8L3 14.5 0 12 3 9.5 4.8 10.8H10.8V4.8L9.5 3Z";

function cross(ctx: Ctx, x: number, y: number, size: number, color: string, alpha = 1) {
  ctx.save();
  ctx.translate(x - size / 2, y - size / 2);
  ctx.scale(size / 24, size / 24);
  ctx.globalAlpha *= alpha;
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

/** The same "random" numbers every time: a picture does not change between the preview and the file. */
function dice(seed: number) {
  let a = seed;
  return () => {
    a = (a * 16807) % 2147483647;
    return a / 2147483647;
  };
}
const alpha = (hex: string, a: number) => `${hex}${Math.round(a * 255).toString(16).padStart(2, "0")}`;

function gradient(ctx: Ctx, w: number, h: number, look: Look) {
  const line = DIRECTIONS[look.direction];
  const g = line ? ctx.createLinearGradient(line[0] * w, line[1] * h, line[2] * w, line[3] * h) : ctx.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, Math.hypot(w, h) / 2);
  g.addColorStop(0, look.from);
  g.addColorStop(1, look.to);
  return g;
}

// ---- Ground: colours, the template's painting, the pattern ------------------------------------------------------------

function scene(ctx: Ctx, w: number, h: number, look: Look) {
  const fill = (style: CanvasGradient | string) => {
    ctx.fillStyle = style;
    ctx.fillRect(0, 0, w, h);
  };
  const glow = (x: number, y: number, r: number, color: string) => {
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, color);
    g.addColorStop(1, `${color.slice(0, 7)}00`);
    fill(g);
  };
  switch (look.scene) {
    case "manuscript": {
      const age = ctx.createRadialGradient(w / 2, h / 2, w * 0.3, w / 2, h / 2, Math.max(w, h) * 0.75);
      age.addColorStop(0, "rgba(255,250,235,0.75)");
      age.addColorStop(1, "rgba(150,105,50,0.28)");
      return fill(age);
    }
    case "parchment": {
      const next = dice(7);
      for (let i = 0; i < 90; i++) glow(next() * w, next() * h, 30 + next() * 150, alpha(next() > 0.5 ? "#8a5a22" : "#fff6dc", 0.05 + next() * 0.06));
      ctx.lineWidth = 1;
      for (let i = 0; i < 260; i++) {
        const [x, y] = [next() * w, next() * h];
        ctx.strokeStyle = alpha("#6b4215", 0.05 + next() * 0.08);
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(x + 20 + next() * 70, y + (next() - 0.5) * 8);
        ctx.stroke();
      }
      const edge = ctx.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.42, w / 2, h / 2, Math.hypot(w, h) / 2);
      edge.addColorStop(0, "rgba(94,52,12,0)");
      edge.addColorStop(1, "rgba(94,52,12,0.42)");
      return fill(edge);
    }
    case "dome": {
      const sky = ctx.createRadialGradient(w / 2, 0, 0, w / 2, 0, h * 1.05);
      sky.addColorStop(0, look.from);
      sky.addColorStop(0.55, "#0f2d52");
      sky.addColorStop(1, look.to);
      fill(sky);
      // Rings of stars round the crown of the dome, fainter towards the text.
      ctx.fillStyle = look.accent;
      const step = Math.max(h, w * 0.7) * 0.075;
      for (let ring = 1; ring <= 16; ring++) {
        const count = Math.round(6 + ring * 5);
        for (let i = 0; i < count; i++) {
          const angle = ((i + (ring % 2) / 2) / count) * Math.PI * 2;
          const [x, y] = [w / 2 + ring * step * Math.cos(angle), ring * step * Math.sin(angle)];
          // None on the frame, none behind the site's address.
          if (x < 66 || x > w - 66 || y < 66 || y > h - 66 || (y > h - 230 && Math.abs(x - w / 2) < 260)) continue;
          const middle = Math.max(0, 1 - Math.hypot((x - w / 2) / (w * 0.5), (y - h / 2) / (h * 0.42)));
          ctx.globalAlpha = 0.55 * (1 - middle) ** 2.2 + 0.05;
          star(ctx, x, y, ring % 3 ? 7 : 10);
        }
      }
      ctx.globalAlpha = 1;
      return;
    }
    case "curtain": {
      const folds = ctx.createLinearGradient(0, 0, w, 0);
      const count = Math.max(4, Math.round((56 * w) / 1080 / 4) * 4);
      for (let i = 0; i <= count; i++) folds.addColorStop(i / count, `rgba(${i % 4 < 2 ? "20,0,6" : "255,120,110"},${[0.3, 0.12, 0.1, 0.02][i % 4]})`);
      fill(folds);
      const shade = ctx.createLinearGradient(0, 0, 0, h);
      shade.addColorStop(0, "rgba(20,0,6,0.45)");
      shade.addColorStop(0.4, "rgba(20,0,6,0)");
      shade.addColorStop(1, "rgba(20,0,6,0.5)");
      fill(shade);
      return cross(ctx, w / 2, h / 2, Math.min(w, h) * 0.8, look.accent, 0.09);
    }
    case "glow": {
      const dark = look.ink > "#aaaaaa";
      for (const [x, y, c] of [[0.15, 0.12, "#ffb37a"], [0.9, 0.25, "#8ec5ff"], [0.8, 0.92, "#f7a6c4"], [0.1, 0.85, "#ffe29a"]] as const) glow(x * w, y * h, Math.max(w, h) * 0.55, alpha(c, dark ? 0.34 : 0.3));
      return;
    }
    case "window": {
      // Coloured panes between lead lines round the edge, and their light falling inwards.
      const colours = ["#c0392b", "#e0a526", "#1f6fb2", "#1e8a5a", "#7b3fa0", "#d9622b"];
      const next = dice(33);
      const border = 104;
      for (const [x, y, c] of [[0.5, 0, "#ffcf5c"], [0, 0.55, "#1f6fb2"], [1, 0.5, "#c0392b"], [0.5, 1, "#7b3fa0"]] as const) glow(x * w, y * h, Math.min(w, h) * 0.75, alpha(c, 0.34));
      ctx.lineWidth = 6;
      ctx.strokeStyle = "#0a0a14";
      const pane = (points: readonly (readonly [number, number])[]) => {
        ctx.beginPath();
        points.forEach(([x, y]) => ctx.lineTo(x, y));
        ctx.closePath();
        ctx.fillStyle = colours[Math.floor(next() * colours.length)];
        ctx.globalAlpha = 0.72 + next() * 0.28;
        ctx.fill();
        ctx.globalAlpha = 1;
        ctx.stroke();
      };
      const side = (length: number, at: (along: number, depth: number) => readonly [number, number]) => {
        const count = Math.round(length / 120);
        const cell = length / count;
        for (let i = 0; i < count; i++) {
          const [a, b, mid] = [i * cell, (i + 1) * cell, (i + 0.5) * cell];
          pane([at(a, 0), at(b, 0), at(mid, border)]);
          if (i < count - 1) pane([at(b, 0), at(b + cell / 2, border), at(mid, border)]);
        }
      };
      side(w, (a, d) => [a, d]);
      side(w, (a, d) => [a, h - d]);
      side(h, (a, d) => [d, a]);
      return side(h, (a, d) => [w - d, a]);
    }
  }
}

function pattern(ctx: Ctx, w: number, h: number, { pattern: kind, accent }: Look) {
  ctx.save();
  if (kind === "crosses") for (let y = 60, row = 0; y < h; y += 120, row++) for (let x = row % 2 ? 120 : 60; x < w; x += 120) cross(ctx, x, y, 30, accent, 0.13);
  if (kind === "stars") {
    ctx.fillStyle = accent;
    ctx.globalAlpha = 0.22;
    const next = dice(11);
    for (let i = 0; i < (w * h) / 16_000; i++) star(ctx, next() * w, next() * h, 3 + next() * 7);
  }
  if (kind === "weave") {
    ctx.strokeStyle = accent;
    ctx.globalAlpha = 0.1;
    ctx.lineWidth = 2;
    for (let d = -h; d < w + h; d += 54) {
      ctx.beginPath();
      ctx.moveTo(d, 0);
      ctx.lineTo(d + h, h);
      ctx.moveTo(d, 0);
      ctx.lineTo(d - h, h);
      ctx.stroke();
    }
  }
  if (kind === "rays") {
    ctx.translate(w / 2, h);
    const far = Math.hypot(w, h);
    for (let i = 0; i < 18; i++) {
      const from = Math.PI + (i / 18) * Math.PI;
      const ray = ctx.createRadialGradient(0, 0, 0, 0, 0, far);
      ray.addColorStop(0, alpha(accent, 0.28));
      ray.addColorStop(1, alpha(accent, 0));
      ctx.fillStyle = ray;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.arc(0, 0, far, from, from + Math.PI / 36);
      ctx.fill();
    }
  }
  ctx.restore();
}

// ---- Frames -----------------------------------------------------------------------------------------------------------

/** How far the text stays from the sides, and from the top and bottom. */
const INSETS: Record<Look["frame"], readonly [number, number]> = {
  plait: [120, 96], double: [110, 92], scroll: [140, 150], corners: [116, 92], arch: [190, 150], glass: [150, 120], panes: [170, 150], rule: [110, 92], branch: [130, 100], none: [100, 80],
};

function frame(ctx: Ctx, w: number, h: number, look: Look) {
  const { accent, ink } = look;
  const box = (inset: number, width: number, color: string) => {
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.strokeRect(inset, inset, w - 2 * inset, h - 2 * inset);
  };
  /** Draws something for the top left corner in all four. */
  const corners = (draw: () => void, only: readonly number[] = [0, 1, 2, 3]) => {
    for (const i of only) {
      ctx.save();
      ctx.translate(i % 2 ? w : 0, i > 1 ? h : 0);
      ctx.scale(i % 2 ? -1 : 1, i > 1 ? -1 : 1);
      draw();
      ctx.restore();
    }
  };
  switch (look.frame) {
    case "plait": {
      const m = 46;
      box(m - 22, 3, ink);
      box(m + 22, 3, ink);
      ctx.fillStyle = look.to;
      for (const [x, y, bw, bh] of [[m - 20, m - 20, w - 2 * m + 40, 40], [m - 20, h - m - 20, w - 2 * m + 40, 40], [m - 20, m - 20, 40, h - 2 * m + 40], [w - m - 20, m - 20, 40, h - 2 * m + 40]] as const) ctx.fillRect(x, y, bw, bh);
      plait(ctx, m + 24, m, w - 2 * m - 48, 0, ink, look.to);
      plait(ctx, m + 24, h - m, w - 2 * m - 48, 0, ink, look.to);
      plait(ctx, m, m + 24, h - 2 * m - 48, Math.PI / 2, ink, look.to);
      plait(ctx, w - m, m + 24, h - 2 * m - 48, Math.PI / 2, ink, look.to);
      return corners(() => cross(ctx, m, m, 36, accent));
    }
    case "double":
      box(34, 4, accent);
      return box(48, 1.5, accent);
    case "scroll": {
      // The two rollers of the scroll, with their knobs.
      for (const y of [46, h - 46]) {
        const wood = ctx.createLinearGradient(0, y - 34, 0, y + 34);
        wood.addColorStop(0, "#5a3313");
        wood.addColorStop(0.4, "#b27a3c");
        wood.addColorStop(1, "#45250c");
        ctx.fillStyle = "rgba(60,30,5,0.28)";
        ctx.fillRect(56, y < h / 2 ? y + 34 : y - 50, w - 112, 16);
        ctx.fillStyle = wood;
        ctx.beginPath();
        ctx.roundRect(44, y - 30, w - 88, 60, 18);
        ctx.roundRect(10, y - 17, 44, 34, 14);
        ctx.roundRect(w - 54, y - 17, 44, 34, 14);
        ctx.fill();
      }
      ctx.strokeStyle = alpha(accent, 0.5);
      ctx.lineWidth = 2;
      for (const x of [60, w - 60]) {
        ctx.beginPath();
        ctx.moveTo(x, 84);
        ctx.lineTo(x, h - 84);
        ctx.stroke();
      }
      return;
    }
    case "corners":
      return corners(() => {
        ctx.strokeStyle = accent;
        for (const [d, width, length] of [[36, 5, 250], [52, 2, 210]] as const) {
          ctx.lineWidth = width;
          ctx.beginPath();
          ctx.moveTo(d, d + length);
          ctx.lineTo(d, d + 34);
          ctx.quadraticCurveTo(d + 34, d + 34, d + 34, d);
          ctx.lineTo(d + length, d);
          ctx.stroke();
        }
        cross(ctx, 44, 44, 30, accent);
      });
    case "arch": {
      // A niche as in an icon: two columns and a round arch; the wall around it is darker.
      const [x, r] = [84, (w - 168) / 2];
      const spring = Math.min(70 + r, h * 0.42);
      const shape = (d: number) => {
        const path = new Path2D();
        path.moveTo(x + d, h - 64 - d);
        path.lineTo(x + d, spring);
        path.ellipse(w / 2, spring, r - d, spring - 64 - d, 0, Math.PI, 0);
        path.lineTo(w - x - d, h - 64 - d);
        path.closePath();
        return path;
      };
      const wall = new Path2D();
      wall.rect(0, 0, w, h);
      wall.addPath(shape(0));
      ctx.fillStyle = alpha(accent, 0.2);
      ctx.fill(wall, "evenodd");
      for (const [d, width] of [[0, 9], [18, 2.5]] as const) {
        ctx.strokeStyle = accent;
        ctx.lineWidth = width;
        ctx.stroke(shape(d));
      }
      ctx.fillStyle = accent;
      for (const cx of [x + 9, w - x - 9]) for (const y of [spring, h - 64]) ctx.fillRect(cx - 24, y - 11, 48, 22);
      return box(24, 3, accent);
    }
    case "glass": {
      ctx.save();
      ctx.shadowColor = "rgba(0,0,0,0.3)";
      ctx.shadowBlur = 50;
      ctx.fillStyle = "rgba(14,18,38,0.34)";
      ctx.beginPath();
      ctx.roundRect(64, 64, w - 128, h - 128, 54);
      ctx.fill();
      ctx.restore();
      const shine = ctx.createLinearGradient(0, 64, w, h);
      shine.addColorStop(0, "rgba(255,255,255,0.7)");
      shine.addColorStop(0.5, "rgba(255,255,255,0.12)");
      shine.addColorStop(1, "rgba(255,255,255,0.45)");
      ctx.strokeStyle = shine;
      ctx.lineWidth = 3;
      return ctx.stroke();
    }
    case "panes":
      if (look.ownGround) box(60, 10, accent);
      ctx.fillStyle = "rgba(8,8,22,0.55)";
      ctx.fillRect(110, 110, w - 220, h - 220);
      return box(110, 6, "#0a0a14");
    case "rule":
      ctx.fillStyle = accent;
      ctx.fillRect(0, 0, w, 14);
      ctx.fillRect(w / 2 - 60, h - 52, 120, 4);
      return;
    case "branch":
      return corners(() => {
        // An olive branch along the corner: leaves in pairs, fruit between them.
        const at = (i: number) => [40 + 300 * i, 40 + 210 * (1 - i) ** 2] as const;
        ctx.strokeStyle = accent;
        ctx.lineWidth = 4;
        ctx.beginPath();
        for (let i = 0; i <= 1; i += 0.05) ctx.lineTo(...at(i));
        ctx.stroke();
        for (let n = 0; n < 9; n++) {
          const [x, y] = at(0.06 + n * 0.11);
          ctx.fillStyle = alpha(n % 3 === 1 ? accent : ink, n % 3 === 1 ? 0.95 : 0.55);
          for (const turn of [-1, 1]) {
            ctx.save();
            ctx.translate(x, y);
            ctx.rotate(-0.5 + n * 0.07 + turn * 0.85);
            ctx.beginPath();
            ctx.ellipse(27, 0, 27, 9, 0, 0, Math.PI * 2);
            ctx.fill();
            ctx.restore();
          }
        }
      }, [1, 2]);
  }
}

/** One of the sacred drawings, `size` wide, round a middle point. */
function drawArt(ctx: Ctx, name: ArtName, x: number, y: number, size: number, colour: ArtColour, ink: string, opacity: number) {
  const colours = artColours(name, colour, ink);
  // Painted aside, so that parts that lie over each other do not show through when it is faint.
  const k = ctx.getTransform().a;
  const side = Math.max(1, Math.round(size * k));
  const sheet = document.createElement("canvas");
  sheet.width = sheet.height = side;
  const c = sheet.getContext("2d");
  if (!c) return;
  c.scale(side / ART_SHEET, side / ART_SHEET);
  c.translate((ART_SHEET - 100) / 2, (ART_SHEET - 100) / 2);
  c.lineCap = c.lineJoin = "round";
  for (const s of artOf(name).shapes) {
    const path = new Path2D(s.d);
    if (s.w) {
      c.strokeStyle = colours[s.c];
      c.lineWidth = s.w;
      c.stroke(path);
    } else {
      c.fillStyle = colours[s.c];
      c.fill(path);
    }
  }
  ctx.save();
  ctx.globalAlpha = opacity;
  ctx.drawImage(sheet, x - size / 2, y - size / 2, size, size);
  ctx.restore();
}

// ---- The picture ------------------------------------------------------------------------------------------------------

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

export interface Picture {
  design: Design;
  texts: readonly CardText[];
  /** The site's address, written small at the bottom. */
  site: string;
  /** A picture from the user's device as the ground. */
  photo?: ImageBitmap | HTMLImageElement | null;
}
/** "ok"; "limited": the letters are as large as the picture allows, smaller than asked; "long": the text does not fit. */
export type DrawResult = "ok" | "limited" | "long";

/** Paints the picture, `times` as large as its size. With "long" the canvas keeps its last picture. */
export async function drawPicture(canvas: HTMLCanvasElement, { design, texts, site, photo }: Picture, times: 1 | 2 | 3 = 1): Promise<DrawResult> {
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("no 2d canvas");
  const look = lookOf(design);
  const face = FACES[look.font];
  const [width, height] = sizeOf(design);
  const unit = Math.min(width, height) / 1080;
  const [w, h] = [width / unit, height / unit];
  const [logo] = await Promise.all([design.logo ? loadLogo() : null, ...texts.map((t) => document.fonts.load(fontOf(t.lang, 48, look.font), (t.text + t.ref).slice(0, 300)).catch(() => []))]);

  const measure: Measure = (s, lang, px) => {
    ctx.font = fontOf(lang, px, look.font);
    return ctx.measureText(s).width;
  };
  const [sideInset, endInset] = INSETS[look.frame];
  // In a story the phone's own controls lie over the top and the bottom edge.
  const edge = Math.max(endInset, h / w > 1.6 ? 170 : 0);
  const r = 76;
  const wide = w > h * 1.25;
  const logoTop = design.corner.startsWith("top");
  // Beside the text where the picture is wide, else above or below it.
  const logoRoom = design.logo && !wide ? r * 2 + 30 : 0;
  // Above or below the words the drawing takes at most 45% of the height that is left for both.
  const room0 = h - 2 * edge;
  const artSide = design.art ? 360 * design.artSize : 0;
  const artBlock = design.art && (design.artPlace === "above" || design.artPlace === "below") ? Math.min(artSide, room0 * 0.45) : 0;
  // Beside the logo there is room already: a drawing above the words starts at the logo's own height.
  const headRoom = Math.max(logoTop ? logoRoom : 0, design.artPlace === "above" && artBlock ? artBlock + 18 : 0);
  const top = edge + headRoom + 10;
  const footRoom = design.artPlace === "below" && artBlock ? artBlock + 18 : 0;
  const bottom = h - edge - Math.max(design.address ? 56 : 10, logoTop ? 0 : logoRoom) - footRoom;
  const ornamentRoom = look.ornament ? 84 : 0;
  const pad = Math.max(40, sideInset * design.margin + (wide && design.logo ? r * 2 + 10 : 0));
  const column = Math.max(200, Math.min(w - 2 * pad, wide ? 1500 : w));
  const blocks = fitTexts(texts, column, bottom - top - ornamentRoom, measure, { scale: design.scale, leading: design.leading, face });
  if (!blocks) return "long";

  const scale = exportScale(width, height, times);
  canvas.width = Math.round(width * scale);
  canvas.height = Math.round(height * scale);
  ctx.scale(canvas.width / w, canvas.height / h);
  ctx.imageSmoothingQuality = "high";

  ctx.fillStyle = gradient(ctx, w, h, look);
  ctx.fillRect(0, 0, w, h);
  if (photo) {
    const cover = Math.max(w / photo.width, h / photo.height);
    ctx.drawImage(photo, (w - photo.width * cover) / 2, (h - photo.height * cover) / 2, photo.width * cover, photo.height * cover);
    // A veil in the colour of the ground keeps the words readable.
    ctx.globalAlpha = 0.62;
    ctx.fillStyle = gradient(ctx, w, h, look);
    ctx.fillRect(0, 0, w, h);
    ctx.globalAlpha = 1;
  } else if (!look.ownGround) scene(ctx, w, h, look);
  pattern(ctx, w, h, look);
  frame(ctx, w, h, look);

  if (design.art) {
    const side = artBlock || artSide;
    const [x, y] =
      design.artPlace === "free" ? [design.artX * w, design.artY * h] : design.artPlace === "behind" ? [w / 2, h / 2] : [w / 2, design.artPlace === "above" ? top - 18 - side / 2 : bottom + 18 + side / 2];
    drawArt(ctx, design.art, x, y, side, design.artColour, look.ink, design.artOpacity);
  }

  if (logo) {
    // Clear of the frame: inside the coloured panes, and in the corner outside the arch.
    const spandrel = look.frame === "arch" && logoTop;
    const radius = spandrel ? 62 : r;
    const lx = (spandrel ? 42 : look.frame === "panes" ? 132 : look.frame === "arch" ? 126 : 96) + radius;
    const ly = (spandrel ? Math.max(42, edge - 150 + 42) : edge) + radius;
    ctx.globalAlpha = design.logoOpacity;
    drawLogo(ctx, logo, design.corner.endsWith("left") ? lx : w - lx, logoTop ? ly : h - ly, radius, look.accent);
    ctx.globalAlpha = 1;
  }

  const rtl = texts[0]?.lang === "ar";
  const centred = design.align === "center";
  const xOf = (right: boolean) => (centred ? w / 2 : right ? (w + column) / 2 : (w - column) / 2);
  let y = top + (bottom - top - ornamentRoom - heightOf(blocks)) / 2;
  if (look.ornament) {
    const rule = (from: number, to: number) => {
      const fade = ctx.createLinearGradient(from, 0, to, 0);
      fade.addColorStop(0, alpha(look.accent, 0));
      fade.addColorStop(1, look.accent);
      ctx.strokeStyle = fade;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(from, y + 22);
      ctx.lineTo(to, y + 22);
      ctx.stroke();
    };
    const x = centred ? w / 2 : rtl ? xOf(true) - 22 : xOf(false) + 22;
    cross(ctx, x, y + 22, 44, look.accent);
    if (centred || rtl) rule(x - 230, x - 44);
    if (centred || !rtl) rule(x + 230, x + 44);
    y += ornamentRoom;
  }

  ctx.textBaseline = "alphabetic";
  for (const block of blocks) {
    const right = block.lang === "ar";
    const x = xOf(right);
    ctx.direction = right ? "rtl" : "ltr";
    ctx.textAlign = centred ? "center" : right ? "right" : "left";
    ctx.font = fontOf(block.lang, block.size, look.font);
    ctx.fillStyle = look.ink;
    for (const line of block.lines) {
      ctx.fillText(line, x, y + block.leading / 2 + block.size * 0.32);
      y += block.leading;
    }
    if (block.ref) {
      ctx.font = fontOf(block.lang, block.refSize, look.font);
      ctx.fillStyle = look.accent;
      const base = y + block.refSize * 1.35;
      ctx.fillText(block.ref, x, base, column);
      const long = Math.min(column, ctx.measureText(block.ref).width);
      const left = centred ? x - long / 2 : right ? x - long : x;
      ctx.strokeStyle = look.accent;
      ctx.lineWidth = 2.5;
      const middle = base - block.refSize * 0.32;
      if (design.credit === "pill") {
        ctx.beginPath();
        ctx.roundRect(left - (centred ? 28 : 0) - (centred ? 0 : right ? 28 : 28), middle - block.refSize * 0.95, long + 56, block.refSize * 1.9, block.refSize);
        ctx.stroke();
      }
      if (design.credit === "line") {
        ctx.beginPath();
        for (const [from, to] of centred ? [[left - 90, left - 22], [left + long + 22, left + long + 90]] : right ? [[left - 90, left - 22]] : [[left + long + 22, left + long + 90]]) {
          ctx.moveTo(from, middle);
          ctx.lineTo(to, middle);
        }
        ctx.stroke();
      }
      y += block.refSize * 2.1;
    }
    y += BLOCK_GAP;
  }

  if (design.address) {
    ctx.direction = "ltr";
    ctx.textAlign = "center";
    ctx.font = fontOf("en", 26, look.font);
    ctx.fillStyle = look.ink;
    ctx.globalAlpha = 0.8;
    ctx.fillText(site, w / 2, h - edge + 4);
    ctx.globalAlpha = 1;
  }
  const natural = design.scale > 1 ? fitTexts(texts, column, bottom - top - ornamentRoom, measure, { leading: design.leading, face }) : null;
  return natural && blocks[0].size < Math.round(natural[0].size * design.scale) - 1 ? "limited" : "ok";
}
