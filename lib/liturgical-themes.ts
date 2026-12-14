// lib/liturgical-themes.ts — the Coptic liturgical theme engine (single source of truth).
//
// Every occasion of the Coptic year gets its own palette (light + dark), header identity and tune
// label. Designers give a few *seed* colours per theme; `buildPalette` derives every shadcn token
// from them and ENFORCES WCAG AA (4.5:1 for text, 3:1 for focus rings) by nudging lightness, so no
// theme can ship unreadable text whatever the seed. `scripts/gen-liturgical-css.mts` turns this
// file into `app/liturgical-themes.css`; a unit test fails if the two drift apart.
//
// Pure module: no runtime imports (Node runs it directly with type stripping for the generator).
import type { LiturgicalDay } from "./coptic-liturgical-engine";

export const LITURGICAL_THEME_KEYS = [
  "nayrouz",
  "cross",
  "annual",
  "advent",
  "kiahk",
  "nativity",
  "theophany",
  "jonah",
  "great_lent",
  "palm_sunday",
  "holy_monday",
  "holy_tuesday",
  "holy_wednesday",
  "covenant_thursday",
  "good_friday",
  "bright_saturday",
  "resurrection",
  "pentecost",
  "ascension",
  "apostles",
  "st_mary",
] as const;

export type LiturgicalThemeKey = (typeof LITURGICAL_THEME_KEYS)[number];

/** Designer input: the few colours that define a theme in one mode. */
interface Seed {
  bg: string;
  card: string;
  text: string;
  primary: string;
  accent: string;
}

export interface LiturgicalThemeMeta {
  key: LiturgicalThemeKey;
  nameAr: string;
  nameEn: string;
  /** Tune / rite label shown in the header badge. */
  tuneAr: string;
  /** One-line identity of the occasion (Holy Week days get their own Gospel theme). */
  motifAr: string;
  group: "feasts" | "fasts" | "pascha" | "joyful" | "annual";
  /** Classical Naskh headings for solemn days, modern Vazirmatn for festive ones. */
  headingFont: "naskh" | "vazirmatn";
  light: Seed;
  dark: Seed;
}

const T = (m: LiturgicalThemeMeta) => m;

