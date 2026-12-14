import { NextResponse } from "next/server";
import { guardRateLimit, parseIntParam } from "@/lib/api-guard";
import { ALL_QUIZ_QUESTIONS, questionsForStage } from "@/lib/church-quiz-stages";
import {
  QUIZ_CATEGORIES,
  QUIZ_STAGE_COUNT,
  tierOfStage,
  type PublicQuizLevelQuestion,
  type QuestionCounts,
  type QuizLevelQuestion,
} from "@/lib/church-quiz-levels";

const VALID_CATEGORIES = new Set(QUIZ_CATEGORIES.map((c) => c.id as string));

/**
 * GET /api/exam/individual/questions?level=1&categories=bible,dogma&count=10
 * GET /api/exam/individual/questions?counts=1
 * GET /api/exam/individual/questions?stage=37      (fixed 10 questions of stage 37 of 150)
 *
 * Serves the individual-exam questions WITHOUT `correctAnswer`/`explanation` (those are revealed
 * per question by POST /api/exam/individual/verify after the player answers).
 */
export async function GET(request: Request) {
  const limited = guardRateLimit(request, "exam-individual-questions", 60);
  if (limited) return limited;

  const url = new URL(request.url);

  if (url.searchParams.get("counts")) {
    const counts: QuestionCounts = {};
    for (const q of ALL_QUIZ_QUESTIONS) {
      const k = `${q.level}:${q.category}`;
      counts[k] = (counts[k] || 0) + 1;
    }
    return NextResponse.json({ counts }, { headers: { "Cache-Control": "public, max-age=300, s-maxage=3600" } });
  }

  const stageParam = url.searchParams.get("stage");
  if (stageParam !== null) {
    const stage = parseIntParam(stageParam, { min: 1, max: QUIZ_STAGE_COUNT, fallback: 1 });
    // A stage's questions never change for a given deploy: cacheable (also by the service worker,
    // so a stage opened once can be replayed offline; grading still needs the server).
    return NextResponse.json(
      { stage, tier: tierOfStage(stage), questions: questionsForStage(stage).map(toPublic) },
      { headers: { "Cache-Control": "public, max-age=3600, s-maxage=86400" } },
    );
  }

  const level = parseIntParam(url.searchParams.get("level"), { min: 1, max: 5, fallback: 1 });
  const count = parseIntParam(url.searchParams.get("count"), { min: 1, max: 50, fallback: 10 });
  const requested = (url.searchParams.get("categories") || "")
    .split(",")
    .map((c) => c.trim())
    .filter((c) => VALID_CATEGORIES.has(c));
  const categories = requested.length ? requested : [...VALID_CATEGORIES];

  let pool = ALL_QUIZ_QUESTIONS.filter((q) => q.level === level && categories.includes(q.category));
  // Fallback if the level has no questions for these categories: any level.
  if (pool.length === 0) pool = ALL_QUIZ_QUESTIONS.filter((q) => categories.includes(q.category));

  // Fisher–Yates with crypto randomness (sort(() => Math.random() - 0.5) is biased).
  const shuffled = [...pool];
  const rnd = new Uint32Array(shuffled.length);
  crypto.getRandomValues(rnd);
  for (let i = shuffled.length - 1; i > 0; i--) {
    const j = rnd[i] % (i + 1);
    [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
  }

  const questions: PublicQuizLevelQuestion[] = shuffled.slice(0, count).map(toPublic);

  return NextResponse.json({ questions }, { headers: { "Cache-Control": "no-store" } });
}

/** Never `correctAnswer` / `explanation`: those come from /verify after the player answers. */
function toPublic(q: QuizLevelQuestion): PublicQuizLevelQuestion {
  return {
    id: q.id,
    category: q.category,
    level: q.level,
    question: q.question,
    options: q.options,
    mysteryHint: q.mysteryHint,
    points: q.points,
  };
}
