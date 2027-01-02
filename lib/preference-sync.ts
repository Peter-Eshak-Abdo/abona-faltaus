// Which device preferences follow the account, and which side wins. Pure; the component does the I/O.
// They are kept in the account's own metadata (Supabase Auth), so no table or migration is needed.
import { LAYOUT_KEYS } from "./layout-prefs";
import { PREF_KEYS } from "./preferences";

export const SYNCED_KEYS = [...new Set([...Object.values(PREF_KEYS), ...Object.values(LAYOUT_KEYS)]), "theme", "liturgical-theme", "liturgy-reader:prefs", "bible_reader_lang", "bible_layout", "bible_look", "agpeya_langs", "tts_speed", "tts_voice"] as const;
/** What this device and the account last agreed on. */
export const SYNC_BASE_KEY = "pref_sync_base";
/** The metadata travels in the session cookie: never let it grow. */
const MAX_VALUE = 200;

export type Snapshot = Record<string, string>;

export function takeSnapshot(get: (key: string) => string | null): Snapshot {
  const out: Snapshot = {};
  for (const key of SYNCED_KEYS) {
    const value = get(key);
    if (value !== null && value.length <= MAX_VALUE) out[key] = value;
  }
  return out;
}

/** Only known keys with short text values: the metadata is the user's to edit, but it must not break the page. */
export function cleanSnapshot(raw: unknown): Snapshot | null {
  if (!raw || typeof raw !== "object") return null;
  return takeSnapshot((key) => {
    const value = (raw as Record<string, unknown>)[key];
    return typeof value === "string" ? value : null;
  });
}

const same = (a: Snapshot, b: Snapshot) => SYNCED_KEYS.every((k) => a[k] === b[k]);

/**
 * "pull": the account changed on another device (or this device is new) → apply it here.
 * "push": only this device changed → save it to the account.
 */
export function syncDirection(local: Snapshot, remote: Snapshot | null, base: Snapshot | null): "pull" | "push" | "none" {
  if (remote && same(local, remote)) return "none";
  if (!remote) return Object.keys(local).length ? "push" : "none";
  if (!base || !same(remote, base)) return "pull";
  return "push";
}