export const LITURGICAL_THEMES: Record<LiturgicalThemeKey, LiturgicalThemeMeta> = {
  nayrouz: T({
    key: "nayrouz", nameAr: "عيد النيروز", nameEn: "El-Nayrouz", tuneAr: "اللحن الفرايحي", motifAr: "رأس السنة القبطية وتذكار الشهداء",
    group: "feasts", headingFont: "vazirmatn",
    light: { bg: "#F7EFE3", card: "#FFFBF5", text: "#2A1414", primary: "#8E1B22", accent: "#C9962B" },
    dark: { bg: "#1A0D0E", card: "#27141A", text: "#F8EDE3", primary: "#E0B54A", accent: "#C2363F" },
  }),
  cross: T({
    key: "cross", nameAr: "عيد الصليب", nameEn: "Feast of the Cross", tuneAr: "اللحن الشعانيني", motifAr: "«أما من جهتي فحاشا لي أن أفتخر إلا بصليب ربنا»",
    group: "feasts", headingFont: "vazirmatn",
    light: { bg: "#F8F0DD", card: "#FFFAEE", text: "#2B1610", primary: "#9B1C31", accent: "#B98A2E" },
    dark: { bg: "#1B0F10", card: "#2A1719", text: "#F6EBDD", primary: "#D9A441", accent: "#B8323F" },
  }),
  annual: T({
    key: "annual", nameAr: "الطقس السنوي", nameEn: "Annual Rite", tuneAr: "اللحن السنوي", motifAr: "أيام السنة التوتية",
    group: "annual", headingFont: "vazirmatn",
    light: { bg: "#F3E6CC", card: "#FFFBF2", text: "#1F2533", primary: "#1E3A6E", accent: "#B07D1A" },
    dark: { bg: "#0F1726", card: "#18233A", text: "#F1E9D8", primary: "#D6A73E", accent: "#4F7BC4" },
  }),
  advent: T({
    key: "advent", nameAr: "صوم الميلاد", nameEn: "Nativity Fast", tuneAr: "اللحن السنوي", motifAr: "انتظار مجيء الكلمة المتجسد",
    group: "fasts", headingFont: "naskh",
    light: { bg: "#EEEAF3", card: "#FBFAFD", text: "#1E1A33", primary: "#4B2C7F", accent: "#A08F5E" },
    dark: { bg: "#12122A", card: "#1C1B3A", text: "#ECE8F5", primary: "#C9B37A", accent: "#8C6CC9" },
  }),
  kiahk: T({
    key: "kiahk", nameAr: "شهر كيهك", nameEn: "Holy Month of Kiahk", tuneAr: "اللحن الكيهكي", motifAr: "تسابيح العذراء والدة الإله — سهرات كيهك",
    group: "fasts", headingFont: "naskh",
    light: { bg: "#E9ECF7", card: "#FAFBFF", text: "#141A3A", primary: "#23307A", accent: "#C29A3F" },
    dark: { bg: "#0B1030", card: "#141A45", text: "#EEF0FA", primary: "#E3C063", accent: "#4F63C9" },
  }),
  nativity: T({
    key: "nativity", nameAr: "عيد الميلاد المجيد", nameEn: "Feast of the Nativity", tuneAr: "اللحن الفرايحي", motifAr: "«المجد لله في الأعالي وعلى الأرض السلام»",
    group: "feasts", headingFont: "vazirmatn",
    light: { bg: "#FBF8F1", card: "#FFFFFF", text: "#2A2216", primary: "#8A5A0B", accent: "#D4AE3A" },
    dark: { bg: "#17140E", card: "#221D14", text: "#FBF6EA", primary: "#E8C66A", accent: "#B98B2C" },
  }),
  theophany: T({
    key: "theophany", nameAr: "عيد الغطاس المجيد", nameEn: "Feast of the Theophany", tuneAr: "اللحن الفرايحي", motifAr: "معمودية الرب في نهر الأردن وظهور الثالوث",
    group: "feasts", headingFont: "vazirmatn",
    light: { bg: "#EAF5F4", card: "#FFFFFF", text: "#10302F", primary: "#0E6B6B", accent: "#C29C45" },
    dark: { bg: "#08201F", card: "#0F2E2D", text: "#E8F6F4", primary: "#5FD0C7", accent: "#D4AF5A" },
  }),
  jonah: T({
    key: "jonah", nameAr: "صوم يونان", nameEn: "Fast of Nineveh", tuneAr: "اللحن الصيامي", motifAr: "توبة أهل نينوى",
    group: "fasts", headingFont: "naskh",
    light: { bg: "#ECEAF0", card: "#FAF9FB", text: "#22202B", primary: "#4E4766", accent: "#9A7650" },
    dark: { bg: "#15141B", card: "#201E29", text: "#ECEAF1", primary: "#B9A9D9", accent: "#B08B5E" },
  }),
  great_lent: T({
    key: "great_lent", nameAr: "الصوم الكبير", nameEn: "Great Lent", tuneAr: "اللحن الصيامي", motifAr: "أربعون يوماً مع المسيح في البرية",
    group: "fasts", headingFont: "naskh",
    light: { bg: "#EEE7DC", card: "#FBF8F3", text: "#261C2E", primary: "#4A1D5E", accent: "#A5874A" },
    dark: { bg: "#160F1C", card: "#22182B", text: "#EFE8F2", primary: "#C9A6DE", accent: "#B8964F" },
  }),
  palm_sunday: T({
    key: "palm_sunday", nameAr: "أحد الشعانين", nameEn: "Palm Sunday", tuneAr: "اللحن الشعانيني", motifAr: "«أوصنا لابن داود، مبارك الآتي باسم الرب»",
    group: "pascha", headingFont: "vazirmatn",
    light: { bg: "#F2F5EA", card: "#FFFFFF", text: "#1D2612", primary: "#3F6212", accent: "#D1AA32" },
    dark: { bg: "#10170A", card: "#192312", text: "#F1F5E8", primary: "#A3D16A", accent: "#E0B94A" },
  }),
  holy_monday: T({
    key: "holy_monday", nameAr: "الإثنين من البصخة", nameEn: "Great Monday", tuneAr: "اللحن الحزايني", motifAr: "شجرة التين غير المثمرة وتطهير الهيكل",
    group: "pascha", headingFont: "naskh",
    light: { bg: "#E7E5E8", card: "#F7F6F8", text: "#18161A", primary: "#3B3347", accent: "#9A8556" },
    dark: { bg: "#0E0D10", card: "#19171C", text: "#E9E7EC", primary: "#B7A6CF", accent: "#B49A5E" },
  }),
  holy_tuesday: T({
    key: "holy_tuesday", nameAr: "الثلاثاء من البصخة", nameEn: "Great Tuesday", tuneAr: "اللحن الحزايني", motifAr: "أمثال السهر: العذارى الحكيمات والوزنات",
    group: "pascha", headingFont: "naskh",
    light: { bg: "#E8E4EC", card: "#F8F6FA", text: "#1A1520", primary: "#3A2453", accent: "#A0843E" },
    dark: { bg: "#0D0A12", card: "#18131F", text: "#ECE7F2", primary: "#C2A9E0", accent: "#C9A44E" },
  }),
  holy_wednesday: T({
    key: "holy_wednesday", nameAr: "الأربعاء من البصخة", nameEn: "Great Wednesday", tuneAr: "اللحن الحزايني", motifAr: "سكب الطيب ومشورة يهوذا",
    group: "pascha", headingFont: "naskh",
    light: { bg: "#ECE6E8", card: "#FAF7F8", text: "#24161B", primary: "#5E2236", accent: "#8E95A1" },
    dark: { bg: "#140C10", card: "#20141A", text: "#F0E8EB", primary: "#D9A3B4", accent: "#A7ADB8" },
  }),
  covenant_thursday: T({
    key: "covenant_thursday", nameAr: "خميس العهد", nameEn: "Covenant Thursday", tuneAr: "اللحن الحزايني والفرايحي", motifAr: "غسل الأرجل وتأسيس سر الإفخارستيا",
    group: "pascha", headingFont: "naskh",
    light: { bg: "#EFE6E2", card: "#FBF7F5", text: "#220E10", primary: "#7A0F1C", accent: "#B48A35" },
    dark: { bg: "#120607", card: "#1F0C0E", text: "#F5E9E6", primary: "#E3B656", accent: "#C0313F" },
  }),
  good_friday: T({
    key: "good_friday", nameAr: "الجمعة العظيمة", nameEn: "Good Friday", tuneAr: "اللحن الحزايني", motifAr: "«قد أُكمل» — صلب الرب ودفنه",
    group: "pascha", headingFont: "naskh",
    light: { bg: "#E9E7E6", card: "#F8F7F6", text: "#111010", primary: "#1C1A1A", accent: "#8B0A14" },
    dark: { bg: "#060505", card: "#121010", text: "#EFEBEA", primary: "#D94350", accent: "#8B0A14" },
  }),
  bright_saturday: T({
    key: "bright_saturday", nameAr: "سبت النور (أبو غلمسيس)", nameEn: "Bright Saturday", tuneAr: "اللحن الفرايحي", motifAr: "سهرة سفر الرؤيا وانتظار نور القيامة",
    group: "pascha", headingFont: "naskh",
    light: { bg: "#F3EFE4", card: "#FFFDF7", text: "#1A1C3A", primary: "#2A2F6B", accent: "#DDB044" },
    dark: { bg: "#0C0F2A", card: "#161A3D", text: "#F6F1E3", primary: "#F0C766", accent: "#5A63C2" },
  }),
  resurrection: T({
    key: "resurrection", nameAr: "عيد القيامة المجيد", nameEn: "Feast of the Resurrection", tuneAr: "اللحن الفرايحي", motifAr: "«خريستوس آنستي — بالحقيقة قام»",
    group: "joyful", headingFont: "vazirmatn",
    light: { bg: "#FFFDF7", card: "#FFFFFF", text: "#2A2010", primary: "#8A6206", accent: "#E3B835" },
    dark: { bg: "#161309", card: "#211C0E", text: "#FFF8E5", primary: "#F2CC5B", accent: "#C99A22" },
  }),
  pentecost: T({
    key: "pentecost", nameAr: "الخماسين المقدسة", nameEn: "Holy Fifty Days", tuneAr: "اللحن الفرايحي", motifAr: "خمسون يوماً من الفرح بالقيامة",
    group: "joyful", headingFont: "vazirmatn",
    light: { bg: "#F6F8FB", card: "#FFFFFF", text: "#1C2433", primary: "#1D5D9B", accent: "#D9AF44" },
    dark: { bg: "#0E1522", card: "#172133", text: "#F1F5FB", primary: "#8EC5F5", accent: "#E2B94E" },
  }),
  ascension: T({
    key: "ascension", nameAr: "عيد الصعود", nameEn: "Feast of the Ascension", tuneAr: "اللحن الفرايحي", motifAr: "«صعد إلى السموات وجلس عن يمين الآب»",
    group: "joyful", headingFont: "vazirmatn",
    light: { bg: "#EEF5FC", card: "#FFFFFF", text: "#142336", primary: "#1B5FA8", accent: "#D1AA32" },
    dark: { bg: "#0B1626", card: "#132238", text: "#EEF5FC", primary: "#7DB8EE", accent: "#E3BE52" },
  }),
  apostles: T({
    key: "apostles", nameAr: "صوم الرسل", nameEn: "Fast of the Apostles", tuneAr: "اللحن السنوي", motifAr: "كرازة الرسل بعد حلول الروح القدس",
    group: "fasts", headingFont: "naskh",
    light: { bg: "#F2EADB", card: "#FCF8EF", text: "#2A1520", primary: "#6B1F45", accent: "#9C8A34" },
    dark: { bg: "#170C12", card: "#24141D", text: "#F4EBDF", primary: "#D6A0BE", accent: "#BFAE4E" },
  }),
  st_mary: T({
    key: "st_mary", nameAr: "صوم السيدة العذراء", nameEn: "Fast of St. Mary", tuneAr: "اللحن السنوي", motifAr: "تمجيد والدة الإله القديسة مريم",
    group: "fasts", headingFont: "naskh",
    light: { bg: "#EEF3FB", card: "#FFFFFF", text: "#14213D", primary: "#1E40AF", accent: "#D1AA32" },
    dark: { bg: "#0C1530", card: "#142047", text: "#EEF3FB", primary: "#8FB3F5", accent: "#E0BE5A" },
  }),
};

