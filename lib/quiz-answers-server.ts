// lib/quiz-answers-server.ts — SERVER ONLY (imports the service-role client). Never import from a
// "use client" module.
import { supabaseAdmin } from "@/lib/supabaseAdmin";
import { extractAnswerKey, type AnswerKey } from "@/lib/quiz-answers";

/**
 * Loads the answer key for a quiz.
 * 1. `quiz_answer_keys` (after migration 20261207000000_quiz_answer_keys.sql).
 * 2. Fallback for databases where the migration has not been applied yet: answers embedded in
 *    `quizzes.questions` (legacy). Read with the service role, never returned to the caller as-is.
 */
export async function getAnswerKey(quizId: string): Promise<AnswerKey | null> {
  const { data: keyRow, error: keyErr } = await supabaseAdmin
    .from("quiz_answer_keys")
    .select("answers")
    .eq("quiz_id", quizId)
    .maybeSingle();

  if (!keyErr && keyRow && Array.isArray(keyRow.answers)) {
    return keyRow.answers as AnswerKey;
  }

  const { data: quiz, error } = await supabaseAdmin
    .from("quizzes")
    .select("questions")
    .eq("id", quizId)
    .maybeSingle();
  if (error || !quiz) return null;

  const legacy = extractAnswerKey(quiz.questions as Array<Record<string, unknown>>);
  return legacy.some((a) => a !== null) ? legacy : null;
}
