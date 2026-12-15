/** Reading-comfort settings shared by the toolbar and its tests (pure, no React). */
export const FONT_SCALES = [0.9, 1, 1.1, 1.25, 1.4, 1.6] as const;
export const LEADINGS = ["normal", "relaxed", "loose"] as const;
export type Leading = (typeof LEADINGS)[number];

/** A stored index may be corrupt, out of range or fractional: always return a valid one. */
export function clampScaleIndex(i: number): number {
  if (!Number.isFinite(i)) return 1;
  return Math.min(FONT_SCALES.length - 1, Math.max(0, Math.round(i)));
}

export function safeLeading(v: unknown): Leading {
  return (LEADINGS as readonly unknown[]).includes(v) ? (v as Leading) : "normal";
}
