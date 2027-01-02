// lib/quiz-review.ts — the result of a quiz looked at again after the game: a wrong answer key, a question that was not
// fair, a team that deserves more. Pure: the page shows with it what would change, the server calculates with it what is
// saved. Always from the answers themselves, never from the last result, so that two reviews do not add up.

/** What a full answer is worth; a right answer late in the time is worth half. The same rule as during the game. */
export const FULL_POINTS = 1000;
export const MAX_POINTS = 10_000;
export const REASON_MIN = 3;

export type QuestionMode = "normal" | "full" | "drop";
export interface QuestionReview {
  /** Every choice that counts as right; without it, the quiz's own answer. */
  accepted?: number[];
  points?: number;
  mode?: QuestionMode;
}
export interface Adjustment {
  groupId: string;
  points: number;
  reason: string;
}
export interface QuizReview {
  questions: Record<string, QuestionReview>;
  adjustments: Adjustment[];
}
export const NO_REVIEW: QuizReview = { questions: {}, adjustments: [] };

export interface ReviewGroup { id: string; name: string; score: number; joinedAt: string }
export interface ReviewAnswer { groupId: string; question: number; choice: number; time: number }
export interface ReviewQuestion { text: string; choices: string[]; timeLimit: number; correct: number | null }
export interface ReviewRow {
  groupId: string;
  name: string;
  before: number;
  after: number;
  correct: number;
  time: number;
  rankBefore: number;
  rankAfter: number;
}

/** Points during the game and in a review: half for being right, the rest for being quick. */
export function pointsFor(time: number, limit: number, full = FULL_POINTS): number {
  const speed = Math.max(0, Math.min(1, (limit - time) / limit));
  return Math.max(Math.floor(full / 2), Math.floor(full * speed));
}

export const acceptedOf = (q: ReviewQuestion, r?: QuestionReview): number[] => r?.accepted ?? (q.correct === null ? [] : [q.correct]);

/** One answer per team and question: the first one counts (the rest came from a second device or a resend). */
function firstAnswers(answers: readonly ReviewAnswer[]): Map<string, ReviewAnswer> {
  const first = new Map<string, ReviewAnswer>();
  for (const a of answers) if (!first.has(`${a.groupId}/${a.question}`)) first.set(`${a.groupId}/${a.question}`, a);
  return first;
}

/** 1, 2, 2, 4: teams that nothing separates share a place. */
function ranks<T>(rows: readonly T[], compare: (a: T, b: T) => number): Map<T, number> {
  const sorted = [...rows].sort(compare);
  const out = new Map<T, number>();
  sorted.forEach((row, i) => out.set(row, i && compare(sorted[i - 1], row) === 0 ? (out.get(sorted[i - 1]) as number) : i + 1));
  return out;
}

/**
 * The table before and after. Equal points: more right answers first, then less time; still equal teams share the place.
 */
export function leaderboard(groups: readonly ReviewGroup[], questions: readonly ReviewQuestion[], answers: readonly ReviewAnswer[], review: QuizReview): ReviewRow[] {
  const first = firstAnswers(answers);
  const rows = groups.map((g) => {
    let after = 0;
    let correct = 0;
    let time = 0;
    questions.forEach((q, i) => {
      const r = review.questions[i];
      const answer = first.get(`${g.id}/${i}`);
      if (r?.mode === "drop") return; // as if it was never asked: its time separates nobody either
      if (answer) time += answer.time;
      if (r?.mode === "full") {
        after += r.points ?? FULL_POINTS;
        correct += 1;
      } else if (answer && acceptedOf(q, r).includes(answer.choice)) {
        after += pointsFor(answer.time, q.timeLimit, r?.points);
        correct += 1;
      }
    });
    for (const a of review.adjustments) if (a.groupId === g.id) after += a.points;
    return { groupId: g.id, name: g.name, before: g.score, after: Math.max(0, after), correct, time: Math.round(time * 100) / 100, rankBefore: 0, rankAfter: 0 };
  });
  const before = ranks(rows, (a, b) => b.before - a.before);
  const now = (a: ReviewRow, b: ReviewRow) => b.after - a.after || b.correct - a.correct || a.time - b.time;
  const after = ranks(rows, now);
  return rows.map((row) => ({ ...row, rankBefore: before.get(row) as number, rankAfter: after.get(row) as number })).sort((a, b) => a.rankAfter - b.rankAfter || a.name.localeCompare(b.name, "ar"));
}

/** How many teams chose each answer, and how many chose none. */
export function distribution(question: number, choices: number, groups: readonly ReviewGroup[], answers: readonly ReviewAnswer[]): { counts: number[]; none: number } {
  const counts = Array.from({ length: choices }, () => 0);
  const ids = new Set(groups.map((g) => g.id));
  let given = 0;
  for (const a of firstAnswers(answers).values()) {
    if (a.question !== question || !ids.has(a.groupId)) continue;
    given += 1;
    if (a.choice in counts) counts[a.choice] += 1;
  }
  return { counts, none: groups.length - given };
}

const whole = (v: unknown, min: number, max: number): v is number => Number.isInteger(v) && (v as number) >= min && (v as number) <= max;

/** Whatever arrives becomes a review that fits this quiz, or `null`. A change of points by hand must say why. */
export function cleanReview(input: unknown, questions: readonly ReviewQuestion[], groupIds: readonly string[]): QuizReview | null {
  const raw = input as { questions?: unknown; adjustments?: unknown } | null;
  if (!raw || typeof raw !== "object" || !raw.questions || typeof raw.questions !== "object" || Array.isArray(raw.questions) || !Array.isArray(raw.adjustments) || raw.adjustments.length > 500) return null;
  const out: QuizReview = { questions: {}, adjustments: [] };
  for (const [key, value] of Object.entries(raw.questions as Record<string, unknown>)) {
    const index = Number(key);
    const q = whole(index, 0, questions.length - 1) ? questions[index] : null;
    const r = value as QuestionReview | null;
    if (!q || !r || typeof r !== "object") return null;
    const clean: QuestionReview = {};
    if (r.accepted !== undefined) {
      if (!Array.isArray(r.accepted) || !r.accepted.length || !r.accepted.every((c) => whole(c, 0, q.choices.length - 1))) return null;
      clean.accepted = [...new Set(r.accepted)].sort((a, b) => a - b);
    }
    if (r.points !== undefined) {
      if (!whole(r.points, 0, MAX_POINTS)) return null;
      clean.points = r.points;
    }
    if (r.mode !== undefined) {
      if (!["normal", "full", "drop"].includes(r.mode)) return null;
      if (r.mode !== "normal") clean.mode = r.mode;
    }
    if (Object.keys(clean).length) out.questions[index] = clean;
  }
  for (const a of raw.adjustments as Partial<Adjustment>[]) {
    const reason = typeof a?.reason === "string" ? a.reason.trim().slice(0, 300) : "";
    if (!a || !groupIds.includes(a.groupId as string) || !whole(a.points, -100_000, 100_000) || reason.length < REASON_MIN) return null;
    if (a.points) out.adjustments.push({ groupId: a.groupId as string, points: a.points, reason });
  }
  return out;
}

/** question → the choices that are right now, for the marks of the saved answers. */
export const acceptedMap = (questions: readonly ReviewQuestion[], review: QuizReview): Record<string, number[]> =>
  Object.fromEntries(questions.map((q, i) => [i, review.questions[i]?.mode === "full" ? q.choices.map((_, c) => c) : review.questions[i]?.mode === "drop" ? [] : acceptedOf(q, review.questions[i])]));
