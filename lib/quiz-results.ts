// lib/quiz-results.ts — what a finished exam changes: stages passed, points and badges. Kept on the device; for a
// signed-in player the totals also go to the account (/api/account), so another device continues from them.
// An exam finished without a connection has answers nobody graded (grading is on the server only): they are kept here
// and graded when the connection is back, also if the exam page was closed long ago.
import { fetchWithTimeout } from "@/lib/fetch-timeout";
import { EMPTY_STAGE_PROGRESS, LEVEL_BADGES, recordStageResult, STAGE_PROGRESS_KEY, type StageProgress } from "@/lib/church-quiz-levels";
import { sendOrQueue } from "@/lib/offline/background-sync";

export const QUIZ_PROFILE_KEY = "church_quiz_user_profile";
export const UNGRADED_KEY = "church_quiz_ungraded";
const MAX_UNGRADED = 20;

export interface QuizProfile {
  totalScore: number;
  currentLevel: number;
  solvedCount: number;
  completedBadges: string[];
  highestStreak: number;
  userName?: string;
}
/** The part that only ever grows: two copies are merged by taking the larger of each. */
export interface QuizTotals {
  highestPassed: number;
  totalScore: number;
  solvedCount: number;
  highestStreak: number;
}
export interface UngradedExam {
  stage: number | null;
  total: number;
  correct: number;
  /** question id → the chosen option */
  answers: Record<string, string>;
}
/** "unknown": the question cannot be graded any more; null: no answer from the server, try later. */
export type Grade = { isCorrect: boolean; points: number } | "unknown" | null;

const MAX_TOTAL = 10_000_000;
const eachTotal = (value: (key: keyof QuizTotals) => number): QuizTotals => ({
  highestPassed: value("highestPassed"),
  totalScore: value("totalScore"),
  solvedCount: value("solvedCount"),
  highestStreak: value("highestStreak"),
});

export function cleanTotals(raw: unknown): QuizTotals {
  const from = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  return eachTotal((key) => {
    const value = from[key];
    return typeof value === "number" && Number.isFinite(value) ? Math.min(MAX_TOTAL, Math.max(0, Math.floor(value))) : 0;
  });
}
export const mergeTotals = (a: QuizTotals, b: QuizTotals): QuizTotals => eachTotal((key) => Math.max(a[key], b[key]));

/** Adds points and answers to a profile, with the badges they earn. */
export function addToProfile(profile: Partial<QuizProfile> | null, gain: { points: number; solved?: number; streak?: number; userName?: string }): QuizProfile {
  const totalScore = (profile?.totalScore ?? 0) + gain.points;
  const earned = LEVEL_BADGES.filter((b) => totalScore >= b.minScore);
  return {
    ...profile,
    totalScore,
    solvedCount: (profile?.solvedCount ?? 0) + (gain.solved ?? 0),
    highestStreak: Math.max(profile?.highestStreak ?? 0, gain.streak ?? 0),
    completedBadges: [...new Set([...(profile?.completedBadges ?? ["1"]), ...earned.map((b) => String(b.level))])],
    currentLevel: Math.max(profile?.currentLevel ?? 1, ...earned.map((b) => b.level)),
    ...(gain.userName && { userName: gain.userName }),
  };
}

function load<T>(key: string, fallback: T): T {
  try {
    return (JSON.parse(localStorage.getItem(key) ?? "null") as T | null) ?? fallback;
  } catch {
    return fallback;
  }
}
function store(key: string, value: unknown): void {
  try {
    localStorage.setItem(key, JSON.stringify(value));
    window.dispatchEvent(new StorageEvent("storage", { key }));
  } catch {
    // storage unavailable: the result is still on the screen
  }
}

const loadProfile = () => load<Partial<QuizProfile> | null>(QUIZ_PROFILE_KEY, null);
const loadStages = (): StageProgress => ({ ...EMPTY_STAGE_PROGRESS, ...load<Partial<StageProgress>>(STAGE_PROGRESS_KEY, {}) });
const loadUngraded = () => load<UngradedExam[]>(UNGRADED_KEY, []);
const recordStage = (stage: number, ratio: number) => store(STAGE_PROGRESS_KEY, recordStageResult(loadStages(), stage, ratio));
const currentTotals = () => cleanTotals({ ...loadProfile(), highestPassed: loadStages().highestPassed });

