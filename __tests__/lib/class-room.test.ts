import { alive, attendance, birthdays, cleanClass, dayTotals, drop, EMPTY_CLASS, followUps, mark, markOf, markRest, meetings, mergeClass, pointTotals, put, roster, type ClassData } from "@/lib/class-room";

const add = (d: ClassData, id: string, name: string, extra = {}, now = 1) => put(d, "members", { id, name, ...extra }, now);
const three = add(add(add(EMPTY_CLASS, "a", "مينا"), "b", "أبانوب"), "c", "مريم");
const W = ["2026-12-04", "2026-12-11", "2026-12-18", "2026-12-25"];

describe("attendance", () => {
  const d = [["a", "papa"], ["b", "ppaa"], ["c", "peee"]].reduce((x, [m, marks]) => [...marks].reduce((y, v, i) => mark(y, W[i], m, v as "p", 5), x), three);
  it("counts the presence, leaves the excuses out, and sees how long somebody has been away", () => {
    expect(meetings(d)).toEqual([...W].reverse());
    expect(attendance(d, "a")).toEqual({ came: 2, of: 4, percent: 50, streak: 1, last: W[2] });
    expect(attendance(d, "b")).toMatchObject({ percent: 50, streak: 2, last: W[1] });
    expect(attendance(d, "c")).toEqual({ came: 1, of: 1, percent: 100, streak: 0, last: W[0] });
    expect(attendance(three, "a").percent).toBeNull();
    expect(dayTotals(d, W[3])).toEqual({ p: 0, l: 0, e: 1, a: 2, marked: 3, percent: 0 });
  });
  it("asks after the absent, the longest first, until somebody has called or visited", () => {
    expect(followUps(d).map((f) => [f.member.id, f.streak])).toEqual([["b", 2], ["a", 1]]);
    const called = put(d, "visits", { id: "v", member: "b", date: W[3], kind: "call" });
    expect(followUps(called).map((f) => f.member.id)).toEqual(["a"]);
    expect(followUps(put(d, "visits", { id: "v", member: "b", date: W[2], kind: "call" })).map((f) => f.member.id)).toEqual(["b", "a"]);
  });
  it("marks the rest in one touch and leaves the marks that exist", () => {
    const day = markRest(mark(three, W[0], "a", "a"), W[0], "p");
    expect(["a", "b", "c"].map((m) => markOf(day, W[0], m))).toEqual(["a", "p", "p"]);
  });
  it("a day whose marks were all taken away is no meeting", () => expect(meetings(mark(mark(three, W[0], "a", "p", 1), W[0], "a", "", 2))).toEqual([]));
});

describe("two servants, two devices", () => {
  it("merges what both wrote; the newest change of a record wins, in either order", () => {
    const ours = mark(add(three, "d", "يوستينا", {}, 10), W[0], "a", "a", 20);
    const theirs = mark(mark(put(three, "members", { id: "b", name: "أبانوب", phone: "01001234567" }, 30), W[0], "a", "p", 25), W[0], "b", "p", 25);
    const merged = mergeClass(ours, theirs);
    expect(merged).toEqual(mergeClass(theirs, ours));
    expect(mergeClass(merged, merged)).toEqual(merged);
    expect(roster(merged).map((m) => m.id).sort()).toEqual(["a", "b", "c", "d"]);
    expect(merged.members.find((m) => m.id === "b")?.phone).toBe("01001234567");
    expect([markOf(merged, W[0], "a"), markOf(merged, W[0], "b")]).toEqual(["p", "p"]);
  });
  it("a deleted record stays deleted, and its data is gone", () => {
    const d = add(three, "a", "مينا", { phone: "01001234567" }, 2);
    const merged = mergeClass(d, drop(d, "members", "a", 50));
    expect(roster(merged).map((m) => m.id)).not.toContain("a");
    expect(JSON.stringify(merged)).not.toContain("01001234567");
  });
});

it("finds birthdays across the new year and on 29 February", () => {
  const d = add(add(add(EMPTY_CLASS, "a", "أ", { birthday: "2015-01-03" }), "b", "ب", { birthday: "2014-12-30" }), "c", "ج", { birthday: "2012-02-29" });
  expect(birthdays(d, "2026-12-28").map((b) => [b.member.id, b.inDays, b.age])).toEqual([["b", 2, 12], ["a", 6, 12]]);
  expect(birthdays(d, "2027-02-27").map((b) => [b.member.id, b.date])).toEqual([["c", "2027-03-01"]]);
});

it("adds the points of each child, without the deleted ones", () => {
  const d = drop(put(put(put(three, "points", { id: "1", member: "a", date: W[0], amount: 5 }), "points", { id: "2", member: "a", date: W[0], amount: -2 }), "points", { id: "3", member: "a", date: W[0], amount: 9 }), "points", "3");
  expect(pointTotals(d).get("a")).toBe(3);
  expect(alive(d.points)).toHaveLength(2);
});

it("reads a saved file without trusting it", () => {
  expect(cleanClass({ x: 1 })).toBeNull();
  const d = cleanClass({
    members: [{ id: "a", name: "م".repeat(200), evil: "<script>", at: "x" }, { id: "../", name: "ب" }, { id: "c" }, null],
    marks: { [W[0]]: { a: ["p", 3], b: ["zzz", 3] }, "not-a-date": { a: ["p", 1] } },
    points: [{ id: "p", member: "a", date: W[0], amount: 1e9 }],
  })!;
  expect(d.members).toEqual([{ id: "a", at: 0, name: "م".repeat(80) }]);
  expect(d.marks).toEqual({ [W[0]]: { a: ["p", 3] } });
  expect(d.points).toEqual([]);
  expect(cleanClass(JSON.parse(JSON.stringify(three)))).toEqual({ ...three, rota: undefined });
});
