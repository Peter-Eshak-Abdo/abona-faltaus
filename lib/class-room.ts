// lib/class-room.ts — the register of a Sunday-school class: who is in it, who came, who was visited, points, notices.
// It lives on the device first and is shared through /api/class-rooms. Every record carries the time of its last change,
// so two servants who both wrote without a connection are merged record by record, and nothing is lost or comes back.
import type { ScheduledMeeting, Servant } from "@/lib/class-coordinator-scheduler";

type Dated = { id: string; /** last change, ms */ at: number; /** deleted */ gone?: true };
export interface Member extends Dated {
  name: string;
  phone?: string;
  parent?: string;
  parentPhone?: string;
  /** YYYY-MM-DD */
  birthday?: string;
  address?: string;
  notes?: string;
}
export const MARKS = ["p", "l", "e", "a"] as const;
/** Present, late, excused, absent; "" = the mark was taken away. */
export type Mark = (typeof MARKS)[number];
export const VISIT_KINDS = ["call", "message", "visit"] as const;
export interface Visit extends Dated {
  member: string;
  date: string;
  kind: (typeof VISIT_KINDS)[number];
  note?: string;
}
export interface Points extends Dated {
  member: string;
  date: string;
  amount: number;
  reason?: string;
}
export interface Notice extends Dated {
  text: string;
  kind: "notice" | "reminder";
  date: string;
  done?: boolean;
}
export interface Rota {
  at: number;
  servants: Servant[];
  schedule: ScheduledMeeting[];
  settings: { slots: string[]; day: number; weeks: number; spacing: number };
}
export interface ClassData {
  members: Member[];
  /** date → member → [mark, time of the change] */
  marks: Record<string, Record<string, [Mark | "", number]>>;
  visits: Visit[];
  points: Points[];
  notices: Notice[];
  rota?: Rota;
}
export interface ClassRoom {
  id: string;
  name: string;
  data: ClassData;
  servants: string[];
  /** The account the class belongs to on this device; null: made without an account. */
  account: string | null;
  owner: boolean;
  /** The version on the server this copy comes from; 0: never sent. */
  version: number;
  /** Changed since. */
  dirty: boolean;
  updated: number;
}

export const EMPTY_CLASS: ClassData = { members: [], marks: {}, visits: [], points: [], notices: [] };
export const alive = <T extends Dated>(list: readonly T[]): T[] => list.filter((x) => !x.gone);
const byName = (a: Member, b: Member) => a.name.localeCompare(b.name, "ar");
export const roster = (d: ClassData): Member[] => alive(d.members).sort(byName);

// ── Changes. Each returns a new object and stamps what it touched.
type Lists = "members" | "visits" | "points" | "notices";
export function put<K extends Lists>(d: ClassData, list: K, item: Omit<ClassData[K][number], "at">, now = Date.now()): ClassData {
  const next = { ...item, at: now } as ClassData[K][number];
  const rest = (d[list] as Dated[]).filter((x) => x.id !== next.id);
  return { ...d, [list]: [...rest, next] };
}
/** Deleted records leave a mark without their content, so that an older copy does not bring them back. */
export function drop(d: ClassData, list: Lists, id: string, now = Date.now()): ClassData {
  return { ...d, [list]: (d[list] as Dated[]).map((x) => (x.id === id ? { id, at: now, gone: true as const, ...SHELL[list] } : x)) };
}
const SHELL = { members: { name: "" }, visits: { member: "", date: "", kind: "call" }, points: { member: "", date: "", amount: 0 }, notices: { text: "", kind: "notice", date: "" } } as const;
export function mark(d: ClassData, date: string, member: string, value: Mark | "", now = Date.now()): ClassData {
  return { ...d, marks: { ...d.marks, [date]: { ...d.marks[date], [member]: [value, now] } } };
}
export const markOf = (d: ClassData, date: string, member: string): Mark | "" => d.marks[date]?.[member]?.[0] ?? "";
export const setRota = (d: ClassData, rota: Omit<Rota, "at">, now = Date.now()): ClassData => ({ ...d, rota: { ...rota, at: now } });
/** Everybody who has no mark yet. */
export function markRest(d: ClassData, date: string, value: Mark, now = Date.now()): ClassData {
  return roster(d).reduce((next, m) => (markOf(next, date, m.id) ? next : mark(next, date, m.id, value, now)), d);
}

