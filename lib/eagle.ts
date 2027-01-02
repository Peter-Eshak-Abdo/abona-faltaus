// lib/eagle.ts — when the eagle brings the Verse of the Day. Exactly one flight per event: the morning push and the first
// visit of the day are the same event, whichever comes first and in whichever tab.
import { cairoDayNumber, dayNumberToIso } from "@/lib/daily-verse";

export const EAGLE_EVENT = "abona:eagle";
/** Settings switch: "false" = only on request. */
export const EAGLE_PREF_KEY = "eagle_verse";
export const EAGLE_SEEN_KEY = "eagle_seen";
export const EAGLE_OPEN_MS = 10_000;
const REMEMBERED = 12;

export interface EagleFlight {
  /** One flight per id. */
  id: string;
  /** Cairo day number of the verse (default: today). */
  day?: number;
  /** The text of a push: its verse is shown when it is one of ours. */
  body?: string;
}

/** Pages where nothing may fly over the screen: an exam against the clock, sign-in, a presentation. */
const QUIET = /^\/(?:auth|admin|presentation|slides|~offline|exam\/(?:quiz|exam-settings|individual-questions)\/.+)(?:\/|$)|^\/exam\/individual-questions\/exam-individual/;
export const isQuietPage = (pathname: string): boolean => QUIET.test(pathname.replace(/^\/(?:en|cop|ar)(?=\/|$)/, "") || "/");

export const dayFlight = (day = cairoDayNumber()): EagleFlight => ({ id: `verse:${dayNumberToIso(day)}`, day });

/** The flight a verse notification stands for, or null for any other notification. */
export function flightOfPush({ id, url, body }: { id?: string; url?: string; body?: string }): EagleFlight | null {
  let target: URL;
  try {
    target = new URL(url ?? "", "https://app.invalid");
  } catch {
    return null;
  }
  // The same page shows the sayings of the Fathers (?q=…): that is not a verse.
  if (!/\/daily-verse\/?$/.test(target.pathname) || target.searchParams.has("q")) return null;
  const date = target.searchParams.get("d");
  const time = date && /^\d{4}-\d{2}-\d{2}$/.test(date) ? Date.parse(`${date}T00:00:00Z`) : NaN;
  if (Number.isFinite(time)) return { ...dayFlight(Math.round(time / 86_400_000)), body };
  return { id: `push:${id ?? body ?? ""}`, body };
}

/** Takes the event; false when it was shown already (here or in another tab) or is switched off. */
export function claimFlight(id: string, storage: Pick<Storage, "getItem" | "setItem"> = localStorage): boolean {
  try {
    if (storage.getItem(EAGLE_PREF_KEY) === "false") return false;
    const seen = JSON.parse(storage.getItem(EAGLE_SEEN_KEY) ?? "[]") as unknown;
    const list = Array.isArray(seen) ? seen : [];
    if (list.includes(id)) return false;
    storage.setItem(EAGLE_SEEN_KEY, JSON.stringify([id, ...list].slice(0, REMEMBERED)));
    return true;
  } catch {
    return false; // without storage it would fly on every page
  }
}

/** Asks for a flight. `true` = this tab shows it, so the caller need not show the same thing another way. */
export function flyOnce(flight: EagleFlight): boolean {
  // One is in the air: this event is not taken, or it would count as shown without being seen.
  if (document.querySelector("[data-eagle]")) return false;
  if (document.visibilityState !== "visible" || isQuietPage(window.location.pathname) || !claimFlight(flight.id)) return false;
  window.dispatchEvent(new CustomEvent(EAGLE_EVENT, { detail: flight }));
  return true;
}

/** From Settings: always, and not counted as today's. */
export function previewEagle(): void {
  window.dispatchEvent(new CustomEvent(EAGLE_EVENT, { detail: { id: `preview:${Date.now()}` } satisfies EagleFlight }));
}
