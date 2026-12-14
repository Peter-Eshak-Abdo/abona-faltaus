import { readFileSync } from "node:fs";
import path from "node:path";
import { ALL_QUIZ_QUESTIONS, questionsForStage, findQuizQuestion } from "@/lib/church-quiz-stages";
import {
  EMPTY_STAGE_PROGRESS,
  QUIZ_STAGE_COUNT,
  QUESTIONS_PER_STAGE,
  isStageUnlocked,
  recordStageResult,
  tierOfStage,
} from "@/lib/church-quiz-levels";
import { normalizeArabicSearch } from "@/lib/arabic-search";
import { GET } from "@/app/api/exam/individual/questions/route";
import { __resetRateLimitsForTests } from "@/lib/rate-limit";

describe("Orthodox Knight question bank", () => {
  test("every question is well-formed: 4 distinct options, the answer among them, unique id", () => {
    const ids = new Set<string>();
    for (const q of ALL_QUIZ_QUESTIONS) {
      expect(ids.has(q.id)).toBe(false);
      ids.add(q.id);
      expect(q.options).toHaveLength(4);
      expect(new Set(q.options).size).toBe(4);
      expect(q.options).toContain(q.correctAnswer);
      expect([1, 2, 3, 4, 5]).toContain(q.level);
      expect(q.question.trim().length).toBeGreaterThan(5);
    }
  });

  test("every tier has enough questions for 30 stages without repeats", () => {
    for (const tier of [1, 2, 3, 4, 5]) {
      expect(ALL_QUIZ_QUESTIONS.filter((q) => q.level === tier).length).toBeGreaterThanOrEqual(30 * QUESTIONS_PER_STAGE);
    }
  });

  // Accuracy: re-derive generated answers from the source data.
  const bible = JSON.parse(readFileSync(path.join(process.cwd(), "public/bible-json/bible_fixed.json"), "utf8").replace(/^﻿/, "")) as Array<{
    abbrev: string;
    chapters: Array<Array<{ verse: number; text: string }>>;
  }>;
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { bookNames } = require("@/lib/books") as { bookNames: Record<string, string> };

  test("verse questions: the verse really is in the answer book, at the cited reference", () => {
    const verseQs = ALL_QUIZ_QUESTIONS.filter((q) => q.id.startsWith("gen-bv-"));
    expect(verseQs.length).toBeGreaterThan(800);
    for (const q of verseQs) {
      const [, , abbrev, ch, v] = q.id.split("-"); // gen-bv-<abbrev>-<chapter>-<verse>
      const book = bible.find((b) => b.abbrev === abbrev)!;
      const verse = book.chapters[Number(ch) - 1].find((x) => x.verse === Number(v))!;
      expect(q.correctAnswer).toBe(bookNames[abbrev]);
      expect(normalizeArabicSearch(q.question)).toContain(normalizeArabicSearch(verse.text).slice(0, 30));
    }
  });

  test("chapter-count questions match the Bible data", () => {
    for (const q of ALL_QUIZ_QUESTIONS.filter((x) => x.id.startsWith("gen-bc-"))) {
      const book = bible.find((b) => b.abbrev === q.id.slice("gen-bc-".length))!;
      expect(q.correctAnswer).toBe(String(book.chapters.length));
    }
  });

  test("synaxarium questions match the Synaxarium data", () => {
    const synax = JSON.parse(readFileSync(path.join(process.cwd(), "data/synaxarium/synaxarium_deir_elsurian.json"), "utf8")) as Array<{
      month: number;
      day: number;
      titleAr: string;
    }>;
    const MONTHS = ["توت", "بابه", "هاتور", "كيهك", "طوبه", "أمشير", "برمهات", "برمودة", "بشنس", "بؤونة", "أبيب", "مسرى"];
    const sx = ALL_QUIZ_QUESTIONS.filter((q) => q.id.startsWith("gen-sx-"));
    expect(sx.length).toBeGreaterThan(300);
    for (const q of sx) {
      const title = q.question.match(/«(.+)»/)![1];
      const entry = synax.find((s) => s.titleAr.trim() === title)!;
      expect(entry).toBeDefined();
      const answer = q.id.startsWith("gen-sx-m-") ? MONTHS[entry.month - 1] : `${entry.day} ${MONTHS[entry.month - 1]}`;
      expect(q.correctAnswer).toBe(answer);
    }
  });
});

describe("150 stages", () => {
  test("tiers: stages 1–30 → 1 … 121–150 → 5", () => {
    expect([1, 30, 31, 60, 61, 121, 150].map(tierOfStage)).toEqual([1, 1, 2, 2, 3, 5, 5]);
  });

  test("each stage has 10 distinct questions of its tier; stages of a tier never share a question", () => {
    for (let tier = 1; tier <= 5; tier++) {
      const seen = new Set<string>();
      for (let s = (tier - 1) * 30 + 1; s <= tier * 30; s++) {
        const qs = questionsForStage(s);
        expect(qs).toHaveLength(10);
        for (const q of qs) {
          expect(q.level).toBe(tier);
          expect(seen.has(q.id)).toBe(false);
          seen.add(q.id);
        }
      }
    }
  });

  test("a stage is the same every time and mixes subjects", () => {
    expect(questionsForStage(42).map((q) => q.id)).toEqual(questionsForStage(42).map((q) => q.id));
    for (const s of [1, 15, 45, 100, 150]) expect(new Set(questionsForStage(s).map((q) => q.category)).size).toBeGreaterThanOrEqual(2);
  });

  test("progress: 70% passes and unlocks the next stage; best score is kept", () => {
    let p = recordStageResult(EMPTY_STAGE_PROGRESS, 1, 0.6);
    expect(p.highestPassed).toBe(0);
    expect(isStageUnlocked(p, 2)).toBe(false);
    p = recordStageResult(p, 1, 0.8);
    expect(p.highestPassed).toBe(1);
    expect(isStageUnlocked(p, 2)).toBe(true);
    p = recordStageResult(p, 1, 0.5);
    expect(p.best["1"]).toBe(0.8);
    expect(QUIZ_STAGE_COUNT).toBe(150);
  });

  test("GET ?stage= serves the stage without answers", async () => {
    __resetRateLimitsForTests();
    const res = await GET(new Request("http://localhost/api/exam/individual/questions?stage=77"));
    const body = await res.json();
    expect(body.stage).toBe(77);
    expect(body.tier).toBe(3);
    expect(body.questions).toHaveLength(10);
    const raw = JSON.stringify(body);
    expect(raw).not.toContain("correctAnswer");
    expect(raw).not.toContain("explanation");
    expect(findQuizQuestion(body.questions[0].id)).toBeDefined();
  });
});
