// lib/studio/art.ts — the sacred drawings of the picture studio, as paths on a 100 × 100 sheet: no files, no connection,
// sharp at every size and in any colour. Each shape says which of the drawing's four colours it takes.
// They are emblems in the manner of Coptic ornament, drawn for this site; none is a portrait.

export interface Shape {
  d: string;
  /** Which colour: 0 main, 1 second, 2 dark, 3 light. */
  c: 0 | 1 | 2 | 3;
  /** A line of this width instead of a filled shape. */
  w?: number;
}
/** The sheet with a margin, for rays and lines that touch its edge. */
export const ART_SHEET = 104;
export const ART_GROUPS = ["christ", "nativity", "mary", "feasts", "saints"] as const;
export type ArtGroup = (typeof ART_GROUPS)[number];
interface Art {
  group: ArtGroup;
  shapes: Shape[];
  colours: readonly [string, string, string, string];
}

const n = (x: number) => Math.round(x * 100) / 100;
const at = (x: number, y: number) => `${n(x)} ${n(y)}`;
const dot = (x: number, y: number, r: number, ry = r) => `M${at(x - r, y)}a${n(r)} ${n(ry)} 0 1 0 ${n(2 * r)} 0a${n(r)} ${n(ry)} 0 1 0 ${n(-2 * r)} 0Z`;
const line = (...p: number[]) => p.reduce((s, v, i) => s + (i % 2 ? ` ${n(v)}` : `${i ? "L" : "M"}${n(v)}`), "");
/** Rays (or the points of a star) round a centre. */
function rays(x: number, y: number, inner: number, outer: number, count: number, turn = 0, spread = 0.5): string {
  let d = "";
  for (let i = 0; i < count; i++) {
    const a = turn - Math.PI / 2 + (i * 2 * Math.PI) / count;
    const half = (Math.PI / count) * spread;
    d += `M${at(x + inner * Math.cos(a - half), y + inner * Math.sin(a - half))}L${at(x + outer * Math.cos(a), y + outer * Math.sin(a))}L${at(x + inner * Math.cos(a + half), y + inner * Math.sin(a + half))}Z`;
  }
  return d;
}
function star(x: number, y: number, outer: number, inner: number, points: number, turn = 0): string {
  let d = "";
  for (let i = 0; i < points * 2; i++) {
    const a = turn - Math.PI / 2 + (i * Math.PI) / points;
    const r = i % 2 ? inner : outer;
    d += `${i ? "L" : "M"}${at(x + r * Math.cos(a), y + r * Math.sin(a))}`;
  }
  return `${d}Z`;
}
/** The Coptic cross: equal arms that end in three points. */
function cross(x: number, y: number, size: number): string {
  const k = size / 24;
  const p = [12, 0, 14.5, 3, 13.2, 4.8, 13.2, 10.8, 19.2, 10.8, 21, 9.5, 24, 12, 21, 14.5, 19.2, 13.2, 13.2, 13.2, 13.2, 19.2, 14.5, 21, 12, 24, 9.5, 21, 10.8, 19.2, 10.8, 13.2, 4.8, 13.2, 3, 14.5, 0, 12, 3, 9.5, 4.8, 10.8, 10.8, 10.8, 10.8, 4.8, 9.5, 3];
  return `${line(...p.map((v, i) => (i % 2 ? y : x) - size / 2 + v * k))}Z`;
}
/** A Latin cross of straight beams. */
const beams = (x: number, top: number, bottom: number, arm: number, w: number, span: number) =>
  `M${at(x - w / 2, top)}h${w}V${n(arm)}h${n(span - w / 2)}v${w}h${n(-span + w / 2)}V${n(bottom)}h${-w}V${n(arm + w)}h${n(-span + w / 2)}v${-w}h${n(span - w / 2)}Z`;
/** A leaf from one point to another, `fat` wide. */
function leaf(x1: number, y1: number, x2: number, y2: number, fat: number): string {
  const [mx, my] = [(x1 + x2) / 2, (y1 + y2) / 2];
  const long = Math.hypot(x2 - x1, y2 - y1) || 1;
  const [nx, ny] = [(-(y2 - y1) / long) * fat, ((x2 - x1) / long) * fat];
  return `M${at(x1, y1)}Q${at(mx + nx, my + ny)} ${at(x2, y2)}Q${at(mx - nx, my - ny)} ${at(x1, y1)}Z`;
}
/** A palm branch: leaves in pairs along a curved stem. */
function palm(x: number, y: number, length: number, lean: number, pairs = 8): { leaves: string; stem: string } {
  const p = (i: number) => [x + lean * i * i, y - length * i] as const;
  let leaves = "";
  for (let k = 1; k <= pairs; k++) {
    const i = 0.16 + (k / pairs) * 0.84;
    const [px, py] = p(i);
    const size = length * 0.3 * (1.15 - i * 0.6);
    for (const side of [-1, 1]) leaves += leaf(px, py, px + side * size + lean * 0.12, py - size * 0.72, size * 0.24);
  }
  const [mx, my] = p(0.5);
  const [ex, ey] = p(1);
  return { leaves, stem: `M${at(x, y)}Q${at(mx - lean * 0.12, my)} ${at(ex, ey)}` };
}
const halo = (x: number, y: number, r: number): Shape[] => [{ d: dot(x, y, r), c: 0 }, { d: dot(x, y, r - 1.6), c: 1, w: 0.9 }];
/** Shoulders and robe of a standing figure, from the neck down to the hem. */
const robe = (x: number, neck: number, hem: number, half: number) =>
  `M${at(x - 4, neck)}C${at(x - half * 0.9, neck + 3)} ${at(x - half * 0.95, neck + 12)} ${at(x - half, hem)}H${n(x + half)}C${at(x + half * 0.95, neck + 12)} ${at(x + half * 0.9, neck + 3)} ${at(x + 4, neck)}Z`;
