"use client";
import ArLabel from "@/components/ArLabel";
import { useLocale, useTranslations } from "next-intl";

import { useEffect, useState } from "react";
import { Link, useRouter } from "@/i18n/navigation";
import { motion } from "framer-motion";
import { Sparkles, Trophy, Clock, HelpCircle, ArrowRight, Play, Award, Layers, CheckCircle2, Lock, Star } from "lucide-react";
import {
  EMPTY_STAGE_PROGRESS,
  LEVEL_BADGES,
  QUIZ_CATEGORIES,
  QUIZ_STAGE_COUNT,
  STAGES_PER_TIER,
  STAGE_PASS_RATIO,
  STAGE_PROGRESS_KEY,
  isStageUnlocked,
  tierOfStage,
  type QuestionCounts,
  type StageProgress,
} from "@/lib/church-quiz-levels";
import { useStoredState } from "@/lib/use-stored-state";

interface UserStats {
  totalScore: number;
  currentLevel: number;
  solvedCount: number;
  completedBadges: string[];
  highestStreak: number;
}

const DEFAULT_STATS: UserStats = {
  totalScore: 0,
  currentLevel: 1,
  solvedCount: 0,
  completedBadges: ["1"],
  highestStreak: 0,
};

const TIERS = [1, 2, 3, 4, 5] as const;
const ALL_CATEGORIES: string[] = QUIZ_CATEGORIES.map((c) => c.id);

