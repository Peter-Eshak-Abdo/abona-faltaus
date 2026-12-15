// Which "slot" a scheduled notification belongs to. Two schedulers (Vercel cron and GitHub Actions)
// and their retries may call the same route several times; every call in the same slot gets the same
// key, and only the first one sends (see lib/notifications/send.ts).
import { egyptDateParts, egyptIsoDate } from "@/lib/egypt-date";

export type PushKind = "verse" | "quote" | "mass" | "confession" | "summary";
export type Slot = "morning" | "afternoon" | "evening";

/** Cairo time: morning 03:00–11:59, afternoon 12:00–17:59, evening 18:00–02:59 (counts as the day it started). */
export function cairoSlot(now: Date = new Date()): { date: string; slot: Slot } {
  const { hour } = egyptDateParts(now);
  if (hour < 3) return { date: egyptIsoDate(new Date(now.getTime() - 3 * 3_600_000)), slot: "evening" };
  return { date: egyptIsoDate(now), slot: hour < 12 ? "morning" : hour < 18 ? "afternoon" : "evening" };
}

/** How often each kind may be sent: per slot (verse, quote, mass) or once a day (confession, summary). */
const PER_DAY: PushKind[] = ["confession", "summary"];

export function sendKey(kind: PushKind, now: Date = new Date()): string {
  const { date, slot } = cairoSlot(now);
  return PER_DAY.includes(kind) ? `${kind}:${date}` : `${kind}:${date}:${slot}`;
}

/** Preference tag set by the settings page (Settings → notifications). */
export const KIND_TAG: Partial<Record<PushKind, string>> = {
  verse: "verse_enabled",
  quote: "verse_enabled",
  mass: "mass_enabled",
  confession: "confession_enabled",
};

/**
 * OneSignal audience: everyone subscribed except people who switched this kind off. A user who never
 * touched the switch has no tag and still receives it.
 */
export function audienceFilters(kind: PushKind): Array<Record<string, string>> | null {
  const tag = KIND_TAG[kind];
  if (!tag) return null;
  return [
    { field: "tag", key: tag, relation: "not_exists" },
    { operator: "OR" },
    { field: "tag", key: tag, relation: "=", value: "true" },
  ];
}
