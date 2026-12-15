"use client";

/** Where the visitor was last reading, for "Continue reading" on the home page. */
export interface LastReading {
  href: string;
  /** Title in its own language (book names and prayer titles come from Arabic data). */
  title: string;
  detail?: string;
}

export const LAST_READING_KEY = "last_reading";

export function saveLastReading(entry: LastReading): void {
  try {
    localStorage.setItem(LAST_READING_KEY, JSON.stringify(entry));
  } catch {
    // storage full or blocked: the link is a convenience
  }
}

/** Only same-site paths are ever turned into a link. */
export function parseLastReading(raw: string): LastReading | null {
  const v = JSON.parse(raw) as Partial<LastReading> | null;
  if (!v || typeof v.href !== "string" || typeof v.title !== "string" || !/^\/(?!\/)/.test(v.href)) return null;
  return { href: v.href, title: v.title, detail: typeof v.detail === "string" ? v.detail : undefined };
}
