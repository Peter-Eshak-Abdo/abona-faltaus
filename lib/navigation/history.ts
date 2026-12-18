// lib/navigation/history.ts — where "Back" goes. Pure: the entries come from the Navigation API when the browser has it.

const pathOf = (url: string) => {
  const path = new URL(url, "https://x").pathname.replace(/^\/(?:ar|en|cop)(?=\/|$)/, "").replace(/(.)\/$/, "$1");
  return path || "/";
};
/** Pages that are only passed through: coming back to them would ask the visitor to sign in again. */
const PASSED_THROUGH = /^\/auth(?:\/|$)/;

/**
 * How many entries to go back; 0 = nothing suitable in the history: the caller REPLACES this page with its parent, so
 * that the phone's own Back does not return here afterwards.
 * `parent`: go to the nearest visit of that page and nowhere else (a finished exam must never be entered again).
 */
export function stepsBack(entries: readonly string[], current: number, parent?: string): number {
  const here = pathOf(entries[current] ?? "/");
  for (let i = current - 1; i >= 0; i--) {
    const path = pathOf(entries[i]);
    if (parent !== undefined ? path === pathOf(parent) : path !== here && (!PASSED_THROUGH.test(path) || PASSED_THROUGH.test(here))) return current - i;
  }
  return 0;
}

/** This tab's same-site history, or null where the browser does not tell (older Safari and Firefox). */
export function siteHistory(): { entries: string[]; current: number } | null {
  if (typeof window === "undefined" || !("navigation" in window) || !window.navigation?.currentEntry) return null;
  return { entries: window.navigation.entries().map((e) => e.url ?? "/"), current: window.navigation.currentEntry.index };
}
