// lib/preferences.ts — reading and accessibility preferences that shape the whole document (pure, no
// React). They live in localStorage and are put on <html> twice: by a small inline script before the
// first paint (no jump in size) and by <PreferencesEffect> whenever one changes.
import { scriptJson } from "./inline-script";
import { clampScaleIndex, FONT_SCALES, safeLeading } from "./reading-comfort";

export const PREF_KEYS = {
  scale: "reading_font_scale",
  leading: "reading_line_height",
  keepAwake: "reading_keep_awake",
  motion: "pref_reduced_motion",
  contrast: "pref_high_contrast",
  readingMode: "pref_reading_mode",
  copticScale: "pref_coptic_scale",
  autoNext: "pref_tts_auto_next",
  font: "pref_font",
  density: "pref_density",
  icons: "pref_icons",
  iconSize: "pref_icon_size",
} as const;

export const COPTIC_SCALES = [1, 1.15, 1.3, 1.5] as const;

export interface DocumentPreferences {
  scale: number;
  leading: unknown;
  /** true: no motion; "calm": short fades only. */
  motion: unknown;
  contrast: boolean;
  readingMode: boolean;
  copticScale: number;
  font: unknown;
  density: unknown;
  icons: unknown;
  iconSize: unknown;
}

type Root = Pick<HTMLElement, "style" | "setAttribute" | "removeAttribute">;

/** Attributes on <html> and the values that leave one; anything else is the default and leaves none. */
const ATTRIBUTES = {
  font: ["data-font", ["amiri", "cairo", "tajawal", "naskh"]],
  density: ["data-density", ["compact", "relaxed"]],
  icons: ["data-icons", ["filled", "badge"]],
  iconSize: ["data-icon-size", ["small", "large"]],
} as const;

/** The preferences as attributes / variables on the root element. A default leaves no trace. */
export function applyPreferences(root: Root, p: DocumentPreferences): void {
  const scale = FONT_SCALES[clampScaleIndex(p.scale)];
  root.style.fontSize = scale === 1 ? "" : `${Math.round(scale * 100)}%`;
  const set = (name: string, value: string | null) => (value === null ? root.removeAttribute(name) : root.setAttribute(name, value));
  const leading = safeLeading(p.leading);
  set("data-reading-leading", leading === "normal" ? null : leading);
  set("data-motion", p.motion === true ? "reduced" : p.motion === "calm" ? "calm" : null);
  set("data-contrast", p.contrast ? "high" : null);
  set("data-reading-mode", p.readingMode ? "on" : null);
  for (const [key, [name, values]] of Object.entries(ATTRIBUTES)) {
    const value = p[key as keyof typeof ATTRIBUTES];
    set(name, (values as readonly unknown[]).includes(value) ? String(value) : null);
  }
  const coptic = (COPTIC_SCALES as readonly number[]).includes(p.copticScale) ? p.copticScale : 1;
  if (coptic === 1) root.style.removeProperty("--coptic-scale");
  else root.style.setProperty("--coptic-scale", String(coptic));
}

/** Inline, dependency-free, wrapped in try/catch: a storage error must never break the page. */
export function preferencesBootScript(): string {
  const k = scriptJson(PREF_KEYS);
  return `(function(){try{var d=document.documentElement,s=window.localStorage,K=${k},F=${scriptJson(FONT_SCALES)},g=function(n){try{return JSON.parse(s.getItem(K[n]))}catch(e){return null}};var i=g("scale");if(typeof i==="number"&&F[i]&&F[i]!==1)d.style.fontSize=Math.round(F[i]*100)+"%";var l=g("leading");if(l==="relaxed"||l==="loose")d.setAttribute("data-reading-leading",l);var m=g("motion");if(m===true||m==="calm")d.setAttribute("data-motion",m===true?"reduced":"calm");var A=${scriptJson(ATTRIBUTES)};for(var n in A){var v=g(n);if(A[n][1].indexOf(v)>-1)d.setAttribute(A[n][0],v)}if(g("contrast")===true)d.setAttribute("data-contrast","high");if(g("readingMode")===true)d.setAttribute("data-reading-mode","on");var c=g("copticScale");if(${scriptJson(
    COPTIC_SCALES.filter((c) => c !== 1),
  )}.indexOf(c)>-1)d.style.setProperty("--coptic-scale",c)}catch(e){}})();`;
}