export default function IndividualQuestionsHub() {
  const tx = useTranslations("ExamUi");
  const locale = useLocale();
  const router = useRouter();
  const [userStats] = useStoredState<UserStats>("church_quiz_user_profile", DEFAULT_STATS);
  const [progress] = useStoredState<StageProgress>(STAGE_PROGRESS_KEY, EMPTY_STAGE_PROGRESS);
  const nextStage = Math.min(QUIZ_STAGE_COUNT, progress.highestPassed + 1);
  const [openTier, setOpenTier] = useState<number | null>(null);
  const shownTier = openTier ?? tierOfStage(nextStage);

  // Free practice (any subjects, one difficulty).
  // Remembered, so Back from the exam finds the same choices.
  const [selectedCategories, setSelectedCategories] = useStoredState<string[]>("practice_categories", ALL_CATEGORIES);
  const [selectedLevel, setSelectedLevel] = useStoredState<number>("practice_level", 1);
  const [questionCounts, setQuestionCounts] = useState<QuestionCounts>({});

  useEffect(() => {
    fetch("/api/exam/individual/questions?counts=1")
      .then((r) => (r.ok ? r.json() : { counts: {} }))
      .then((d: { counts?: QuestionCounts }) => setQuestionCounts(d.counts || {}))
      .catch(() => setQuestionCounts({}));
  }, []);

  const toggleCategory = (catId: string) => {
    setSelectedCategories((prev) =>
      prev.includes(catId) ? (prev.length > 1 ? prev.filter((c) => c !== catId) : prev) : [...prev, catId],
    );
  };

  const startStage = (stage: number) => router.push(`/exam/individual-questions/exam-individual?stage=${stage}`);

  const startPractice = () => {
    const params = new URLSearchParams({
      level: String(selectedLevel),
      categories: selectedCategories.join(","),
      count: "10",
      time: "30",
    });
    router.push(`/exam/individual-questions/exam-individual?${params.toString()}`);
  };

  const currentBadge = LEVEL_BADGES.find((b) => b.level === tierOfStage(nextStage)) || LEVEL_BADGES[0];
  const percent = Math.round((progress.highestPassed / QUIZ_STAGE_COUNT) * 100);

  return (
    <div className="min-h-screen bg-background p-4 font-sans text-foreground sm:p-8">
      <div className="mx-auto max-w-7xl space-y-6">
        {/* Navigation: a real link (router.back() re-entered the finished exam: back-button loop) */}
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-border pb-4">
          <div className="flex items-center gap-4">
            <Link
              href="/exam"
              className="flex items-center gap-2 rounded-2xl border border-border bg-card px-4 py-3 text-xs font-bold text-foreground transition hover:bg-muted"
            >
              <ArrowRight size={16} className="ltr:rotate-180" />
              <span>{tx("backToQuizzes")}</span>
            </Link>
            <h1 className="flex items-center gap-3 text-xl font-black sm:text-2xl">
              <Trophy className="text-primary-readable" size={24} />
              {tx("orthodoxKnightSoloQuiz")}
            </h1>
          </div>
          <div className="flex items-center gap-3 text-xs font-black">
            <span className="flex items-center gap-2 rounded-2xl bg-primary px-4 py-2 text-primary-foreground">
              <Sparkles size={14} /> {tx("pointsN", { n: userStats.totalScore })}
            </span>
            <span className="hidden items-center gap-2 rounded-2xl border border-border bg-card px-4 py-2 sm:flex">
              {currentBadge.icon} {locale === "ar" ? currentBadge.nameAr : currentBadge.nameEn}
            </span>
          </div>
        </div>

        {/* Progress */}
        <motion.section
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          className="rounded-3xl border border-border bg-card p-6 shadow-lg"
          aria-labelledby="knight-progress"
        >
          <div className="flex flex-col items-center justify-between gap-6 md:flex-row">
            <div className="space-y-2 text-center md:text-start">
              <h2 id="knight-progress" className="text-2xl font-black">
                {tx("journey", { count: QUIZ_STAGE_COUNT })}
              </h2>
              <p className="max-w-xl text-sm leading-relaxed text-muted-foreground">
                {tx("journeyInfo", { stages: STAGES_PER_TIER, need: Math.round(STAGE_PASS_RATIO * 100) })}
              </p>
            </div>
            <div className="w-full max-w-xs space-y-2">
              <div className="flex justify-between text-xs font-bold text-muted-foreground">
                <span>{tx("stagesPassed", { count: progress.highestPassed })}</span>
                <span>{percent}%</span>
              </div>
              <div className="h-3 overflow-hidden rounded-full bg-muted" role="progressbar" aria-valuenow={percent} aria-valuemin={0} aria-valuemax={100} aria-label={tx("stageProgress")}>
                <div className="h-full rounded-full bg-primary transition-all" style={{ width: `${percent}%` }} />
              </div>
              <button
                type="button"
                onClick={() => startStage(nextStage)}
                className="flex w-full items-center justify-center gap-2 rounded-2xl bg-primary px-6 py-3 text-sm font-black text-primary-foreground shadow-md transition hover:opacity-90 active:scale-98"
                data-testid="continue-stage"
              >
                <Play size={16} /> {progress.highestPassed === 0 ? tx("startStageOne") : tx("continueStage", { n: nextStage })}
              </button>
            </div>
          </div>
        </motion.section>

        {/* Stage map */}
        <section className="space-y-3" aria-labelledby="stage-map">
          <h2 id="stage-map" className="flex items-center gap-2 text-lg font-black">
            <Star size={18} className="text-primary-readable" /> {tx("stageMap")}
          </h2>
          <div className="flex flex-wrap gap-2" role="tablist" aria-label={tx("ranks")}>
            {TIERS.map((tier) => {
              const badge = LEVEL_BADGES[tier - 1];
              const first = (tier - 1) * STAGES_PER_TIER + 1;
              const locked = !isStageUnlocked(progress, first);
              return (
                <button
                  key={tier}
                  type="button"
                  role="tab"
                  aria-selected={shownTier === tier}
                  onClick={() => setOpenTier(tier)}
                  className={`flex items-center gap-2 rounded-xl border px-3 py-2 text-xs font-bold transition ${
                    shownTier === tier ? "border-primary bg-primary text-primary-foreground" : "border-border bg-card hover:bg-muted"
                  }`}
                >
                  <span>{badge.icon}</span>
                  <span>{locale === "ar" ? badge.nameAr : badge.nameEn}</span>
                  {locked && <Lock size={12} aria-label={tx("locked")} />}
                </button>
              );
            })}
          </div>
          <div className="grid grid-cols-5 gap-2 sm:grid-cols-10" role="tabpanel">
            {Array.from({ length: STAGES_PER_TIER }, (_, i) => (shownTier - 1) * STAGES_PER_TIER + i + 1).map((stage) => {
              const unlocked = isStageUnlocked(progress, stage);
              const passed = stage <= progress.highestPassed;
              const best = progress.best[String(stage)];
              return (
                <button
                  key={stage}
                  type="button"
                  disabled={!unlocked}
                  onClick={() => startStage(stage)}
                  aria-label={`${tx("stageN", { n: stage })}${passed ? tx("passed") : unlocked ? "" : tx("locked2")}`}
                  className={`relative flex aspect-square flex-col items-center justify-center rounded-xl border text-sm font-black transition ${
                    passed
                      ? "border-primary bg-primary text-primary-foreground"
                      : unlocked
                        ? "border-primary bg-card text-foreground ring-2 ring-ring/40 hover:bg-muted"
                        : "cursor-not-allowed border-border bg-muted text-muted-foreground"
                  }`}
                >
                  {unlocked ? stage : <Lock size={14} aria-hidden />}
                  {best !== undefined && <span className="text-[10px] font-bold opacity-80">{Math.round(best * 100)}%</span>}
                </button>
              );
            })}
          </div>
        </section>

        {/* Free practice */}
        <section className="space-y-4 rounded-3xl border border-border bg-card p-6" aria-labelledby="practice">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 id="practice" className="flex items-center gap-2 text-lg font-black">
              <Layers size={18} className="text-primary-readable" /> {tx("freePractice")}
            </h2>
            <button
              type="button"
              onClick={() =>
                setSelectedCategories(selectedCategories.length === QUIZ_CATEGORIES.length ? ["coptic"] : QUIZ_CATEGORIES.map((c) => c.id))
              }
              className="min-h-8 px-1 text-xs font-bold text-primary-readable hover:underline"
            >
              {selectedCategories.length === QUIZ_CATEGORIES.length ? tx("clearSelection") : tx("selectAll")}
            </button>
          </div>

          <div className="flex flex-wrap gap-2" aria-label={tx("difficulty2")}>
            {LEVEL_BADGES.map((badge) => (
              <button
                key={badge.level}
                type="button"
                onClick={() => setSelectedLevel(badge.level)}
                aria-pressed={selectedLevel === badge.level}
                className={`flex items-center gap-1 rounded-xl border px-3 py-2 text-xs font-bold transition ${
                  selectedLevel === badge.level ? "border-primary bg-primary text-primary-foreground" : "border-border bg-background hover:bg-muted"
                }`}
              >
                <span>{badge.icon}</span> {(locale === "ar" ? badge.nameAr : badge.nameEn).split(" ")[0]} ({badge.level})
              </button>
            ))}
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {QUIZ_CATEGORIES.map((cat) => {
              const isChecked = selectedCategories.includes(cat.id);
              const qCount = questionCounts[`${selectedLevel}:${cat.id}`];
              return (
                <button
                  key={cat.id}
                  type="button"
                  aria-pressed={isChecked}
                  onClick={() => toggleCategory(cat.id)}
                  className={`flex items-start gap-3 rounded-2xl border p-3 text-start transition ${
                    isChecked ? "border-primary bg-background shadow-sm" : "border-border bg-muted opacity-75 hover:opacity-100"
                  }`}
                >
                  <span className="shrink-0 rounded-xl bg-muted p-3 text-2xl">{cat.icon}</span>
                  <span className="min-w-0 flex-1 space-y-1">
                    <span className="flex items-center justify-between">
                      <span className="truncate text-sm font-bold">{locale === "ar" ? cat.titleAr : cat.titleEn}</span>
                      {isChecked && <CheckCircle2 size={16} className="text-primary-readable" />}
                    </span>
                    <span className="line-clamp-2 block text-xs leading-relaxed text-muted-foreground"><ArLabel>{cat.description}</ArLabel></span>
                    {qCount !== undefined && <span className="block text-xs font-bold text-muted-foreground">{tx("questionsN", { count: qCount })}</span>}
                  </span>
                </button>
              );
            })}
          </div>

          <div className="flex flex-col items-center justify-between gap-4 border-t border-border pt-4 sm:flex-row">
            <div className="flex flex-wrap items-center gap-6 text-xs font-medium text-muted-foreground">
              <span className="flex items-center gap-2"><Clock size={15} /> {tx("aTimerForEveryQuestion")}</span>
              <span className="flex items-center gap-2"><Award size={15} /> {tx("pointsSavedOnYourDevice")}</span>
              <span className="flex items-center gap-2"><HelpCircle size={15} /> {tx("hintsAndAnExplanationAfterYou")}</span>
            </div>
            <button
              type="button"
              onClick={startPractice}
              disabled={selectedCategories.length === 0}
              className="flex w-full items-center justify-center gap-2 rounded-2xl bg-primary px-10 py-3 text-sm font-black text-primary-foreground shadow-md transition hover:opacity-90 active:scale-98 disabled:opacity-50 sm:w-auto"
            >
              <Play size={16} /> {tx("startPractice")}
            </button>
          </div>
        </section>
      </div>
    </div>
  );
}