// ── Merging
// The newest wins; at the same moment, the larger text: both devices decide alike.
const newer = <T>(a: T, b: T, at: (x: T) => number): T => (at(a) !== at(b) ? (at(a) > at(b) ? a : b) : JSON.stringify(a) >= JSON.stringify(b) ? a : b);
function mergeList<T extends Dated>(a: readonly T[], b: readonly T[]): T[] {
  const all = new Map<string, T>();
  for (const x of [...a, ...b]) {
    const seen = all.get(x.id);
    all.set(x.id, seen ? newer(seen, x, (r) => r.at) : x);
  }
  return [...all.values()].sort((x, y) => (x.id < y.id ? -1 : 1));
}
export function mergeClass(a: ClassData, b: ClassData): ClassData {
  const marks: ClassData["marks"] = {};
  for (const date of [...new Set([...Object.keys(a.marks), ...Object.keys(b.marks)])].sort()) {
    const day = (marks[date] = { ...a.marks[date] });
    for (const [member, cell] of Object.entries(b.marks[date] ?? {})) day[member] = day[member] ? newer(day[member], cell, (c) => c[1]) : cell;
  }
  const rota = a.rota && b.rota ? newer(a.rota, b.rota, (r) => r.at) : (a.rota ?? b.rota);
  return { members: mergeList(a.members, b.members), marks, visits: mergeList(a.visits, b.visits), points: mergeList(a.points, b.points), notices: mergeList(a.notices, b.notices), ...(rota && { rota }) };
}

// ── What the register tells
/** The days on which somebody was marked, newest first. */
export const meetings = (d: ClassData): string[] =>
  Object.keys(d.marks).filter((date) => Object.values(d.marks[date]).some(([m]) => m !== "")).sort().reverse();
const came = (m: Mark | "") => m === "p" || m === "l";

export interface Attendance {
  came: number;
  /** Meetings the member was marked at, without the excused ones. */
  of: number;
  /** null: never marked. */
  percent: number | null;
  /** Absent from so many of the last meetings in a row (an excuse neither counts nor ends it). */
  streak: number;
  last: string | null;
}
export function attendance(d: ClassData, member: string, days = meetings(d)): Attendance {
  let n = 0, of = 0, streak = 0, counting = true;
  let last: string | null = null;
  for (const date of days) {
    const m = markOf(d, date, member);
    if (!m || m === "e") continue;
    of++;
    if (came(m)) {
      n++;
      last ??= date;
      counting = false;
    } else if (counting) streak++;
  }
  return { came: n, of, percent: of ? Math.round((n / of) * 100) : null, streak, last };
}
export function dayTotals(d: ClassData, date: string): Record<Mark, number> & { marked: number; percent: number | null } {
  const totals = { p: 0, l: 0, e: 0, a: 0 };
  for (const m of roster(d)) {
    const v = markOf(d, date, m.id);
    if (v) totals[v]++;
  }
  const counted = totals.p + totals.l + totals.a;
  return { ...totals, marked: counted + totals.e, percent: counted ? Math.round(((totals.p + totals.l) / counted) * 100) : null };
}

/** Who to ask after: absent last time and not yet called or visited since; the longest absence first. */
export function followUps(d: ClassData): { member: Member; streak: number; last: string | null; missed: string }[] {
  const days = meetings(d);
  return roster(d)
    .flatMap((member) => {
      const { streak, last } = attendance(d, member.id, days);
      const missed = days.find((date) => markOf(d, date, member.id) === "a");
      if (!streak || !missed || alive(d.visits).some((v) => v.member === member.id && v.date >= missed)) return [];
      return [{ member, streak, last, missed }];
    })
    .sort((a, b) => b.streak - a.streak || byName(a.member, b.member));
}

