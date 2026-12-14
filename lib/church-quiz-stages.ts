// lib/church-quiz-stages.ts — SERVER ONLY: the full individual-exam bank (hand-written + generated
// from verified data, see scripts/gen-quiz-bank.mjs) and the fixed questions of each of the 150
// stages. Never import from a "use client" module: the bank carries the answers.
import generatedBank from "@/data/quiz/generated-bank.json";
import { COMPREHENSIVE_QUESTIONS_BANK } from "@/lib/church-quiz-bank";
import {
  QUESTIONS_PER_STAGE,
  STAGES_PER_TIER,
  tierOfStage,
  type QuizLevelQuestion,
} from "@/lib/church-quiz-levels";

export const ALL_QUIZ_QUESTIONS: readonly QuizLevelQuestion[] = [
  ...COMPREHENSIVE_QUESTIONS_BANK,
  ...(generatedBank as QuizLevelQuestion[]),
];

const BY_ID = new Map(ALL_QUIZ_QUESTIONS.map((q) => [q.id, q]));
export const findQuizQuestion = (id: string) => BY_ID.get(id);

function seeded(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const tierOrderCache = new Map<number, QuizLevelQuestion[]>();

/**
 * The tier's questions in a fixed order: shuffled with a per-tier seed, hand-written questions
 * first within their category, then categories spread evenly so every stage mixes subjects.
 */
function tierOrder(tier: number): QuizLevelQuestion[] {
  const hit = tierOrderCache.get(tier);
  if (hit) return hit;
  const rand = seeded(1000 + tier);
  const byCategory = new Map<string, QuizLevelQuestion[]>();
  const pool = ALL_QUIZ_QUESTIONS.filter((q) => q.level === tier).sort((a, b) => a.id.localeCompare(b.id));
  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [pool[i], pool[j]] = [pool[j], pool[i]];
  }
  pool.sort((a, b) => Number(a.id.startsWith("gen-")) - Number(b.id.startsWith("gen-")));
  for (const q of pool) byCategory.set(q.category, [...(byCategory.get(q.category) ?? []), q]);
  // Each category is spread evenly over the whole tier (position (i + ½) / n), so a small category
  // appears in every stage instead of only the first few.
  const placed: Array<{ q: QuizLevelQuestion; pos: number }> = [];
  for (const list of byCategory.values()) list.forEach((q, i) => placed.push({ q, pos: (i + 0.5) / list.length }));
  const ordered = placed.sort((a, b) => a.pos - b.pos || a.q.id.localeCompare(b.q.id)).map((p) => p.q);
  tierOrderCache.set(tier, ordered);
  return ordered;
}

/** The 10 questions of a stage (1–150): the same every time, distinct across the tier's 30 stages. */
export function questionsForStage(stage: number): QuizLevelQuestion[] {
  const tier = tierOfStage(stage);
  const order = tierOrder(tier);
  const slot = (Math.floor(stage) - 1) % STAGES_PER_TIER;
  return Array.from({ length: QUESTIONS_PER_STAGE }, (_, i) => order[(slot * QUESTIONS_PER_STAGE + i) % order.length]);
}
