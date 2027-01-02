// lib/lessons.ts — the preparation notebook: one lesson, its parts, and the links that carry it. Lessons live on the device
// first (they can be written in a village without a connection) and are copied to the account when there is one.

/** The parts of a lesson, in the order they are written and printed. */
export const PARTS = ["goal", "verse", "intro", "body", "application", "aid", "memory"] as const;
export type Part = (typeof PARTS)[number];
export interface Plan extends Partial<Record<Part, string>> {
  /** The class it is for. */
  audience?: string;
  /** YYYY-MM-DD */
  date?: string;
  season?: string;
  /** A saying of a Father. */
  quote?: string;
  /** For the servant only: printed when asked, never shared. */
  notes?: string;
  folder?: string;
  tags?: string[];
}
export interface Lesson {
  id: string;
  title: string;
  plan: Plan;
  /** Last change, ms. */
  at: number;
  /** The time of the copy in the account; missing: never copied. */
  synced?: number;
  /** The account it belongs to; null: written without an account. */
  account: string | null;
  gone?: true;
}
/** A row of the table `lesson_notes`. */
export interface LessonRow {
  id: string;
  title: string | null;
  note_content: string | null;
  generated_content: string | null;
  requirements: unknown;
  created_at: string;
  updated_at?: string | null;
}

const LIMIT = 20_000;
const text = (v: unknown, max = LIMIT) => (typeof v === "string" ? v.slice(0, max) : undefined);
export function cleanPlan(input: unknown): Plan {
  if (!input || typeof input !== "object") return {};
  const raw = input as Record<string, unknown>;
  const plan: Plan = {
    ...Object.fromEntries(PARTS.map((p) => [p, text(raw[p])])),
    audience: text(raw.audience, 80),
    date: typeof raw.date === "string" && /^\d{4}-\d{2}-\d{2}$/.test(raw.date) ? raw.date : undefined,
    season: text(raw.season, 80),
    quote: text(raw.quote, 2000),
    notes: text(raw.notes),
    folder: text(raw.folder, 60),
    tags: Array.isArray(raw.tags) ? [...new Set(raw.tags.filter((t): t is string => typeof t === "string").map((t) => t.trim().slice(0, 30)).filter(Boolean))].slice(0, 12) : undefined,
  };
  return Object.fromEntries(Object.entries(plan).filter(([, v]) => v !== undefined && v !== "" && !(Array.isArray(v) && !v.length)));
}

/** A lesson from the account. Lessons saved before the parts existed come in whole, as the explanation. */
export function fromRow(row: LessonRow, account: string): Lesson {
  const requirements = (row.requirements ?? {}) as Record<string, unknown>;
  const at = Date.parse(row.updated_at ?? row.created_at) || 0;
  const plan = requirements.plan ? cleanPlan(requirements.plan) : cleanPlan({ body: row.generated_content || row.note_content, audience: requirements.audience, goal: requirements.mainGoal });
  const own = typeof requirements.at === "number" ? requirements.at : at;
  return { id: row.id, title: row.title ?? "", plan, at: own, synced: own, account };
}
export const toRow = (l: Lesson, account: string) => ({
  id: l.id,
  user_id: account,
  title: l.title || "—",
  note_content: l.plan.body ?? "",
  generated_content: "",
  requirements: { plan: l.plan, at: l.at },
  updated_at: new Date(l.at).toISOString(),
});

/** What the device and the account hold together: the last change of each lesson. */
export function mergeLessons(device: readonly Lesson[], account: readonly Lesson[]): Lesson[] {
  const all = new Map(device.map((l) => [l.id, l]));
  for (const theirs of account) {
    const ours = all.get(theirs.id);
    if (!ours || theirs.at > ours.at) all.set(theirs.id, theirs);
    else if (theirs.at === ours.at) all.set(theirs.id, { ...ours, synced: theirs.at, account: theirs.account });
  }
  // Copied before and now missing there: deleted on another device, unless it was changed here since.
  const there = new Set(account.map((l) => l.id));
  return [...all.values()].filter((l) => there.has(l.id) || l.synced === undefined || l.at > l.synced).sort((a, b) => b.at - a.at);
}

export function findLessons(lessons: readonly Lesson[], normalize: (s: string) => string, { query = "", folder = "", tag = "" }: { query?: string; folder?: string; tag?: string }): Lesson[] {
  const words = normalize(query).split(/\s+/).filter(Boolean);
  return lessons.filter((l) => {
    if (l.gone || (folder && l.plan.folder !== folder) || (tag && !l.plan.tags?.includes(tag))) return false;
    if (!words.length) return true;
    const all = normalize([l.title, ...Object.values(l.plan).flat()].join(" "));
    return words.every((w) => all.includes(w));
  });
}

type Labels = Record<Part | "quote", string>;
/** The lesson as one text (Markdown): for Word, PowerPoint, PDF, copying and the AI. Never the servant's own notes. */
export function lessonText(l: Pick<Lesson, "title" | "plan">, labels: Labels): string {
  const parts = PARTS.flatMap((p) => {
    const own = l.plan[p]?.trim() ? [`## ${labels[p]}\n\n${l.plan[p]!.trim()}`] : [];
    return p === "verse" && l.plan.quote?.trim() ? [...own, `## ${labels.quote}\n\n${l.plan.quote.trim()}`] : own;
  });
  return parts.join("\n\n");
}
export const isEmpty = (l: Pick<Lesson, "title" | "plan">): boolean => !l.title.trim() && Object.values(cleanPlan(l.plan)).length === 0;

// ── A link that holds the lesson itself (after the #, which browsers never send): nothing is stored, nothing expires, and
// it opens without an account. The servant's own notes, folder and tags stay behind.
async function pipe(bytes: Uint8Array<ArrayBuffer>, through: CompressionStream | DecompressionStream, max = Infinity): Promise<Uint8Array> {
  const reader = (new Blob([bytes]).stream().pipeThrough(through) as ReadableStream<Uint8Array>).getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.length;
    if (size > max) throw new Error("too large");
    chunks.push(value);
  }
  const out = new Uint8Array(size);
  let at = 0;
  for (const c of chunks) {
    out.set(c, at);
    at += c.length;
  }
  return out;
}
export async function packLesson(l: Pick<Lesson, "title" | "plan">): Promise<string> {
  const { notes: _n, folder: _f, tags: _t, ...plan } = l.plan;
  const bytes = await pipe(new TextEncoder().encode(JSON.stringify({ t: l.title, p: plan })), new CompressionStream("deflate-raw"));
  let raw = "";
  for (const b of bytes) raw += String.fromCharCode(b);
  return btoa(raw).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}
export async function unpackLesson(packed: string): Promise<{ title: string; plan: Plan } | null> {
  try {
    const raw = atob(packed.replace(/-/g, "+").replace(/_/g, "/"));
    const bytes = await pipe(Uint8Array.from(raw, (c) => c.charCodeAt(0)), new DecompressionStream("deflate-raw"), 500_000);
    const data = JSON.parse(new TextDecoder().decode(bytes)) as { t?: unknown; p?: unknown };
    const lesson = { title: text(data.t, 200) ?? "", plan: cleanPlan(data.p) };
    return isEmpty(lesson) ? null : lesson;
  } catch {
    return null;
  }
}