/** Birthdays within `days` of `today` (YYYY-MM-DD), the nearest first. 29 February is kept on 1 March. */
export function birthdays(d: ClassData, today: string, days = 14): { member: Member; date: string; inDays: number; age: number }[] {
  const start = Date.parse(`${today}T00:00:00Z`);
  return roster(d)
    .flatMap((member) => {
      const b = member.birthday && /^(\d{4})-(\d{2})-(\d{2})$/.exec(member.birthday);
      if (!b) return [];
      const year = Number(today.slice(0, 4));
      const next = [year, year + 1].map((y) => Date.UTC(y, Number(b[2]) - 1, Number(b[3]))).find((t) => t >= start)!;
      const inDays = Math.round((next - start) / 86_400_000);
      const date = new Date(next).toISOString().slice(0, 10);
      return inDays <= days ? [{ member, date, inDays, age: Number(date.slice(0, 4)) - Number(b[1]) }] : [];
    })
    .sort((a, b) => a.inDays - b.inDays || byName(a.member, b.member));
}
export function pointTotals(d: ClassData): Map<string, number> {
  const totals = new Map<string, number>();
  for (const p of alive(d.points)) totals.set(p.member, (totals.get(p.member) ?? 0) + p.amount);
  return totals;
}

// ── A copy from elsewhere: a saved file, or the server
const str = (v: unknown, max: number): string | undefined => (typeof v === "string" && v.trim() ? v.trim().slice(0, max) : undefined);
const isDate = (v: unknown): v is string => typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v);
const isId = (v: unknown): v is string => typeof v === "string" && /^[\w-]{1,64}$/.test(v) && v !== "__proto__";
const time = (v: unknown) => (typeof v === "number" && Number.isFinite(v) && v >= 0 ? v : 0);
/** Only what the register knows, each text cut to its length. Null: this is not a register. */
export function cleanClass(input: unknown): ClassData | null {
  if (!input || typeof input !== "object" || !Array.isArray((input as ClassData).members)) return null;
  const raw = input as Record<string, unknown>;
  const list = (key: string, max: number, read: (x: Record<string, unknown>) => object | null) =>
    (Array.isArray(raw[key]) ? raw[key] : []).slice(0, max).flatMap((x: unknown) => {
      if (!x || typeof x !== "object") return [];
      const r = x as Record<string, unknown>;
      if (!isId(r.id)) return [];
      if (r.gone === true) return [{ id: r.id, at: time(r.at), gone: true as const, ...SHELL[key as Lists] }];
      const body = read(r);
      return body ? [JSON.parse(JSON.stringify({ id: r.id, at: time(r.at), ...body }))] : [];
    });
  const marks: ClassData["marks"] = {};
  for (const [date, day] of Object.entries((raw.marks as Record<string, unknown>) ?? {}).slice(0, 1000)) {
    if (!isDate(date) || !day || typeof day !== "object") continue;
    marks[date] = Object.fromEntries(
      Object.entries(day).flatMap(([member, cell]) => (isId(member) && Array.isArray(cell) && (cell[0] === "" || MARKS.includes(cell[0])) ? [[member, [cell[0], time(cell[1])] as [Mark | "", number]]] : [])),
    );
  }
  const rota = raw.rota as Rota | undefined;
  const ok = rota && typeof rota === "object" && Array.isArray(rota.servants) && Array.isArray(rota.schedule) && rota.settings && Array.isArray(rota.settings.slots) && JSON.stringify(rota).length < 200_000;
  return {
    members: list("members", 500, (r) => {
      const name = str(r.name, 80);
      return name ? { name, phone: str(r.phone, 20), parent: str(r.parent, 80), parentPhone: str(r.parentPhone, 20), birthday: isDate(r.birthday) ? r.birthday : undefined, address: str(r.address, 200), notes: str(r.notes, 1000) } : null;
    }),
    marks,
    visits: list("visits", 5000, (r) => (isId(r.member) && isDate(r.date) ? { member: r.member, date: r.date, kind: VISIT_KINDS.find((k) => k === r.kind) ?? "call", note: str(r.note, 500) } : null)),
    points: list("points", 5000, (r) => (isId(r.member) && isDate(r.date) && typeof r.amount === "number" && Math.abs(r.amount) <= 1000 ? { member: r.member, date: r.date, amount: Math.round(r.amount), reason: str(r.reason, 120) } : null)),
    notices: list("notices", 500, (r) => {
      const text = str(r.text, 500);
      return text && isDate(r.date) ? { text, date: r.date, kind: r.kind === "reminder" ? "reminder" : "notice", ...(r.done === true && { done: true }) } : null;
    }),
    ...(ok && { rota: { ...rota, at: time(rota.at) } }),
  };
}
