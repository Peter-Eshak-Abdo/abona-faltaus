// The seven hours of the Agpeya and the one that is prayed now: one rule for the home page and the Agpeya itself.
export const HOURS = [
  { id: "baker", from: 6, time: "06:00" },
  { id: "third", from: 9, time: "09:00" },
  { id: "sixth", from: 12, time: "12:00" },
  { id: "ninth", from: 15, time: "15:00" },
  { id: "sunset", from: 17, time: "17:00" },
  { id: "sleep", from: 18, time: "18:00" },
  { id: "midnight", from: 21, time: "21:00" },
] as const;

/** The Agpeya hour at a given hour of the clock (before 6 it is still Midnight). */
export function prayerAt(hour: number): (typeof HOURS)[number]["id"] {
  return HOURS.findLast((h) => hour >= h.from)?.id ?? "midnight";
}