const wing = (x: number, y: number, side: 1 | -1, size: number): string => {
  let d = "";
  for (let i = 0; i < 6; i++) d += leaf(x, y + i * size * 0.05, x + side * size * (1 - i * 0.1), y - size * (0.62 - i * 0.24), size * 0.13);
  return d;
};
const flame = (x: number, y: number, h: number) =>
  `M${at(x, y - h)}C${at(x + h * 0.12, y - h * 0.62)} ${at(x + h * 0.42, y - h * 0.5)} ${at(x + h * 0.3, y - h * 0.16)}C${at(x + h * 0.24, y + h * 0.05)} ${at(x - h * 0.24, y + h * 0.05)} ${at(x - h * 0.3, y - h * 0.16)}C${at(x - h * 0.36, y - h * 0.44)} ${at(x - h * 0.06, y - h * 0.56)} ${at(x, y - h)}Z`;
/** A dove flying down, its wings open. */
const dove = (x: number, y: number, k: number): string =>
  [
    `M${at(x, y + 15 * k)}C${at(x - 5 * k, y + 8 * k)} ${at(x - 5 * k, y - 2 * k)} ${at(x, y - 8 * k)}C${at(x + 5 * k, y - 2 * k)} ${at(x + 5 * k, y + 8 * k)} ${at(x, y + 15 * k)}Z`,
    dot(x, y + 14 * k, 3.4 * k),
    `M${at(x - 1.4 * k, y + 16.6 * k)}L${at(x, y + 21 * k)}L${at(x + 1.4 * k, y + 16.6 * k)}Z`,
    ...([-1, 1] as const).map((s) => `M${at(x + s * 2 * k, y + 6 * k)}C${at(x + s * 12 * k, y + 2 * k)} ${at(x + s * 22 * k, y - 6 * k)} ${at(x + s * 30 * k, y - 15 * k)}C${at(x + s * 29 * k, y - 4 * k)} ${at(x + s * 25 * k, y + 1 * k)} ${at(x + s * 20 * k, y + 3 * k)}C${at(x + s * 17 * k, y + 8 * k)} ${at(x + s * 10 * k, y + 11 * k)} ${at(x + s * 2 * k, y + 11 * k)}Z`),
    `M${at(x - 2 * k, y - 6 * k)}L${at(x - 8 * k, y - 20 * k)}Q${at(x, y - 16 * k)} ${at(x + 8 * k, y - 20 * k)}L${at(x + 2 * k, y - 6 * k)}Z`,
  ].join("");
const crown = (x: number, y: number, w: number, h: number) =>
  `M${at(x - w / 2, y)}L${at(x - w / 2 - w * 0.06, y - h)}L${at(x - w * 0.25, y - h * 0.5)}L${at(x, y - h * 1.2)}L${at(x + w * 0.25, y - h * 0.5)}L${at(x + w / 2 + w * 0.06, y - h)}L${at(x + w / 2, y)}Z`;

const GOLD = "#c9962e";
const INK = "#3b2412";
const IVORY = "#fdf4dd";
const WINE = "#8c1d38";
const BLUE = "#1f4e86";
const LEAF = "#5d7a35";

const bigPalm = palm(50, 94, 84, 14, 11);
const leftPalm = palm(30, 92, 70, -14, 9);
const rightPalm = palm(70, 92, 70, 14, 9);

/** A saint as an emblem: a halo, a head covered as the saint is shown, a robe, and what the saint carries. */
const figure = (robeColour: Shape["c"], extra: Shape[], hood = true): Shape[] => [
  ...halo(50, 27, 19),
  { d: robe(50, 41, 96, 25), c: robeColour },
  ...(hood ? [{ d: `M50 10C37 11 36 26 37 44H63C64 26 63 11 50 10Z`, c: 2 as const }] : []),
  { d: dot(50, 27, 8.4, 10.4), c: 3 },
  ...extra,
];
const beard = (long: number): Shape => ({ d: `M41.8 29C42 ${36 + long * 0.4} 46 ${40 + long} 50 ${42 + long}C54 ${40 + long} 58 ${36 + long * 0.4} 58.2 29C55 33 45 33 41.8 29Z`, c: 1 });