// ── today's theme ─────────────────────────────────────────────────────────────────────────────

const HOLY_WEEK: Record<number, LiturgicalThemeKey> = {
  [-7]: "palm_sunday",
  [-6]: "holy_monday",
  [-5]: "holy_tuesday",
  [-4]: "holy_wednesday",
  [-3]: "covenant_thursday",
  [-2]: "good_friday",
  [-1]: "bright_saturday",
};

/** The theme for a resolved liturgical day (see getLiturgicalDay). */
export function themeKeyForDay(day: Pick<LiturgicalDay, "id" | "season" | "daysFromEaster">): LiturgicalThemeKey {
  const dE = day.daysFromEaster;
  if (dE >= -7 && dE <= -1) return HOLY_WEEK[dE];
  if (dE >= 0 && dE <= 6) return "resurrection";
  if (dE >= 39 && dE <= 48) return "ascension";
  if (dE >= 7 && dE <= 49) return "pentecost";
  switch (day.season) {
    case "nayrouz":
    case "cross":
    case "advent":
    case "kiahk":
    case "theophany":
    case "jonah":
    case "great_lent":
    case "apostles":
    case "st_mary":
    case "annual":
      return day.season;
    case "nativity":
      return day.id === "nativity_paramoun" ? "advent" : "nativity";
    case "resurrection":
      return "resurrection";
    case "pentecost":
      return "pentecost";
    case "pascha":
      return "great_lent";
    case "lord_feast":
      return "nativity";
    default:
      return "annual";
  }
}

