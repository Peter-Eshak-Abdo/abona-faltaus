import { NextResponse } from "next/server";
import { guardMutation, guardRateLimit, UUID_RE } from "@/lib/api-guard";
import { isAdminUser } from "@/lib/api-helpers";
import { getAnswerKey } from "@/lib/quiz-answers-server";
import { acceptedMap, cleanReview, leaderboard, NO_REVIEW, type QuizReview, type ReviewAnswer, type ReviewGroup, type ReviewQuestion } from "@/lib/quiz-review";
import { notMigrated } from "@/lib/reviews";
import { createClient } from "@/lib/supabase/server";
import { supabaseAdmin } from "@/lib/supabaseAdmin";

export const runtime = "nodejs";

type Params = { params: Promise<{ quizId: string }> };
const PRIVATE = { headers: { "Cache-Control": "private, no-store" } };
const refuse = (status: number, error: string, code: string) => NextResponse.json({ error, code }, { status });

interface Loaded {
  title: string;
  questions: ReviewQuestion[];
  groups: ReviewGroup[];
  answers: ReviewAnswer[];
  /** The last review that was saved, and its number (0: none). */
  review: QuizReview;
  revision: number;
  history: { revision: number; note: string | null; created_at: string }[];
  /** The table for revisions is there. */
  ready: boolean;
}

/** PostgREST gives 1000 rows at a time; 200 teams with 100 questions are 20 000 answers. */
async function allAnswers(quizId: string): Promise<ReviewAnswer[]> {
  const out: ReviewAnswer[] = [];
  for (let from = 0; from < 50_000; from += 1000) {
    const { data, error } = await supabaseAdmin.from("quiz_responses").select("group_id, question_index, choice_index, time_taken").eq("quiz_id", quizId).order("created_at").order("id").range(from, from + 999);
    if (error) throw new Error(`quiz_responses ${error.code}`);
    out.push(...(data ?? []).map((a) => ({ groupId: String(a.group_id), question: Number(a.question_index), choice: Number(a.choice_index), time: Number(a.time_taken) || 0 })));
    if ((data?.length ?? 0) < 1000) break;
  }
  return out;
}

/**
 * Who may review: the account that made the quiz, or the site's admin. A quiz made without an account has nobody to
 * recognise (its code is the one the players type), so its result cannot be changed here.
 */
async function open(quizId: string): Promise<{ data: Loaded; by: string } | NextResponse> {
  if (!UUID_RE.test(quizId)) return refuse(404, "Quiz not found", "not_found");
  const { data: auth } = await (await createClient()).auth.getUser();
  if (!auth.user) return refuse(401, "Sign in first", "signed_out");
  const { data: quiz, error } = await supabaseAdmin.from("quizzes").select("title, questions, created_by").eq("id", quizId).maybeSingle();
  if (error) throw new Error(`quizzes ${error.code}`);
  if (!quiz) return refuse(404, "Quiz not found", "not_found");
  if (String(quiz.created_by) !== auth.user.id && !isAdminUser(auth.user)) return refuse(403, "Only the account that made the quiz", "forbidden");

  const [key, groups, answers, revisions] = await Promise.all([
    getAnswerKey(quizId),
    supabaseAdmin.from("quiz_groups").select("id, group_name, score, joined_at").eq("quiz_id", quizId).order("joined_at").limit(1000),
    allAnswers(quizId),
    supabaseAdmin.from("quiz_score_revisions").select("revision, changes, note, created_at").eq("quiz_id", quizId).order("revision", { ascending: false }).limit(50),
  ]);
  if (groups.error) throw new Error(`quiz_groups ${groups.error.code}`);
  if (revisions.error && !notMigrated(revisions.error)) throw new Error(`quiz_score_revisions ${revisions.error.code}`);
  const questions = (Array.isArray(quiz.questions) ? quiz.questions : []).map((q: Record<string, unknown>, i: number): ReviewQuestion => ({
    text: String(q.text ?? ""),
    choices: Array.isArray(q.choices) ? q.choices.map(String) : [],
    timeLimit: Number(q.timeLimit) || 20,
    correct: key?.[i] ?? null,
  }));
  const teams = (groups.data ?? []).map((g): ReviewGroup => ({ id: String(g.id), name: String(g.group_name ?? ""), score: Number(g.score) || 0, joinedAt: String(g.joined_at ?? "") }));
  const last = revisions.data?.[0];
  return {
    by: auth.user.id,
    data: {
      title: String(quiz.title ?? ""),
      questions,
      groups: teams,
      answers,
      // A team that was removed since, or a question that was edited, makes the old review unusable: start from none.
      review: (last && cleanReview(last.changes, questions, teams.map((g) => g.id))) || NO_REVIEW,
      revision: Number(last?.revision) || 0,
      history: (revisions.data ?? []).map(({ revision, note, created_at }) => ({ revision, note, created_at })),
      ready: !revisions.error,
    },
  };
}

const failed = (err: unknown) => {
  console.error("[quiz-review]", err);
  return refuse(503, "The review is unavailable right now", "failed");
};

export async function GET(request: Request, { params }: Params) {
  const limited = guardRateLimit(request, "quiz-review", 30);
  if (limited) return limited;
  try {
    const found = await open((await params).quizId);
    return found instanceof NextResponse ? found : NextResponse.json(found.data, PRIVATE);
  } catch (err) {
    return failed(err);
  }
}

/** Saves a review. The points are calculated here from the saved answers; the page's own numbers are never used. */
export async function POST(request: Request, { params }: Params) {
  const refused = guardMutation(request, "quiz-review-save", { perMinute: 10, maxBytes: 200_000 });
  if (refused) return refused;
  const { quizId } = await params;
  try {
    const found = await open(quizId);
    if (found instanceof NextResponse) return found;
    const { questions, groups, answers, revision, ready } = found.data;
    if (!ready) return refuse(503, "The table for revisions is missing", "not_ready");
    const body = (await request.json().catch(() => null)) as { review?: unknown; revision?: unknown; note?: unknown } | null;
    const review = cleanReview(body?.review, questions, groups.map((g) => g.id));
    if (!review || !groups.length) return refuse(400, "Invalid review", "invalid");
    if (body?.revision !== revision) return refuse(409, "Somebody saved a review meanwhile", "changed_meanwhile");
    const rows = leaderboard(groups, questions, answers, review);
    const { data, error } = await supabaseAdmin.rpc("apply_quiz_review", {
      p_quiz: quizId,
      p_last: revision,
      p_answers: answers.length,
      p_changes: review,
      p_scores: rows.map((r) => ({ group_id: r.groupId, score: r.after })),
      p_accepted: acceptedMap(questions, review),
      p_note: typeof body.note === "string" ? body.note.trim().slice(0, 500) : "",
      p_by: found.by,
    });
    if (error?.message?.includes("changed_meanwhile")) return refuse(409, "An answer or a team came in meanwhile", "changed_meanwhile");
    if (error) return notMigrated(error) ? refuse(503, "The table for revisions is missing", "not_ready") : failed(error);
    return NextResponse.json({ revision: data, rows }, PRIVATE);
  } catch (err) {
    return failed(err);
  }
}
