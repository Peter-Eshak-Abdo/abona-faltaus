import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { checkRateLimit, getClientIp, rateLimitResponse } from "@/lib/rate-limit";
import { QuizSubmitAnswerSchema } from "@/lib/security-validation";
import { UUID_RE, guardMutation } from "@/lib/api-guard";
import { isCorrectChoice } from "@/lib/quiz-answers";
import { getAnswerKey } from "@/lib/quiz-answers-server";
import { pointsFor } from "@/lib/quiz-review";
import { supabaseAdmin } from "@/lib/supabaseAdmin";

export async function POST(
  request: Request,
  { params }: { params: Promise<{ quizId: string }> }
) {
  const blocked = guardMutation(request, "quiz-answer", { perMinute: 120, maxBytes: 4096 });
  if (blocked) return blocked;
  const { quizId } = await params;
  if (!UUID_RE.test(quizId)) {
    return NextResponse.json({ error: "المسابقة غير موجودة" }, { status: 404 });
  }

  // 1. Rate Limiting: Max 10 requests per minute per IP
  const ip = getClientIp(request);
  const rateLimitKey = `quiz_submit_${ip}_${quizId}`;
  const rateLimit = checkRateLimit(rateLimitKey, { limit: 10, windowMs: 60 * 1000 });
  if (!rateLimit.success) {
    return rateLimitResponse(rateLimit.resetTime);
  }

  // 2. Validate input with Zod
  const body = await request.json().catch(() => null);
  const validation = QuizSubmitAnswerSchema.safeParse({ ...body, quizId });
  if (!validation.success) {
    return NextResponse.json(
      { error: "بيانات الإجابة غير صالحة" },
      { status: 400 }
    );
  }

  const { teamId, questionIndex, choiceIndex, timeTaken } = validation.data;

  try {
    const supabase = await createClient();

    // 3. Fetch Quiz and verify question on server-side
    const { data: quizData, error: quizError } = await supabase
      .from("quizzes")
      .select("questions, is_deleted")
      .eq("id", quizId)
      .single();

    if (quizError || !quizData) {
      return NextResponse.json({ error: "المسابقة غير موجودة" }, { status: 404 });
    }

    const questions = quizData.questions || [];
    const question = questions[questionIndex];
    if (!question) {
      return NextResponse.json({ error: "رقم السؤال غير صالح" }, { status: 400 });
    }

    // 3b. Reject replays: one answer per team per question (otherwise a team can resubmit the
    // correct choice repeatedly and farm points).
    const { data: already } = await supabase
      .from("quiz_responses")
      .select("id")
      .eq("quiz_id", quizId)
      .eq("group_id", teamId)
      .eq("question_index", questionIndex)
      .limit(1);
    if (already && already.length > 0) {
      return NextResponse.json({ error: "تم تسجيل إجابتك على هذا السؤال مسبقاً" }, { status: 409 });
    }

    // 4. SERVER-SIDE RESULT CALCULATION. The answer key lives in quiz_answer_keys (service role only);
    //    it is never part of anything a player can read.
    const answerKey = await getAnswerKey(quizId);
    if (!answerKey) {
      console.error("Quiz submission: no answer key for quiz", quizId);
      return NextResponse.json({ error: "تعذر تصحيح الإجابة" }, { status: 503 });
    }
    const isCorrect = isCorrectChoice(answerKey, questionIndex, choiceIndex);
    const timeLimit = question.timeLimit || 20;

    let pointsAwarded = 0;
    if (isCorrect) {
      pointsAwarded = pointsFor(timeTaken, timeLimit);
    }

    // 5. The team's score. With the service role: the database lets nobody but the quiz's owner change a score, so the
    //    player's own session updated nothing and the board stayed at zero. Only a team of this quiz.
    const { data: teamData, error: teamError } = await supabaseAdmin
      .from("quiz_groups")
      .select("score")
      .eq("id", teamId)
      .eq("quiz_id", quizId)
      .maybeSingle();

    let newScore = 0;
    if (!teamError && teamData) {
      newScore = (teamData.score || 0) + pointsAwarded;
      if (pointsAwarded) {
        const { error: scoreError } = await supabaseAdmin.from("quiz_groups").update({ score: newScore }).eq("id", teamId).eq("quiz_id", quizId);
        if (scoreError) console.error("Quiz submission: score not saved", scoreError.code, scoreError.message);
      }
    }

    // 6. Record answer log in answers / quiz_responses table
    await supabase.from("answers").insert({
      quiz_id: quizId,
      question_id: questionIndex.toString(),
      team_id: teamId,
      answer_index: choiceIndex,
      is_correct: isCorrect,
    });

    // What the review after the game calculates from: a failure must be seen in the log.
    const { error: responseError } = await supabase.from("quiz_responses").insert({
      quiz_id: quizId,
      group_id: teamId,
      question_index: questionIndex,
      choice_index: choiceIndex,
      is_correct: isCorrect,
      time_taken: timeTaken,
    });
    if (responseError) console.error("Quiz submission: answer not recorded", responseError.code, responseError.message);

    return NextResponse.json({
      success: true,
      isCorrect,
      pointsAwarded,
      newScore,
    });
  } catch (error) {
    console.error("Quiz submission server error:", error);
    return NextResponse.json(
      { error: "حدث خطأ أثناء تسجيل الإجابة في السيرفر" },
      { status: 500 }
    );
  }
}
