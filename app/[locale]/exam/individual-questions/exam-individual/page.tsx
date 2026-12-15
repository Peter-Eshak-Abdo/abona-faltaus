"use client";
import PageSkeleton from "@/components/loading/PageSkeleton";
import { ErrorState } from "@/components/shell/States";
import PageHeader from "@/components/shell/PageHeader";
import { PageShell } from "@/components/shell/PageShell";
import { clearRun, loadRun, saveRun, settledAnswers } from "@/lib/exam-run";
import { fetchWithTimeout } from "@/lib/fetch-timeout";
import { shareOrDownloadImage } from "@/lib/share";
import { useLocale, useTranslations } from "next-intl";

import { useEffect, useEffectEvent, useState, Suspense } from "react";
import { useSearchParams } from "next/navigation";
import { Link, useRouter } from "@/i18n/navigation";
import { useStoredState } from "@/lib/use-stored-state";
import { motion, AnimatePresence } from "framer-motion";
import confetti from "canvas-confetti";
import html2canvas from "html2canvas";
import {
  Trophy,
  Clock,
  HelpCircle,
  RotateCcw,
  CheckCircle2,
  XCircle,
  Share2,
  Zap,
  Flame
} from "lucide-react";
import {
  EMPTY_STAGE_PROGRESS,
  LEVEL_BADGES,
  QUIZ_CATEGORIES,
  QUIZ_STAGE_COUNT,
  STAGE_PASS_RATIO,
  STAGE_PROGRESS_KEY,
  recordStageResult,
  tierOfStage,
  type PublicQuizLevelQuestion,
  type StageProgress,
} from "@/lib/church-quiz-levels";

type Verdict = { isCorrect: boolean; correctAnswer: string; explanation: string; pending?: boolean };

/** Server grading; `null` when the server could not be reached (the answer stays pending). */
async function gradeOnServer(questionId: string, selectedAnswer: string): Promise<Verdict | null> {
  try {
    const res = await fetchWithTimeout("/api/exam/individual/verify", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ questionId, selectedAnswer }),
    });
    if (!res.ok) return null;
    const data = await res.json();
    return { isCorrect: !!data.isCorrect, correctAnswer: String(data.correctAnswer ?? ""), explanation: String(data.explanation ?? "") };
  } catch {
    return null;
  }
}

const NO_PROFILE: { userName?: string } = {};

type SavedRun = {
  questions: PublicQuizLevelQuestion[];
  currentIdx: number;
  selectedAnswers: Record<string, string>;
  verifiedAnswers: Record<string, Verdict>;
  score: number;
  streak: number;
  maxStreak: number;
  timeLeft: number;
};

