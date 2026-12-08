// lib/quiz-answers.ts — keeping quiz answer keys out of anything players can read.
//
// Correct answers live in `public.quiz_answer_keys` (RLS: owner-read only, no anon access), never in
// `quizzes.questions`. A DB trigger strips `correctAnswer` from `quizzes.questions` on every write, so
// these helpers are the client/server half of the same contract. Pure functions: safe in any runtime.

export type AnswerKey = Array<number | null>;

type QuestionLike = Record<string, unknown> & { correctAnswer?: unknown };

/** Removes `correctAnswer` (and any `explanation`) from every question. Never mutates the input. */
export function stripAnswers<T extends QuestionLike>(questions: readonly T[] | null | undefined): Omit<T, "correctAnswer">[] {
  if (!Array.isArray(questions)) return [];
  return questions.map((q) => {
    if (!q || typeof q !== "object") return q;
    const { correctAnswer: _a, explanation: _e, ...rest } = q as T & { explanation?: unknown };
    void _a;
    void _e;
    return rest;
  });
}

/** Extracts the answer key (index-aligned with the questions); `null` where a question has none. */
export function extractAnswerKey(questions: readonly QuestionLike[] | null | undefined): AnswerKey {
  if (!Array.isArray(questions)) return [];
  return questions.map((q) => (q && Number.isInteger(q.correctAnswer) ? (q.correctAnswer as number) : null));
}

/** True if any question still carries a correct answer (i.e. the payload must not reach players). */
export function hasAnswers(questions: readonly QuestionLike[] | null | undefined): boolean {
  return extractAnswerKey(questions).some((a) => a !== null);
}

/** Re-attaches an answer key to (stripped) questions — for the host / owner views only. */
export function mergeAnswers<T extends Record<string, unknown>>(
  questions: readonly T[] | null | undefined,
  key: AnswerKey | null | undefined,
): Array<T & { correctAnswer?: number }> {
  if (!Array.isArray(questions)) return [];
  return questions.map((q, i) => {
    const a = Array.isArray(key) ? key[i] : undefined;
    if (Number.isInteger(a)) return { ...q, correctAnswer: a as number };
    // Keep an already-present answer (e.g. legacy rows before the migration).
    return { ...q };
  });
}

/** Server-side grading. Unknown / missing answers are never "correct". */
export function isCorrectChoice(key: AnswerKey, questionIndex: number, choiceIndex: number): boolean {
  const a = key[questionIndex];
  return Number.isInteger(a) && Number.isInteger(choiceIndex) && a === choiceIndex;
}
