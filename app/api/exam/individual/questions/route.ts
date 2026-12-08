import { NextResponse } from "next/server";
import { guardRateLimit, parseIntParam } from "@/lib/api-guard";
import { COMPREHENSIVE_QUESTIONS_BANK } from "@/lib/church-quiz-bank";
import { QUIZ_CATEGORIES, type PublicQuizLevelQuestion, type QuestionCounts } from "@/lib/church-quiz-levels";

const VALID_CATEGORIES = new Set(QUIZ_CATEGORIES.map((c) => c.id as string));

/**
 * GET /api/exam/individual/questions?level=1&categories=bible,dogma&count=10
 * GET /api/exam/individual/questions?counts=1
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
    for (const q of COMPREHENSIVE_QUESTIONS_BANK) {
      const k = `${q.level}:${q.category}`;
      counts[k] = (counts[k] || 0) + 1;
    }
    return NextResponse.json({ counts }, { headers: { "Cache-Control": "public, max-age=300, s-maxage=3600" } });
  }

  const level = parseIntParam(url.searchParams.get("level"), { min: 1, max: 5, fallback: 1 });
  const count = parseIntParam(url.searchParams.get("count"), { min: 1, max: 50, fallback: 10 });
  const requested = (url.searchParams.get("categories") || "")
    .split(",")
    .map((c) => c.trim())
    .filter((c) => VALID_CATEGORIES.has(c));
  const categories = requested.length ? requested : [...VALID_CATEGORIES];

  let pool = COMPREHENSIVE_QUESTIONS_BANK.filter((q) => q.level === level && categories.includes(q.category));
  // Fallback if the level has no questions for these categories: any level.
  if (pool.length === 0) pool = COMPREHENSIVE_QUESTIONS_BANK.filter((q) => categories.includes(q.category));

  // Fisher–Yates with crypto randomness (sort(() => Math.random() - 0.5) is biased).
  const shuffled = [...pool];
  const rnd = new Uint32Array(shuffled.length);
  crypto.getRandomValues(rnd);
  for (let i = shuffled.length - 1; i > 0; i--) {
    const j = rnd[i] % (i + 1);
    [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
  }

  const questions: PublicQuizLevelQuestion[] = shuffled.slice(0, count).map((q) => ({
    id: q.id,
    category: q.category,
    level: q.level,
    question: q.question,
    options: q.options,
    mysteryHint: q.mysteryHint,
    points: q.points,
  }));

  return NextResponse.json({ questions }, { headers: { "Cache-Control": "no-store" } });
}