async function toAccount(): Promise<void> {
  const { supabase } = await import("@/lib/supabase");
  const { data } = await supabase.auth.getSession();
  if (data.session) await sendOrQueue({ kind: "quiz", url: "/api/account", body: { action: "quiz", totals: currentTotals() }, replaceKey: "quiz" });
}

/** A finished exam. `answers`: those the server has not graded yet. */
export function recordExam({ stage, total, correct, answers, points, streak, userName }: UngradedExam & { points: number; streak: number; userName?: string }): void {
  if (Object.keys(answers).length) store(UNGRADED_KEY, [...loadUngraded(), { stage, total, correct, answers }].slice(-MAX_UNGRADED));
  else if (stage) recordStage(stage, total ? correct / total : 0);
  store(QUIZ_PROFILE_KEY, addToProfile(loadProfile(), { points, solved: total, streak, userName }));
  void toAccount().catch(() => undefined);
}

/** Takes over what the account knows and this device does not (it was played on another one). */
export function adoptTotals(raw: unknown): void {
  const mine = currentTotals();
  const merged = mergeTotals(mine, cleanTotals(raw));
  if (JSON.stringify(merged) === JSON.stringify(mine)) return;
  const { highestPassed, ...profile } = merged;
  store(QUIZ_PROFILE_KEY, addToProfile({ ...loadProfile(), ...profile }, { points: 0 }));
  store(STAGE_PROGRESS_KEY, { ...loadStages(), highestPassed });
}

async function gradeOnServer(questionId: string, selectedAnswer: string): Promise<Grade> {
  const res = await fetchWithTimeout("/api/exam/individual/verify", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ questionId, selectedAnswer }),
    signal: AbortSignal.timeout(15_000),
  }).catch(() => null);
  if (res?.status === 404 || res?.status === 400) return "unknown"; // the question left the bank
  if (!res?.ok) return null;
  const data = (await res.json()) as { isCorrect?: boolean; points?: number };
  return { isCorrect: !!data.isCorrect, points: data.points ?? 0 };
}

/** Grades one exam's waiting answers. `left`: what is still waiting because the connection dropped again. */
async function gradeExam(exam: UngradedExam, grade: (id: string, option: string) => Promise<Grade>): Promise<{ points: number; correct: number; left: Record<string, string> }> {
  const left = { ...exam.answers };
  let points = 0;
  let correct = exam.correct;
  for (const [id, option] of Object.entries(exam.answers)) {
    const result = await grade(id, option);
    if (result === null) break;
    delete left[id];
    if (result === "unknown" || !result.isCorrect) continue;
    correct += 1;
    points += result.points;
  }
  return { points, correct, left };
}

let settling: Promise<number> | null = null;

/** Grades the exams that were finished without a connection. Returns how many are settled now. */
export function settleUngraded(grade: (id: string, option: string) => Promise<Grade> = gradeOnServer): Promise<number> {
  settling ??= (async () => {
    let settled = 0;
    for (let exam = loadUngraded()[0]; exam; exam = loadUngraded()[0]) {
      const { points, correct, left } = await gradeExam(exam, grade);
      const stopped = Object.keys(left).length > 0;
      // Read again: another exam may have been finished meanwhile.
      const others = loadUngraded().slice(1);
      store(UNGRADED_KEY, stopped ? [{ ...exam, correct, answers: left }, ...others] : others);
      if (points) store(QUIZ_PROFILE_KEY, addToProfile(loadProfile(), { points }));
      if (stopped) break;
      if (exam.stage) recordStage(exam.stage, exam.total ? correct / exam.total : 0);
      settled += 1;
    }
    if (settled) await toAccount().catch(() => undefined);
    return settled;
  })().finally(() => {
    settling = null;
  });
  return settling;
}