export const ART = {
  // ---- The Lord Jesus Christ ----
  pantocrator: {
    group: "christ",
    colours: [GOLD, "#6b3d1b", WINE, IVORY],
    shapes: [
      { d: dot(50, 32, 25), c: 0 },
      { d: `M47.4 7.4H52.6V16H47.4ZM25.2 29.4V34.6H34V29.4ZM74.8 29.4V34.6H66V29.4Z`, c: 2 },
      { d: `M50 13C36 13 35 29 35.5 45C40 52 60 52 64.5 45C65 29 64 13 50 13Z`, c: 1 },
      { d: robe(50, 47, 98, 35), c: 2 },
      { d: dot(50, 32, 9.6, 13), c: 3 },
      { d: `M40.6 34C41 46 46 53 50 54C54 53 59 46 59.4 34C55 41 45 41 40.6 34Z`, c: 1 },
      { d: `M22 98C24 78 34 62 47 52L53 60C42 70 37 82 36 98Z`, c: 0 },
      { d: `M58 68H80V94H58Z`, c: 0 },
      { d: cross(69, 81, 15), c: 2 },
      { d: `M38 66C36 62 37 58 39 57L40.5 63L41.5 54C42.5 52.5 44.5 53 44.5 55L44.6 62C47 63 47 69 44 72C41 73 39 70 38 66Z`, c: 3 },
    ],
  },
  shepherd: {
    group: "christ",
    colours: [GOLD, "#6b3d1b", BLUE, IVORY],
    shapes: [
      ...halo(46, 25, 18),
      { d: `M46 9C35 10 35 24 35.5 38H56.5C57 24 57 10 46 9Z`, c: 1 },
      { d: robe(46, 40, 97, 23), c: 2 },
      { d: dot(46, 25, 7.6, 9.8), c: 3 },
      { d: `M38.6 27C39 36 43 40 46 41C49 40 53 36 53.4 27C50 32 42 32 38.6 27Z`, c: 1 },
      // the lamb on His shoulders
      { d: `M27 43C27 37 34 36 38 39C42 42 50 42 54 39C60 36 68 38 69 43C70 50 62 53 46 52C34 52 27 49 27 43Z`, c: 3 },
      { d: `M66 38C70 33 78 34 80 40C78 44 72 46 67 44Z`, c: 3 },
      { d: `M70 35L73 30L75 35Z`, c: 3 },
      { d: dot(75, 39, 1), c: 1 },
      { d: `M32 50L34 62M40 52L41 63M56 52L54 62`, c: 3, w: 2.6 },
      { d: `M84 97V34C84 22 70 22 71 32`, c: 0, w: 3 },
    ],
  },
  cross: {
    group: "christ",
    colours: [GOLD, WINE, INK, IVORY],
    shapes: [
      { d: rays(50, 50, 20, 47, 24, Math.PI / 24, 0.4), c: 0 },
      { d: cross(50, 50, 88), c: 1 },
      { d: cross(50, 50, 88), c: 0, w: 1.6 },
      { d: dot(50, 50, 10), c: 0 },
      { d: cross(50, 50, 13), c: 3 },
      ...[[31, 31], [69, 31], [31, 69], [69, 69]].map(([x, y]) => ({ d: cross(x, y, 12), c: 0 as const })),
    ],
  },
  chirho: {
    group: "christ",
    colours: [GOLD, WINE, INK, IVORY],
    shapes: [
      { d: dot(50, 50, 46), c: 0, w: 4 },
      { d: dot(50, 50, 40.5), c: 1, w: 1.4 },
      { d: `M50 14V88`, c: 1, w: 6.5 },
      { d: `M50 17H57C72 17 72 42 57 42H50`, c: 1, w: 6.5 },
      { d: `M26 32L74 80M74 32L26 80`, c: 0, w: 5.5 },
    ],
  },
  alphaomega: {
    group: "christ",
    colours: [GOLD, WINE, INK, IVORY],
    shapes: [
      { d: beams(50, 6, 94, 30, 7, 22), c: 0 },
      { d: dot(50, 33.5, 13), c: 0, w: 2 },
      { d: `M8 78L19 48L30 78M12 68H26`, c: 1, w: 4.6 },
      { d: `M70 77H77C68 70 68 50 82 50C96 50 96 70 87 77H94`, c: 1, w: 4.6 },
    ],
  },
  ichthys: {
    group: "christ",
    colours: [GOLD, WINE, BLUE, IVORY],
    shapes: [
      { d: `M6 50C24 22 58 22 92 72M6 50C24 78 58 78 92 28`, c: 2, w: 5 },
      { d: dot(22, 47, 2.6), c: 2 },
      { d: cross(46, 50, 22), c: 0 },
      { d: `M8 88Q18 82 28 88T48 88T68 88T92 88`, c: 2, w: 2.2 },
    ],
  },
  lamb: {
    group: "christ",
    colours: [GOLD, WINE, "#6b5a44", "#fffaf0"],
    shapes: [
      { d: `M60 90V8M50 18H70`, c: 0, w: 2.6 },
      { d: `M61.5 10H90L83 18L90 26H61.5Z`, c: 3 },
      { d: `M61.5 10H90L83 18L90 26H61.5Z`, c: 1, w: 1 },
      { d: cross(72, 18, 12), c: 1 },
      { d: dot(28, 40, 15), c: 0, w: 2.4 },
      { d: [[40, 52, 11], [52, 50, 12], [65, 52, 12], [74, 60, 11], [68, 68, 12], [54, 68, 13], [42, 66, 12]].map(([x, y, r]) => dot(x, y, r)).join(""), c: 3 },
      { d: `M18 42C18 33 26 29 33 32C40 35 41 46 36 51C30 54 22 51 18 42Z`, c: 3 },
      { d: `M33 32C39 28 44 31 44 36C40 38 36 37 33 32Z`, c: 2 },
      { d: dot(26, 40, 1.5), c: 2 },
      { d: `M44 76V92M53 78V92M66 78V92M74 74V92`, c: 3, w: 5 },
      { d: `M44 88V92M53 88V92M66 88V92M74 88V92`, c: 2, w: 5 },
    ],
  },
  // ---- Nativity ----
  star: {
    group: "nativity",
    colours: [GOLD, "#f0cf7a", BLUE, IVORY],
    shapes: [
      { d: star(50, 36, 34, 7, 8), c: 0 },
      { d: star(50, 36, 20, 6, 8, Math.PI / 8), c: 1 },
      { d: dot(50, 36, 5), c: 3 },
      { d: `M47 66L50 98L53 66Z`, c: 0 },
      { d: [[14, 14], [86, 20], [20, 72], [82, 70]].map(([x, y]) => star(x, y, 5, 1.6, 4)).join(""), c: 1 },
    ],
  },
  manger: {
    group: "nativity",
    colours: [GOLD, "#7a4a1e", BLUE, IVORY],
    shapes: [
      { d: star(50, 15, 13, 3.4, 8), c: 0 },
      { d: `M48.6 28L50 46L51.4 28Z`, c: 0 },
      { d: `M8 50C14 20 86 20 92 50`, c: 1, w: 3.4 },
      { d: dot(36, 55, 9), c: 0 },
      { d: dot(37, 56, 5.4), c: 3 },
      { d: `M42 52C54 48 70 54 74 62C64 68 48 67 40 62Z`, c: 3 },
      { d: `M48 52L44 64M56 53L53 66M65 56L62 66`, c: 2, w: 1.4 },
      { d: [22, 28, 34, 40, 46, 52, 58, 64, 70, 76].map((x, i) => line(x, 68, x + (i % 2 ? 5 : -5), 59)).join(""), c: 0, w: 1.8 },
      { d: `M14 66H86L78 78H22Z`, c: 1 },
      { d: `M26 76L66 96M74 76L34 96`, c: 1, w: 5 },
    ],
  },
  angels: {
    group: "nativity",
    colours: [GOLD, "#e7c77b", BLUE, IVORY],
    shapes: [
      { d: star(50, 14, 11, 3, 8), c: 0 },
      ...([-1, 1] as const).flatMap((s): Shape[] => {
        const x = 50 + s * 24;
        return [
          { d: wing(x + s * 2, 56, s, 24), c: 1 },
          { d: dot(x, 38, 8.5), c: 0, w: 2 },
          { d: `M${at(x - 4, 46)}C${at(x - 12, 52)} ${at(x - 10 + s * 8, 78)} ${at(x - 12 + s * 10, 96)}H${n(x + 12 + s * 10)}C${at(x + 10 + s * 8, 78)} ${at(x + 12, 52)} ${at(x + 4, 46)}Z`, c: 2 },
          { d: dot(x, 38, 5.6, 6.6), c: 3 },
          { d: line(x - s * 4, 56, x - s * 15, 46), c: 3, w: 3.4 },
        ];
      }),
    ],
  },
  // ---- The Virgin Mary ----
  virgin: {
    group: "mary",
    colours: [GOLD, WINE, BLUE, IVORY],
    shapes: [
      { d: rays(50, 34, 27, 33, 32), c: 0 },
      { d: dot(50, 34, 26), c: 0 },
      { d: `M50 12C33 13 33 34 30 50C24 62 20 80 20 98H80C80 80 76 62 70 50C67 34 67 13 50 12Z`, c: 2 },
      { d: dot(50, 34, 9, 11.4), c: 3 },
      { d: `M37 98C37 74 42 58 50 51C58 58 63 74 63 98Z`, c: 1 },
      { d: crown(50, 20, 22, 9), c: 0 },
      { d: star(50, 15.4, 2.6, 1, 4) + star(33, 62, 3.4, 1.2, 4) + star(67, 62, 3.4, 1.2, 4), c: 3 },
      { d: leaf(45, 82, 49.4, 63, 2.6) + leaf(55, 82, 50.6, 63, 2.6), c: 3 },
    ],
  },
  dove: {
    group: "mary",
    colours: [GOLD, "#f0cf7a", BLUE, "#fffaf0"],
    shapes: [
      { d: rays(50, 50, 18, 48, 20, 0, 0.5), c: 1 },
      { d: dot(50, 50, 30), c: 0, w: 1.6 },
      { d: dove(50, 48, 1.15), c: 3 },
      { d: dove(50, 48, 1.15), c: 2, w: 0.9 },
    ],
  },
  lily: {
    group: "mary",
    colours: [GOLD, LEAF, "#b9a77f", "#fffaf0"],
    shapes: [
      { d: `M50 98C50 78 49 62 50 48`, c: 1, w: 3 },
      { d: leaf(50, 92, 22, 62, 9) + leaf(50, 84, 79, 56, 9), c: 1 },
      { d: leaf(50, 52, 18, 26, 12) + leaf(50, 52, 82, 26, 12), c: 3 },
      { d: leaf(50, 54, 34, 10, 12) + leaf(50, 54, 66, 10, 12), c: 3 },
      { d: leaf(50, 54, 34, 10, 12) + leaf(50, 54, 66, 10, 12) + leaf(50, 52, 18, 26, 12) + leaf(50, 52, 82, 26, 12), c: 2, w: 1 },
      { d: leaf(50, 56, 50, 6, 13), c: 3 },
      { d: leaf(50, 56, 50, 6, 13), c: 2, w: 1 },
      { d: `M50 50L44 30M50 50L50 26M50 50L56 30`, c: 0, w: 1.3 },
      { d: dot(44, 29, 2) + dot(50, 25, 2) + dot(56, 29, 2), c: 0 },
    ],
  },
  bush: {
    group: "mary",
    colours: [GOLD, LEAF, "#c4472b", "#ffe08a"],
    shapes: [
      { d: flame(50, 76, 70) + flame(28, 74, 46) + flame(72, 74, 46), c: 2 },
      { d: flame(50, 76, 48) + flame(30, 74, 30) + flame(70, 74, 30), c: 3 },
      { d: `M50 96V58M50 86C40 80 32 72 28 60M50 82C60 76 68 68 72 58M50 72C44 66 40 56 40 46M50 70C56 62 60 54 60 44`, c: 1, w: 3 },
      { d: [[28, 58, 20, 50], [28, 60, 34, 50], [72, 56, 80, 48], [72, 58, 66, 48], [40, 46, 34, 36], [40, 46, 46, 37], [60, 44, 66, 35], [60, 44, 54, 34], [50, 58, 50, 44], [36, 74, 26, 72], [64, 72, 74, 70], [44, 64, 36, 62], [56, 62, 64, 60]].map(([a, b, c, d]) => leaf(a, b, c, d, 4.6)).join(""), c: 1 },
      { d: `M24 96H76`, c: 0, w: 3.4 },
    ],
  },
  // ---- Resurrection and the feasts ----
  tomb: {
    group: "feasts",
    colours: [GOLD, WINE, "#6d6250", IVORY],
    shapes: [
      { d: rays(50, 62, 24, 52, 22, 0, 0.45), c: 0 },
      { d: `M6 96C8 62 24 40 50 40C76 40 92 62 94 96Z`, c: 2 },
      { d: `M33 96V72C33 52 67 52 67 72V96Z`, c: 3 },
      { d: dot(80, 82, 14), c: 2 },
      { d: dot(80, 82, 14), c: 3, w: 1.6 },
      { d: dot(80, 82, 8), c: 3, w: 1.2 },
      { d: `M50 90V8M40 18H60`, c: 0, w: 2.8 },
      { d: `M51.5 12C62 8 70 18 84 12V32C70 38 62 28 51.5 32Z`, c: 3 },
      { d: `M51.5 12C62 8 70 18 84 12V32C70 38 62 28 51.5 32Z`, c: 1, w: 1.2 },
      { d: cross(67, 22.5, 14), c: 1 },
    ],
  },
  palm: {
    group: "feasts",
    colours: [LEAF, GOLD, "#3f5a22", "#e6efcf"],
    shapes: [
      { d: bigPalm.leaves, c: 0 },
      { d: bigPalm.stem, c: 2, w: 2.6 },
      { d: cross(26, 76, 24), c: 1 },
    ],
  },
  golgotha: {
    group: "feasts",
    colours: ["#6b3d1b", GOLD, "#4b4033", IVORY],
    shapes: [
      { d: dot(50, 36, 30), c: 1, w: 1.4 },
      { d: rays(50, 34, 14, 32, 16, Math.PI / 16, 0.36), c: 1 },
      { d: beams(50, 6, 84, 26, 6, 20), c: 0 },
      { d: beams(20, 34, 86, 46, 4.4, 12) + beams(80, 34, 86, 46, 4.4, 12), c: 0 },
      { d: `M4 96C18 80 34 76 50 76C66 76 82 80 96 96Z`, c: 2 },
      { d: `M42 11H58V16H42Z`, c: 3 },
    ],
  },
  pentecost: {
    group: "feasts",
    colours: [GOLD, "#f0cf7a", "#c4472b", "#fffaf0"],
    shapes: [
      { d: rays(50, 30, 14, 46, 14, Math.PI / 14, 0.5), c: 1 },
      { d: dove(50, 28, 0.92), c: 3 },
      { d: dove(50, 28, 0.92), c: 0, w: 0.9 },
      { d: [10, 23, 36.5, 50, 63.5, 77, 90].map((x, i) => flame(x, 92 - Math.abs(3 - i) * 3, 20)).join(""), c: 2 },
      { d: [10, 23, 36.5, 50, 63.5, 77, 90].map((x, i) => flame(x, 91.6 - Math.abs(3 - i) * 3, 11)).join(""), c: 1 },
    ],
  },
  epiphany: {
    group: "feasts",
    colours: [GOLD, "#8fc1e6", BLUE, "#fffaf0"],
    shapes: [
      { d: `M50 2L40 54H60Z`, c: 1 },
      { d: dove(50, 20, 0.66), c: 3 },
      { d: dove(50, 20, 0.66), c: 2, w: 0.8 },
      { d: cross(50, 58, 34), c: 0 },
      { d: `M4 78Q13 70 22 78T40 78T58 78T76 78T96 78V98H4Z`, c: 2 },
      { d: `M8 86Q16 81 24 86T40 86T56 86T72 86T90 86M14 93Q22 88 30 93T46 93T62 93T78 93`, c: 1, w: 2 },
    ],
  },
  transfiguration: {
    group: "feasts",
    colours: [GOLD, "#f0cf7a", "#5a6b7d", "#fffaf0"],
    shapes: [
      { d: rays(50, 38, 16, 46, 16, 0, 0.5), c: 1 },
      { d: dot(50, 38, 23, 30), c: 0, w: 1.8 },
      { d: dot(50, 22, 8.6), c: 0 },
      { d: `M46 30C38 34 38 52 38 66H62C62 52 62 34 54 30Z`, c: 3 },
      { d: dot(50, 22, 5, 6.2), c: 3 },
      { d: `M39 44L30 34M61 44L70 34`, c: 3, w: 4 },
      { d: `M2 98L24 70L36 82L50 62L66 82L78 70L98 98Z`, c: 2 },
      { d: `M50 62L44 71L49 69L53 73L57 71Z`, c: 3 },
    ],
  },
  nayrouz: {
    group: "feasts",
    colours: ["#b3262e", LEAF, GOLD, "#f6d9a0"],
    shapes: [
      // the red dates of the martyrs' feast
      { d: `M50 4C48 24 40 34 30 46M50 4C51 26 51 36 50 50M50 4C54 24 60 34 72 44M50 4C46 18 30 24 18 30M50 4C56 18 70 22 84 28`, c: 2, w: 2 },
      { d: [[28, 54], [18, 38], [50, 60], [72, 53], [84, 36], [38, 40], [62, 39]].map(([x, y]) => dot(x, y, 6.6, 9.4)).join(""), c: 0 },
      { d: [[26, 51], [16, 35], [48, 57], [70, 50], [82, 33], [36, 37], [60, 36]].map(([x, y]) => dot(x, y, 1.4, 3.2)).join(""), c: 3 },
      { d: leaf(50, 6, 14, 6, 6) + leaf(50, 6, 86, 6, 6), c: 1 },
      { d: cross(50, 84, 26), c: 2 },
    ],
  },
  // ---- Saints and martyrs ----
  crownpalm: {
    group: "saints",
    colours: [GOLD, LEAF, WINE, IVORY],
    shapes: [
      { d: leftPalm.leaves + rightPalm.leaves, c: 1 },
      { d: leftPalm.stem, c: 1, w: 2.2 },
      { d: rightPalm.stem, c: 1, w: 2.2 },
      { d: crown(50, 58, 38, 24), c: 0 },
      { d: `M31 60H69V68H31Z`, c: 0 },
      { d: dot(38, 64, 2) + dot(50, 64, 2.4) + dot(62, 64, 2), c: 2 },
      { d: cross(50, 20, 14), c: 0 },
    ],
  },
  monastic: {
    group: "saints",
    colours: [GOLD, "#6b3d1b", INK, IVORY],
    shapes: [
      // the leather cross of the monks: plaited arms, twelve points
      { d: cross(50, 50, 92), c: 2 },
      { d: `M50 12V88M12 50H88`, c: 0, w: 3.6 },
      { d: [20, 28, 36, 64, 72, 80].flatMap((p) => [line(46, p - 3, 54, p + 3), line(54, p - 3, 46, p + 3), line(p - 3, 46, p + 3, 54), line(p - 3, 54, p + 3, 46)]).join(""), c: 1, w: 1.5 },
      { d: star(50, 50, 13, 6, 8), c: 0 },
      { d: dot(50, 50, 4), c: 2 },
    ],
  },
  george: {
    group: "saints",
    colours: [GOLD, "#f4efe6", WINE, "#35513b"],
    shapes: [
      // the shield and the lance over the dragon
      { d: `M50 6C62 12 74 13 84 12C86 44 76 66 50 80C24 66 14 44 16 12C26 13 38 12 50 6Z`, c: 1 },
      { d: `M50 6C62 12 74 13 84 12C86 44 76 66 50 80C24 66 14 44 16 12C26 13 38 12 50 6Z`, c: 0, w: 3 },
      { d: cross(50, 40, 54), c: 2 },
      { d: `M86 4L24 88`, c: 0, w: 2.6 },
      { d: `M92 0L80 6L88 13Z`, c: 0 },
      { d: `M6 90C16 80 22 92 32 88C42 84 44 94 56 90C68 86 74 96 92 86C84 98 70 98 58 97C40 100 14 100 6 90Z`, c: 3 },
      { d: `M6 90L2 84L12 84Z`, c: 3 },
    ],
  },
  mina: {
    group: "saints",
    colours: [GOLD, "#8a5a2b", WINE, IVORY],
    shapes: [
      // the saint praying between the two camels, as on the flasks of Abu Mena
      { d: dot(50, 50, 46), c: 0, w: 3 },
      { d: [...Array(28)].map((_, i) => dot(50 + 40.5 * Math.cos((i * Math.PI) / 14), 50 + 40.5 * Math.sin((i * Math.PI) / 14), 1.1)).join(""), c: 0 },
      { d: dot(50, 29, 10), c: 0 },
      { d: `M45 38C38 42 39 64 38 80H62C61 64 62 42 55 38Z`, c: 2 },
      { d: dot(50, 29, 5.8, 7), c: 3 },
      { d: `M42 46L30 38V28M58 46L70 38V28`, c: 2, w: 4.2 },
      { d: dot(30, 27, 2.4) + dot(70, 27, 2.4), c: 3 },
      ...([-1, 1] as const).map((s): Shape => {
        const m = (x: number) => n(50 + s * x);
        return { d: `M${m(13)} 78L${m(15)} 62C${m(16)} 54 ${m(20)} 62 ${m(23)} 55C${m(26)} 50 ${m(29)} 62 ${m(31)} 64L${m(33)} 78H${m(30)}L${m(28)} 69H${m(20)}L${m(17)} 78ZM${m(15)} 64C${m(11)} 66 ${m(10)} 60 ${m(13)} 56L${m(16)} 58Z`, c: 1 };
      }),
      { d: cross(50, 14.6, 8), c: 0 },
    ],
  },
  anthony: {
    group: "saints",
    colours: [GOLD, "#d9d2c3", "#4a3423", IVORY],
    shapes: figure(2, [beard(18), { d: `M44 56L50 96L56 56Z`, c: 0 }, { d: cross(50, 74, 9), c: 2 }, { d: `M78 98V24M68 24H88`, c: 0, w: 3.6 }]),
  },
  kyrillos: {
    group: "saints",
    colours: [GOLD, "#8d8577", "#1d1b1e", IVORY],
    shapes: figure(2, [
      beard(13),
      { d: `M37.5 18C40 8 60 8 62.5 18C56 15 44 15 37.5 18Z`, c: 2 },
      { d: [40.5, 45, 50, 55, 59.5].map((x, i) => cross(x, 14.4 - Math.abs(2 - i) * -0.9, 3.6)).join(""), c: 0 },
      { d: `M50 62V92M42 71H58`, c: 0, w: 3.6 },
      { d: `M80 98V30`, c: 0, w: 3.2 },
      { d: `M80 30C72 30 70 18 78 17C79 22 81 22 82 17C90 18 88 30 80 30Z`, c: 0 },
    ]),
  },
  faltaous: {
    group: "saints",
    colours: [GOLD, "#efe9dc", "#1d1b1e", IVORY],
    shapes: figure(2, [
      beard(20),
      { d: [41, 46, 54, 59].map((x, i) => cross(x, i % 3 ? 13.8 : 17, 3.6)).join(""), c: 0 },
      // the prayer rope and a small cross in the hand
      { d: [...Array(15)].map((_, i) => dot(30 + 7 * Math.cos((i * 2 * Math.PI) / 15), 78 + 9 * Math.sin((i * 2 * Math.PI) / 15), 1.5)).join(""), c: 0 },
      { d: cross(30, 92, 8), c: 0 },
      { d: `M68 92V68M61 75H75`, c: 0, w: 3 },
    ]),
  },
  archangel: {
    group: "saints",
    colours: ["#a8761c", "#e9c56b", WINE, IVORY],
    shapes: [
      { d: wing(44, 52, -1, 42) + wing(56, 52, 1, 42), c: 1 },
      { d: wing(44, 52, -1, 42) + wing(56, 52, 1, 42), c: 0, w: 0.9 },
      ...halo(50, 26, 14),
      { d: robe(50, 38, 97, 17), c: 2 },
      { d: `M41.6 24C41 14 59 14 58.4 24Z`, c: 2 },
      { d: dot(50, 27, 6.6, 8), c: 3 },
      { d: `M45 40L50 97L55 40Z`, c: 0 },
      { d: `M78 97V20`, c: 0, w: 2.6 },
      { d: cross(78, 15, 14), c: 0 },
    ],
  },
  trumpet: {
    group: "saints",
    colours: [GOLD, "#ecd28c", WINE, IVORY],
    shapes: [
      { d: wing(38, 66, -1, 38), c: 1 },
      { d: wing(38, 66, -1, 38), c: 0, w: 0.9 },
      { d: `M14 84L70 36C78 30 82 20 84 8C90 20 96 34 94 48C84 44 78 44 72 42L18 88Z`, c: 0 },
      { d: `M40 62L48 70V92L42 86L34 92L36 66Z`, c: 2 },
      { d: cross(42, 78, 8), c: 3 },
      { d: `M90 56Q96 58 98 64M84 58Q88 64 88 72`, c: 0, w: 1.8 },
    ],
  },
  censer: {
    group: "saints",
    colours: [GOLD, "#b9ad9a", WINE, "#f3e3b8"],
    shapes: [
      { d: `M50 4L30 52M50 4L70 52M50 4V34`, c: 0, w: 1.6 },
      { d: dot(50, 5, 3.4), c: 0 },
      { d: `M30 54C30 38 70 38 70 54Z`, c: 0 },
      { d: cross(50, 32, 10), c: 0 },
      { d: `M27 54H73V59H27Z`, c: 2 },
      { d: `M30 60H70C70 78 60 82 56 84H44C40 82 30 78 30 60Z`, c: 0 },
      { d: `M42 85H58L62 92H38Z`, c: 0 },
      { d: cross(50, 70, 14), c: 2 },
      { d: `M80 48C88 42 74 34 84 26C92 20 80 12 88 4M20 50C12 42 26 36 16 28C10 22 20 14 14 6`, c: 1, w: 2.2 },
    ],
  },
  chalice: {
    group: "saints",
    colours: [GOLD, WINE, INK, "#fffaf0"],
    shapes: [
      { d: rays(50, 24, 17, 26, 20), c: 0 },
      { d: dot(50, 24, 15), c: 3 },
      { d: dot(50, 24, 15), c: 0, w: 1.8 },
      { d: cross(50, 24, 17), c: 1 },
      { d: `M28 44H72C72 62 62 70 54 71V80C62 81 68 84 69 88H31C32 84 38 81 46 80V71C38 70 28 62 28 44Z`, c: 0 },
      { d: `M31 48H69C68 52 67 54 66 56H34C33 54 32 52 31 48Z`, c: 1 },
      { d: dot(50, 75, 4.4), c: 1 },
      { d: `M8 92H92C88 98 80 99 50 99C20 99 12 98 8 92Z`, c: 0 },
    ],
  },
} as const satisfies Record<string, Art>;

export type ArtName = keyof typeof ART;
export const ART_NAMES = Object.keys(ART) as ArtName[];
export const artOf = (name: ArtName): Art => ART[name];

export const ART_COLOURS = ["original", "gold", "ivory", "mono"] as const;
export type ArtColour = (typeof ART_COLOURS)[number];

const TONES: Record<Exclude<ArtColour, "original" | "mono">, readonly [string, string, string, string]> = {
  gold: ["#c9962e", "#e3bd63", "#8f6416", "#f8e7b4"],
  ivory: ["#f3e6c8", "#fbf4e2", "#cdb98d", "#ffffff"],
};
/** One colour in four strengths, so that the parts of the drawing stay apart. */
function shades(hex: string): readonly [string, string, string, string] {
  const rgb = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
  const mix = (to: number, k: number) => `#${rgb.map((v) => Math.round(v + (to - v) * k).toString(16).padStart(2, "0")).join("")}`;
  return [hex, mix(255, 0.34), mix(0, 0.34), mix(255, 0.78)];
}
export const artColours = (name: ArtName, colour: ArtColour, ink: string) => (colour === "original" ? artOf(name).colours : colour === "mono" ? shades(ink) : TONES[colour]);
