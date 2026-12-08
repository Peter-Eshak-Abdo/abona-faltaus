import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { guardRateLimit, UUID_RE } from "@/lib/api-guard";
import { mergeAnswers } from "@/lib/quiz-answers";
import { getAnswerKey } from "@/lib/quiz-answers-server";

/**
 * GET /api/quizzes/:quizId/host-data   (header `x-quiz-code: <quiz code>` optional)
 *
 * The ONLY endpoint that returns questions WITH correct answers. Authorised when the caller is
 * the quiz creator (Supabase session), knows the quiz code (`admin_code`), or the quiz has no code
 * (legacy quizzes — same rule the host page always had). Everybody else gets 403.
 */
export async function GET(request: Request, { params }: { params: Promise<{ quizId: string }> }) {
  const limited = guardRateLimit(request, "quiz-host-data", 30);
  if (limited) return limited;

  const { quizId } = await params;
  if (!UUID_RE.test(quizId)) {
    return NextResponse.json({ error: "المسابقة غير موجودة" }, { status: 404 });
  }

  try {
    const supabase = await createClient();
    const { data: quiz, error } = await supabase
      .from("quizzes")
      .select("id, title, description, questions, shuffle_questions, shuffle_choices, created_by, created_at, admin_code")
      .eq("id", quizId)
      .maybeSingle();

    if (error || !quiz) {
      return NextResponse.json({ error: "المسابقة غير موجودة" }, { status: 404 });
    }

    const {
      data: { user },
    } = await supabase.auth.getUser();
    const providedCode = (request.headers.get("x-quiz-code") || "").trim().toUpperCase();
    const storedCode = String(quiz.admin_code ?? "").trim().toUpperCase();

    const isOwner = !!user && String(quiz.created_by) === user.id;
    const knowsCode = !!storedCode && providedCode.length > 0 && providedCode === storedCode;
    const isOpen = !storedCode;

    if (!isOwner && !knowsCode && !isOpen) {
      return NextResponse.json({ error: "غير مصرح", needsCode: true }, { status: 403 });
    }

    const key = await getAnswerKey(quizId);
    const questions = mergeAnswers(
      (Array.isArray(quiz.questions) ? quiz.questions : []) as Array<Record<string, unknown>>,
      key,
    );

    return NextResponse.json(
      { ...quiz, questions },
      { headers: { "Cache-Control": "private, no-store" } },
    );
  } catch (err) {
    console.error("host-data error:", err);
    return NextResponse.json({ error: "خطأ في السيرفر" }, { status: 500 });
  }
}