// ── colour maths (WCAG 2.x) ───────────────────────────────────────────────────────────────────

type RGB = [number, number, number];

export function hexToRgb(hex: string): RGB {
  const h = hex.replace("#", "");
  const n = parseInt(h.length === 3 ? h.split("").map((c) => c + c).join("") : h, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function rgbToHex([r, g, b]: RGB): string {
  return "#" + [r, g, b].map((v) => Math.round(Math.min(255, Math.max(0, v))).toString(16).padStart(2, "0")).join("").toUpperCase();
}

export function luminance(hex: string): number {
  const [r, g, b] = hexToRgb(hex).map((v) => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export function contrast(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

function mix(a: string, b: string, t: number): string {
  const [ar, ag, ab] = hexToRgb(a);
  const [br, bg, bb] = hexToRgb(b);
  return rgbToHex([ar + (br - ar) * t, ag + (bg - ag) * t, ab + (bb - ab) * t]);
}

/** Moves `color` toward black or white (whichever helps) until it reaches `ratio` on every surface. */
export function ensureContrast(color: string, surfaces: string[], ratio: number): string {
  const ok = (c: string) => surfaces.every((s) => contrast(c, s) >= ratio);
  if (ok(color)) return color;
  const surfaceLum = surfaces.reduce((sum, s) => sum + luminance(s), 0) / surfaces.length;
  const target = surfaceLum > 0.4 ? "#000000" : "#FFFFFF";
  for (let t = 0.04; t <= 1.0001; t += 0.04) {
    const c = mix(color, target, t);
    if (ok(c)) return c;
  }
  return target;
}

/** Readable text colour on a filled surface (button, badge). */
function onColor(fill: string, light: string, dark: string): string {
  return contrast(light, fill) >= contrast(dark, fill) ? light : dark;
}

/** Makes `fill` dark/light enough that white-or-ink text on it passes AA. */
function fillWithReadableText(fill: string, ink: string): { fill: string; fg: string } {
  let f = fill;
  for (let i = 0; i < 30; i++) {
    const fg = onColor(f, "#FFFFFF", ink);
    if (contrast(fg, f) >= 4.5) return { fill: f, fg };
    f = mix(f, luminance(f) > 0.18 ? "#FFFFFF" : "#000000", 0.06);
  }
  return { fill: f, fg: onColor(f, "#FFFFFF", "#000000") };
}

export type ThemeTokens = Record<string, string>;

export function buildPalette(seed: Seed, mode: "light" | "dark"): ThemeTokens {
  const bg = seed.bg;
  const card = seed.card;
  const text = ensureContrast(seed.text, [bg, card], 7);
  const ink = mode === "light" ? text : seed.bg;
  const primaryBtn = fillWithReadableText(seed.primary, mode === "light" ? "#111111" : ink);
  // Primary is also used as text/link colour on the page surfaces.
  const primaryText = ensureContrast(seed.primary, [bg, card], 4.5);
  const accentBtn = fillWithReadableText(seed.accent, mode === "light" ? text : ink);
  const muted = mix(bg, seed.primary, mode === "light" ? 0.07 : 0.12);
  const secondary = mix(bg, seed.primary, mode === "light" ? 0.12 : 0.18);
  const mutedFg = ensureContrast(mix(text, bg, 0.35), [bg, card, muted], 4.5);
  const secondaryFg = ensureContrast(text, [secondary], 4.5);
  const ring = ensureContrast(seed.accent, [bg, card], 3);
  const [pr, pg, pb] = hexToRgb(mode === "light" ? seed.primary : seed.text);
  const border = `rgba(${pr}, ${pg}, ${pb}, ${mode === "light" ? 0.18 : 0.14})`;
  const input = `rgba(${pr}, ${pg}, ${pb}, ${mode === "light" ? 0.28 : 0.22})`;
  const destructive = fillWithReadableText(mode === "light" ? "#B91C1C" : "#EF4444", "#111111");

  return {
    "--background": bg,
    "--foreground": text,
    "--card": card,
    "--card-foreground": text,
    "--popover": card,
    "--popover-foreground": text,
    "--primary": primaryBtn.fill,
    "--primary-foreground": primaryBtn.fg,
    "--secondary": secondary,
    "--secondary-foreground": secondaryFg,
    "--muted": muted,
    "--muted-foreground": mutedFg,
    "--accent": accentBtn.fill,
    "--accent-foreground": accentBtn.fg,
    "--destructive": destructive.fill,
    "--destructive-foreground": destructive.fg,
    "--border": border,
    "--input": input,
    "--ring": ring,
    "--sidebar": card,
    "--sidebar-foreground": text,
    "--sidebar-primary": primaryBtn.fill,
    "--sidebar-primary-foreground": primaryBtn.fg,
    "--sidebar-accent": secondary,
    "--sidebar-accent-foreground": secondaryFg,
    "--sidebar-border": border,
    "--sidebar-ring": ring,
    "--liturgical-text-primary": primaryText,
    "--liturgical-gradient": `linear-gradient(90deg, ${seed.primary}, ${seed.accent}, ${seed.primary})`,
  };
}

/** The CSS for every theme. `html:not(.gold)` keeps the user's explicit gold theme untouched. */
export function liturgicalThemeCss(): string {
  const out: string[] = [
    "/* GENERATED by scripts/gen-liturgical-css.mts from lib/liturgical-themes.ts — do not edit. */",
  ];
  for (const key of LITURGICAL_THEME_KEYS) {
    const meta = LITURGICAL_THEMES[key];
    const font = meta.headingFont === "naskh" ? "var(--font-naskh), 'Noto Naskh Arabic', serif" : "var(--font-vazirmatn), 'Vazirmatn', sans-serif";
    for (const mode of ["light", "dark"] as const) {
      const sel = mode === "light" ? `html:not(.gold):not(.dark)[data-liturgical="${key}"]` : `html.dark[data-liturgical="${key}"]`;
      const tokens = buildPalette(meta[mode], mode);
      out.push(`${sel} {`);
      for (const [k, v] of Object.entries(tokens)) out.push(`  ${k}: ${v};`);
      out.push(`  --liturgical-heading-font: ${font};`);
      out.push("}");
    }
  }
  return out.join("\n") + "\n";
}
