/** The eagle: one flight per event, whichever of the push, the first visit of the day or another tab comes first. */
import { cairoDayNumber, dayNumberToIso } from "@/lib/daily-verse";
import { claimFlight, dayFlight, EAGLE_PREF_KEY, flightOfPush, isQuietPage } from "@/lib/eagle";

const memory = () => {
  const map = new Map<string, string>();
  return { map, getItem: (k: string) => map.get(k) ?? null, setItem: (k: string, v: string) => void map.set(k, v) };
};
const today = dayNumberToIso(cairoDayNumber());

it("the morning push and the first visit of the day are one event", () => {
  const store = memory();
  const push = flightOfPush({ id: "n1", url: `https://site.example/daily-verse?d=${today}`, body: "آية" })!;
  expect(push).toEqual({ ...dayFlight(), body: "آية" });
  expect(claimFlight(push.id, store)).toBe(true);
  expect(claimFlight(dayFlight().id, store)).toBe(false);
  expect(claimFlight(dayFlight(cairoDayNumber() + 1).id, store)).toBe(true);
});

it("a later verse push of the day flies once, other notifications never", () => {
  const push = flightOfPush({ id: "n2", url: "/en/daily-verse", body: "x" })!;
  const store = memory();
  expect([claimFlight(push.id, store), claimFlight(push.id, store)]).toEqual([true, false]);
  for (const url of ["/readings", "/daily-verse-archive", "", undefined, "https://["]) expect(flightOfPush({ id: "n3", url })).toBeNull();
});

it("does not fly when it is switched off, when storage is blocked, or over an exam or a sign-in page", () => {
  const off = memory();
  off.map.set(EAGLE_PREF_KEY, "false");
  expect(claimFlight("verse:x", off)).toBe(false);
  const blocked = { getItem: () => { throw new Error("denied"); }, setItem: () => undefined };
  expect(claimFlight("verse:x", blocked)).toBe(false);
  for (const path of ["/exam/individual-questions/exam-individual", "/en/exam/quiz/quiz/7/play", "/auth/signin", "/cop/admin"]) expect(isQuietPage(path)).toBe(true);
  for (const path of ["/", "/en", "/bible", "/exam", "/exam/individual-questions", "/settings"]) expect(isQuietPage(path)).toBe(false);
});

it("survives a broken list", () => {
  const store = memory();
  store.map.set("eagle_seen", '{"a":1}');
  expect(claimFlight("verse:x", store)).toBe(true);
});