function IndividualQuizArena({ runKey, onRestart }: { runKey: string; onRestart: () => void }) {
  const tx = useTranslations("ExamUi");
  const locale = useLocale();
  const searchParams = useSearchParams()!;
  const router = useRouter();
  const stageRaw = Number(searchParams.get("stage"));
  const stage = Number.isInteger(stageRaw) && stageRaw >= 1 && stageRaw <= QUIZ_STAGE_COUNT ? stageRaw : null;

  const levelParam = stage ? tierOfStage(stage) : Number(searchParams.get("level") || 1);
  const categoriesKey = searchParams.get("categories") || "coptic,hymns,history,bible,dogma,rites";
  const countParam = Number(searchParams.get("count") || 10);
  const timeLimitParam = Number(searchParams.get("time") || 30);

  const [questions, setQuestions] = useState<PublicQuizLevelQuestion[]>([]);
  const [loadError, setLoadError] = useState(false);
  const [currentIdx, setCurrentIdx] = useState(0);
  const [selectedAnswers, setSelectedAnswers] = useState<Record<string, string>>({});
  const [showExplanation, setShowExplanation] = useState(false);
  const [showMysteryHint, setShowMysteryHint] = useState(false);
  const [score, setScore] = useState(0);
  const [streak, setStreak] = useState(0);
  const [maxStreak, setMaxStreak] = useState(0);
  const [isFinished, setIsFinished] = useState(false);
  const [timeLeft, setTimeLeft] = useState(timeLimitParam);
  const [timerRunning, setTimerRunning] = useState(true);
  const [verifiedAnswers, setVerifiedAnswers] = useState<Record<string, Verdict>>({});

  // Load questions matching level and categories. The server picks & shuffles them and never sends
  // the answers (they are revealed per question by /api/exam/individual/verify).
  useEffect(() => {
    let cancelled = false;
    // Back/Forward or a reload in the middle of an exam: continue it instead of drawing new questions.
    const saved = loadRun<SavedRun>(runKey);
    if (saved?.questions?.length) {
      void Promise.resolve().then(() => {
        if (cancelled) return;
        const answers = settledAnswers(saved.selectedAnswers, saved.verifiedAnswers);
        const answered = !!answers[saved.questions[saved.currentIdx]?.id];
        setQuestions(saved.questions);
        setCurrentIdx(saved.currentIdx);
        setSelectedAnswers(answers);
        setVerifiedAnswers(saved.verifiedAnswers);
        setScore(saved.score);
        setStreak(saved.streak);
        setMaxStreak(saved.maxStreak);
        setTimeLeft(answered ? saved.timeLeft : Math.max(1, saved.timeLeft));
        setShowExplanation(answered);
        setTimerRunning(!answered);
      });
      return () => {
        cancelled = true;
      };
    }
    const qs = stage
      ? new URLSearchParams({ stage: String(stage) })
      : new URLSearchParams({ level: String(levelParam), categories: categoriesKey, count: String(countParam) });
    fetch(`/api/exam/individual/questions?${qs}`, { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error(String(r.status)))))
      .then((data: { questions: PublicQuizLevelQuestion[] }) => {
        if (cancelled) return;
        setQuestions(data.questions || []);
        setLoadError(false);
        setTimeLeft(timeLimitParam);
        setTimerRunning(true);
      })
      .catch(() => {
        if (!cancelled) setLoadError(true);
      });
    return () => {
      cancelled = true;
    };
  }, [runKey, stage, levelParam, categoriesKey, countParam, timeLimitParam]);

  // User name saved in the quiz profile (if any)
  const [savedProfile] = useStoredState<{ userName?: string }>("church_quiz_user_profile", NO_PROFILE);
  const userName = savedProfile.userName ?? "";

  const currentQuestion = questions[currentIdx];

  const handleTimeOut = useEffectEvent(() => {
    if (!currentQuestion) return;
    if (!selectedAnswers[currentQuestion.id]) {
      setSelectedAnswers((prev) => ({ ...prev, [currentQuestion.id]: "__TIMEOUT__" }));
      setShowExplanation(true);
      setStreak(0);
    }
  });
  const readTimeLeft = useEffectEvent(() => timeLeft);

  // Timer countdown: one interval per question/run (not re-created every tick), and the timeout
  // side effects run outside the state updater (updaters must stay pure; StrictMode calls them twice).
  useEffect(() => {
    if (!timerRunning || isFinished || !currentQuestion) return;
    let left = readTimeLeft();
    if (left <= 0) return;

    const timer = setInterval(() => {
      left -= 1;
      setTimeLeft(Math.max(0, left));
      if (left <= 0) {
        clearInterval(timer);
        handleTimeOut();
      }
    }, 1000);

    return () => clearInterval(timer);
  }, [timerRunning, isFinished, currentQuestion]);

  const [stageResult, setStageResult] = useState<{ correct: number; total: number; passed: boolean } | null>(null);

  useEffect(() => {
    if (questions.length === 0) return;
    if (isFinished) clearRun(runKey);
    else saveRun(runKey, { questions, currentIdx, selectedAnswers, verifiedAnswers, score, streak, maxStreak, timeLeft } satisfies SavedRun);
  }, [runKey, isFinished, questions, currentIdx, selectedAnswers, verifiedAnswers, score, streak, maxStreak, timeLeft]);

  const handleSelectAnswer = async (option: string) => {
    if (selectedAnswers[currentQuestion?.id]) return; // already answered

    setSelectedAnswers((prev) => ({ ...prev, [currentQuestion.id]: option }));
    setTimerRunning(false);

    // Answers are graded only on the server. Offline, the answer is kept as "pending" and graded when
    // the connection returns (it is neither shown as wrong nor counted until then).
    const verdict = await gradeOnServer(currentQuestion.id, option);
    const isCorrect = !!verdict?.isCorrect;
    setVerifiedAnswers((prev) => ({
      ...prev,
      [currentQuestion.id]: verdict ?? {
        isCorrect: false,
        correctAnswer: "",
        explanation: tx("youAreOfflineYourAnswerIs"),
        pending: true,
      },
    }));

    setShowExplanation(true);

    if (!verdict) return; // pending: no streak / points yet
    if (isCorrect) {
      const addedPoints = currentQuestion.points + (streak >= 3 ? 10 : 0);
      setScore((prev) => prev + addedPoints);
      const newStreak = streak + 1;
      setStreak(newStreak);
      if (newStreak > maxStreak) setMaxStreak(newStreak);

      confetti({
        particleCount: 35,
        spread: 60,
        origin: { y: 0.7 },
      });
    } else {
      setStreak(0);
    }
  };

  const handleNextQuestion = () => {
    setShowExplanation(false);
    setShowMysteryHint(false);

    if (currentIdx + 1 < questions.length) {
      setCurrentIdx((prev) => prev + 1);
      setTimeLeft(timeLimitParam);
      setTimerRunning(true);
    } else {
      finishGame();
    }
  };

  const finishGame = () => {
    setIsFinished(true);
    setTimerRunning(false);

    if (stage) {
      const graded = Object.values(verifiedAnswers).filter((v) => !v.pending);
      const correct = graded.filter((v) => v.isCorrect).length;
      const ratio = questions.length ? correct / questions.length : 0;
      setStageResult({ correct, total: questions.length, passed: ratio >= STAGE_PASS_RATIO });
      try {
        const raw = localStorage.getItem(STAGE_PROGRESS_KEY);
        const current: StageProgress = raw ? { ...EMPTY_STAGE_PROGRESS, ...JSON.parse(raw) } : EMPTY_STAGE_PROGRESS;
        localStorage.setItem(STAGE_PROGRESS_KEY, JSON.stringify(recordStageResult(current, stage, ratio)));
        window.dispatchEvent(new StorageEvent("storage", { key: STAGE_PROGRESS_KEY }));
      } catch {
        // storage unavailable: the result is still shown
      }
    }

    // Save Score & Progression to LocalStorage
    try {
      const existing = localStorage.getItem("church_quiz_user_profile");
      const stats = existing
        ? JSON.parse(existing)
        : {
            totalScore: 0,
            currentLevel: 1,
            solvedCount: 0,
            completedBadges: ["1"],
            highestStreak: 0,
            userName: userName || tx("orthodoxKnight"),
          };

      stats.totalScore = (stats.totalScore || 0) + score;
      stats.solvedCount = (stats.solvedCount || 0) + questions.length;
      if (maxStreak > (stats.highestStreak || 0)) stats.highestStreak = maxStreak;

      // Check level upgrades
      LEVEL_BADGES.forEach((b) => {
        if (stats.totalScore >= b.minScore && !stats.completedBadges.includes(String(b.level))) {
          stats.completedBadges.push(String(b.level));
          stats.currentLevel = Math.max(stats.currentLevel, b.level);
        }
      });

      if (userName) stats.userName = userName;

      localStorage.setItem("church_quiz_user_profile", JSON.stringify(stats));
    } catch {
      // storage unavailable or corrupted profile: the result is still shown
    }

    confetti({
      particleCount: 120,
      spread: 90,
      origin: { y: 0.5 },
    });
  };

  // Pending (offline) answers are graded as soon as the connection is back.
  const gradePending = useEffectEvent(async () => {
    const pending = Object.entries(verifiedAnswers).filter(([, v]) => v.pending);
    if (pending.length === 0 || !navigator.onLine) return;
    for (const [id] of pending) {
      const option = selectedAnswers[id];
      const verdict = option ? await gradeOnServer(id, option) : null;
      if (!verdict) return; // still offline
      setVerifiedAnswers((prev) => ({ ...prev, [id]: verdict }));
      const q = questions.find((x) => x.id === id);
      if (verdict.isCorrect && q) setScore((prev) => prev + q.points);
    }
  });
  useEffect(() => {
    const onOnline = () => void gradePending();
    window.addEventListener("online", onOnline);
    return () => window.removeEventListener("online", onOnline);
  }, []);

  const goToStage = (next: number) => {
    if (next === stage) return onRestart(); // same address: start over in place
    // replace: "back" from the new stage returns to the hub, never into a finished exam.
    router.replace(`/exam/individual-questions/exam-individual?stage=${next}`);
  };

  const handleShare = async () => {
    const el = document.getElementById("quiz-result-card");
    if (!el) return;

    try {
      const canvas = await html2canvas(el, {
        scale: 2,
        useCORS: true,
        backgroundColor: getComputedStyle(document.documentElement).getPropertyValue("--card").trim() || "#ffffff",
        onclone: (clonedDoc) => {
          const target = clonedDoc.getElementById("quiz-result-card");
          if (target) {
            target.querySelectorAll<HTMLElement>("*").forEach((node) => {
              const style = window.getComputedStyle(node);
              if (style.color?.includes("lab") || style.backgroundColor?.includes("lab")) {
                node.style.color = "#ffffff";
                node.style.backgroundColor = "transparent";
              }
            });
          }
        },
      });
      await shareOrDownloadImage(canvas, "church-quiz-score.png", { title: tx("shareTitle"), text: tx("shareText", { score, level: String(levelParam) }) });
    } catch {
      // sharing cancelled or unsupported
    }
  };

  if (questions.length === 0) {
    const title = tx("orthodoxKnightQuizAbounaFaltaous");
    if (!loadError) return <PageSkeleton variant="question" width="md" title={title} />;
    return (
      <>
        <PageHeader title={title} width="md" backHref="/exam/individual-questions" backToParent />
        <PageShell width="md">
          <ErrorState title={tx("theQuestionsCouldNotBeLoaded")} onRetry={() => window.location.reload()} />
        </PageShell>
      </>
    );
  }

  const categoryMeta = QUIZ_CATEGORIES.find((c) => c.id === currentQuestion?.category);
  const currentBadge = LEVEL_BADGES.find((b) => b.level === levelParam) || LEVEL_BADGES[0];

  return (
    <>
      <PageHeader
        title={tx("orthodoxKnightQuizAbounaFaltaous")}
        width="md"
        backHref="/exam/individual-questions"
        backToParent
        actions={
          <span className="flex min-h-9 items-center gap-1 rounded-full bg-primary/10 px-3 text-sm font-bold text-primary-readable">
            <Zap aria-hidden className="size-4" /> {tx("pointsN", { n: score })}
          </span>
        }
      >
        {streak >= 2 && (
          <motion.p initial={{ scale: 0.8 }} animate={{ scale: 1 }} className="flex items-center gap-1 text-sm font-bold text-primary-readable">
            <Flame aria-hidden className="size-4" /> {tx("streakN", { n: streak })}
          </motion.p>
        )}
        {/* Progress & Timer Bar */}
        {!isFinished && (
          <div className="space-y-2">
            <div className="flex items-center justify-between text-xs sm:text-sm text-muted-foreground">
              <span className="font-bold">
                {tx("questionOf", { n: currentIdx + 1, total: questions.length })}
              </span>
              <span className="flex items-center gap-2 font-mono text-primary-readable font-bold">
                <Clock size={14} /> {tx("secondsN", { n: timeLeft })}
              </span>
            </div>

            <div className="w-full h-2 bg-muted rounded-full overflow-hidden">
              <motion.div
                className="h-full bg-primary"
                style={{ width: `${((currentIdx + 1) / questions.length) * 100}%` }}
              />
            </div>
          </div>
        )}
      </PageHeader>

      <PageShell width="md">
        <AnimatePresence mode="wait">
          {!isFinished ? (
            <motion.div
              key={currentQuestion.id}
              initial={{ opacity: 0, y: 15 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -15 }}
              className="bg-card border border-border rounded-2xl p-4 sm:p-6 shadow-sm space-y-4"
            >
              {/* Category & Badge Header */}
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <div className="flex items-center gap-2">
                  <span className="text-xl p-2 rounded-xl bg-muted border border-border">
                    {categoryMeta?.icon}
                  </span>
                  <div>
                    <h3 className={`text-xs sm:text-sm font-black ${categoryMeta?.color}`}>
                      {locale === "ar" ? categoryMeta?.titleAr : categoryMeta?.titleEn}
                    </h3>
                    <span className="text-xs text-muted-foreground">
                      {tx("level")} {currentQuestion.level} ({locale === "ar" ? currentBadge.nameAr : currentBadge.nameEn})
                    </span>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  {currentQuestion.mysteryHint && !showMysteryHint && !showExplanation && (
                    <button
                      onClick={() => setShowMysteryHint(true)}
                      className="px-2 py-2 rounded-xl bg-secondary border border-border text-secondary-foreground text-xs font-bold hover:bg-muted transition flex items-center gap-2"
                    >
                      <HelpCircle size={14} />
                      <span>{tx("showHint")}</span>
                    </button>
                  )}
                  <span className="px-2 py-2 rounded-lg bg-muted text-xs font-bold text-primary-readable">
                    +{tx("pointsN", { n: currentQuestion.points })}
                  </span>
                </div>
              </div>

              {/* Mystery Hint Box */}
              {showMysteryHint && (
                <motion.div
                  initial={{ opacity: 0, height: 0 }}
                  animate={{ opacity: 1, height: "auto" }}
                  className="p-2 rounded-2xl bg-secondary border border-border text-secondary-foreground text-xs sm:text-sm leading-relaxed"
                >
                  <span className="font-black ms-0 me-2">{tx("hint")}</span>
                  <span lang="ar" dir="rtl">{currentQuestion.mysteryHint}</span>
                </motion.div>
              )}

              {/* Question Text */}
              <h2 className="text-base sm:text-xl font-black text-foreground leading-relaxed text-start">
                <span lang="ar" dir="rtl">{currentQuestion.question}</span>
              </h2>

              {/* Options Grid */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-2">
                {currentQuestion.options.map((option, idx) => {
                  const isSelected = selectedAnswers[currentQuestion.id] === option;
                  const verified = verifiedAnswers[currentQuestion.id];
                  const hasAnswered = !!selectedAnswers[currentQuestion.id];
                  const isCorrect = !!verified && verified.correctAnswer === option;

                  let btnStyle = "bg-background hover:bg-muted border-border text-foreground";
                  if (hasAnswered) {
                    if (isCorrect) {
                      btnStyle = "bg-success/10 border-success text-success";
                    } else if (isSelected) {
                      btnStyle = "bg-danger/10 border-danger text-danger";
                    } else {
                      btnStyle = "opacity-50 bg-muted border-border text-muted-foreground";
                    }
                  }

                  return (
                    <button
                      key={idx}
                      data-testid="answer-option"
                      onClick={() => handleSelectAnswer(option)}
                      disabled={hasAnswered}
                      className={`p-3 sm:p-4 rounded-2xl border-2 text-start transition-colors font-bold text-base flex items-center justify-between gap-3 min-h-14 ${btnStyle}`}
                    >
                      <span lang="ar" dir="rtl" className="flex-1 leading-relaxed">{option}</span>
                      {hasAnswered && isCorrect && (
                        <CheckCircle2 size={18} className="text-success shrink-0" />
                      )}
                      {hasAnswered && isSelected && !isCorrect && (
                        <XCircle size={18} className="text-danger shrink-0" />
                      )}
                    </button>
                  );
                })}
              </div>

              {/* Screen readers hear the verdict as soon as the server has graded the answer. */}
              <p className="sr-only" role="status" aria-live="polite" aria-atomic="true">
                {showExplanation && verifiedAnswers[currentQuestion.id]
                  ? verifiedAnswers[currentQuestion.id].pending
                    ? tx("yourAnswerIsSavedAndWill")
                    : verifiedAnswers[currentQuestion.id].isCorrect
                      ? tx("correct")
                      : tx("wrongAnswer", { answer: String(verifiedAnswers[currentQuestion.id].correctAnswer ?? "") })
                  : ""}
              </p>

              {/* Explanation & Next Step */}
              {showExplanation && (
                <motion.div
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  className="p-2 sm:p-4 rounded-2xl bg-muted border border-border space-y-2"
                >
                  <div className="text-xs sm:text-sm text-muted-foreground leading-relaxed">
                    <span className="font-black text-primary-readable me-2">{tx("explanation")}</span>
                    {verifiedAnswers[currentQuestion.id]?.explanation || tx("blessedAndCorrect")}
                  </div>

                  <button
                    onClick={handleNextQuestion}
                    className="w-full py-2 bg-primary hover:opacity-90 text-primary-foreground font-black text-sm rounded-xl shadow-lg transition flex items-center justify-center gap-2 min-h-[46px]"
                  >
                    <span>
                      {currentIdx + 1 < questions.length ? tx("nextQuestion") : tx("showFinalResult")}
                    </span>
                  </button>
                </motion.div>
              )}
            </motion.div>
          ) : (
            /* Results & Score Card */
            <motion.div
              id="quiz-result-card"
              initial={{ scale: 0.9, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              className="bg-card border border-border rounded-2xl p-4 sm:p-6 text-center space-y-2 shadow-sm"
            >
              <div className="size-20 rounded-full bg-primary text-primary-foreground flex items-center justify-center mx-auto text-3xl shadow-sm">
                <Trophy size={32} />
              </div>

              <div className="space-y-2">
                <h2 className="text-2xl sm:text-3xl font-black text-foreground">
                  {stageResult
                    ? stageResult.passed
                      ? tx("stagePassed", { n: String(stage) })
                      : tx("stageFailed", { n: String(stage) })
                    : tx("wellDoneYouFinishedTheChallenge")}
                </h2>
                <p className="text-xs sm:text-sm text-muted-foreground">
                  {stageResult
                    ? tx("stageScore", { correct: stageResult.correct, total: stageResult.total, need: Math.round(STAGE_PASS_RATIO * 100) })
                    : tx("yourPointsAreSavedToRaise")}
                </p>
                {Object.values(verifiedAnswers).some((v) => v.pending) && (
                  <p className="text-xs font-bold text-muted-foreground">{tx("someAnswersAreWaitingForA")}</p>
                )}
              </div>

              {/* Stats Box */}
              <div className="grid grid-cols-3 gap-2 max-w-lg mx-auto py-4">
                <div className="p-3 rounded-2xl bg-muted border border-border">
                  <span className="text-xs text-muted-foreground block">{tx("totalPoints")}</span>
                  <span className="text-lg sm:text-xl font-black text-primary-readable">+{score}</span>
                </div>
                <div className="p-3 rounded-2xl bg-muted border border-border">
                  <span className="text-xs text-muted-foreground block">{tx("bestStreak")}</span>
                  <span className="text-lg sm:text-xl font-black text-primary-readable">x{maxStreak}</span>
                </div>
                <div className="p-3 rounded-2xl bg-muted border border-border">
                  <span className="text-xs text-muted-foreground block">{tx("level")}</span>
                  <span className="text-lg sm:text-xl font-black text-primary-readable">
                    {currentBadge.icon} {(locale === "ar" ? currentBadge.nameAr : currentBadge.nameEn).split(" ")[0]}
                  </span>
                </div>
              </div>

              {/* Action Buttons */}
              <div className="flex flex-col sm:flex-row items-center justify-center gap-4 pt-2">
                <button
                  onClick={handleShare}
                  className="w-full sm:w-auto min-h-11 px-6 rounded-xl bg-secondary hover:bg-muted text-secondary-foreground border border-border font-bold text-sm flex items-center justify-center gap-2"
                >
                  <Share2 size={15} />
                  <span>{tx("shareResult")}</span>
                </button>
                {stage && stageResult?.passed && stage < QUIZ_STAGE_COUNT && (
                  <button
                    type="button"
                    onClick={() => goToStage(stage + 1)}
                    className="w-full sm:w-auto min-h-11 px-6 rounded-xl bg-primary text-primary-foreground font-bold text-sm flex items-center justify-center gap-2 hover:opacity-90"
                  >
                    <span>{tx("nextStage", { n: stage + 1 })}</span>
                  </button>
                )}
                {stage && !stageResult?.passed && (
                  <button
                    type="button"
                    onClick={() => goToStage(stage)}
                    className="w-full sm:w-auto min-h-11 px-6 rounded-xl bg-primary text-primary-foreground font-bold text-sm flex items-center justify-center gap-2 hover:opacity-90"
                  >
                    <RotateCcw size={15} />
                    <span>{tx("tryAgain")}</span>
                  </button>
                )}
                <Link
                  href="/exam/individual-questions"
                  replace
                  className="w-full sm:w-auto min-h-11 px-6 rounded-xl border border-border bg-card text-foreground font-bold text-sm flex items-center justify-center gap-2 hover:bg-muted"
                >
                  <span>{tx("stageMap")}</span>
                </Link>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </PageShell>
    </>
  );
}

export default function ExamIndividualPage() {
  return (
    <Suspense
      fallback={<PageSkeleton variant="question" width="md" />}
    >
      <ArenaForParams />
    </Suspense>
  );
}

/** A new stage (or retry) remounts the arena so no state leaks from the previous run. */
function ArenaForParams() {
  const runKey = useSearchParams()!.toString();
  const [run, setRun] = useState(0);
  return <IndividualQuizArena key={`${runKey}#${run}`} runKey={runKey} onRestart={() => setRun((n) => n + 1)} />;
}
