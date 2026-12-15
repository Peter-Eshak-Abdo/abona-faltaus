"use client";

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
  ArrowRight,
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
    const res = await fetch("/api/exam/individual/verify", {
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

function IndividualQuizArena() {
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

  // Load questions matching level and categories. The server picks & shuffles them and never sends
  // the answers (they are revealed per question by /api/exam/individual/verify).
  useEffect(() => {
    let cancelled = false;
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
  }, [stage, levelParam, categoriesKey, countParam, timeLimitParam]);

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

  const [verifiedAnswers, setVerifiedAnswers] = useState<Record<string, Verdict>>({});
  const [stageResult, setStageResult] = useState<{ correct: number; total: number; passed: boolean } | null>(null);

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
        explanation: "لا يوجد اتصال الآن: حُفظت إجابتك وستُصحَّح تلقائياً عند عودة الاتصال.",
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
            userName: userName || "فارس أرثوذكسي",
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
      if (navigator.share) {
        canvas.toBlob((blob) => {
          if (!blob) return;
          const file = new File([blob], "church-quiz-score.png", { type: "image/png" });
          navigator.share({
            title: `نتيجة مسابقة الفارس الأرثوذكسي ✝️`,
            text: `حققت ${score} نقطة في المستوى ${levelParam}! جرب واختبر معلوماتك الكنسية الآن.`,
            files: [file],
          });
        });
      }
    } catch {
      // sharing cancelled or unsupported
    }
  };

  if (questions.length === 0) {
    return (
      <div className="min-h-screen bg-background text-foreground flex items-center justify-center p-8">
        <div className="text-center space-y-8">
          {loadError ? (
            <>
              <p className="text-lg font-bold">تعذر تحميل الأسئلة. تأكد من اتصالك بالإنترنت ثم أعد المحاولة.</p>
              <button onClick={() => window.location.reload()} className="px-4 py-2 rounded-xl bg-primary text-primary-foreground font-bold">
                إعادة المحاولة
              </button>
            </>
          ) : (
            <>
              <div className="animate-spin text-primary-readable mx-auto text-3xl">⏳</div>
              <p className="text-lg font-bold">جاري تحميل ميدان المسابقة...</p>
            </>
          )}
        </div>
      </div>
    );
  }

  const categoryMeta = QUIZ_CATEGORIES.find((c) => c.id === currentQuestion?.category);
  const currentBadge = LEVEL_BADGES.find((b) => b.level === levelParam) || LEVEL_BADGES[0];

  return (
    <div className="min-h-[100dvh] bg-background text-foreground p-2 sm:p-4 font-sans flex flex-col justify-between" dir="rtl">
      {/* Top HUD Bar */}
      <div className="max-w-4xl mx-auto w-full space-y-2">
        <div className="flex items-center justify-between border-b border-border pb-2">
          <Link
            href="/exam/individual-questions"
            replace
            className="text-xs sm:text-sm font-bold text-muted-foreground hover:text-foreground flex items-center gap-2 p-1 rounded-lg transition"
          >
            <ArrowRight size={16} />
            <span>إنهاء / خروج</span>
          </Link>

          <div className="flex items-center gap-2">
            {streak >= 2 && (
              <motion.div
                initial={{ scale: 0.8 }}
                animate={{ scale: 1 }}
                className="flex items-center gap-1 px-2 py-1 rounded-full bg-secondary text-secondary-foreground border border-border text-xs font-black"
              >
                <Flame size={14} className="animate-bounce" />
                <span>سلسلة x{streak}</span>
              </motion.div>
            )}

            <div className="flex items-center gap-2 px-2 py-1 rounded-xl bg-primary text-primary-foreground text-xs sm:text-sm font-black">
              <Zap size={15} />
              <span>{score} نقطة</span>
            </div>
          </div>
        </div>

        {/* Progress & Timer Bar */}
        {!isFinished && (
          <div className="space-y-2">
            <div className="flex items-center justify-between text-xs sm:text-sm text-muted-foreground">
              <span className="font-bold">
                السؤال {currentIdx + 1} من {questions.length}
              </span>
              <span className="flex items-center gap-2 font-mono text-primary-readable font-bold">
                <Clock size={14} /> {timeLeft} ثانية
              </span>
            </div>

            <div className="w-full h-8 bg-muted rounded-full overflow-hidden">
              <motion.div
                className="h-full bg-primary"
                style={{ width: `${((currentIdx + 1) / questions.length) * 100}%` }}
              />
            </div>
          </div>
        )}
      </div>

      {/* Main Question / Result Area */}
      <div data-page-main className="max-w-4xl mx-auto w-full my-auto py-2 sm:py-4">
        <AnimatePresence mode="wait">
          {!isFinished ? (
            <motion.div
              key={currentQuestion.id}
              initial={{ opacity: 0, y: 15 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -15 }}
              className="bg-card border border-border rounded-3xl p-2 sm:p-4 shadow-2xl space-y-4 backdrop-blur-md"
            >
              {/* Category & Badge Header */}
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <div className="flex items-center gap-2">
                  <span className="text-xl p-2 rounded-xl bg-muted border border-border">
                    {categoryMeta?.icon}
                  </span>
                  <div>
                    <h3 className={`text-xs sm:text-sm font-black ${categoryMeta?.color}`}>
                      {categoryMeta?.titleAr}
                    </h3>
                    <span className="text-[11px] text-muted-foreground">
                      المستوى {currentQuestion.level} ({currentBadge.nameAr})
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
                      <span>كشف التلميح 🔮</span>
                    </button>
                  )}
                  <span className="px-2 py-2 rounded-lg bg-muted text-xs font-bold text-primary-readable">
                    +{currentQuestion.points} نقطة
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
                  <span className="font-black ms-0 me-2">🔮 التلميح الكنسي:</span>
                  {currentQuestion.mysteryHint}
                </motion.div>
              )}

              {/* Question Text */}
              <h2 className="text-base sm:text-xl font-black text-foreground leading-relaxed text-start">
                {currentQuestion.question}
              </h2>

              {/* Options Grid */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-1 sm:gap-2 pt-2">
                {currentQuestion.options.map((option, idx) => {
                  const isSelected = selectedAnswers[currentQuestion.id] === option;
                  const verified = verifiedAnswers[currentQuestion.id];
                  const hasAnswered = !!selectedAnswers[currentQuestion.id];
                  const isCorrect = !!verified && verified.correctAnswer === option;

                  let btnStyle = "bg-background hover:bg-muted border-border text-foreground";
                  if (hasAnswered) {
                    if (isCorrect) {
                      btnStyle = "bg-emerald-100 border-emerald-600 text-emerald-900 dark:bg-emerald-950 dark:text-emerald-100";
                    } else if (isSelected) {
                      btnStyle = "bg-rose-100 border-rose-600 text-rose-900 dark:bg-rose-950 dark:text-rose-100";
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
                      className={`p-2 sm:p-4 rounded-2xl border-2 text-start transition-all font-bold text-xs sm:text-sm flex items-center justify-between gap-8 min-h-[52px] ${btnStyle}`}
                    >
                      <span className="flex-1 leading-relaxed">{option}</span>
                      {hasAnswered && isCorrect && (
                        <CheckCircle2 size={18} className="text-emerald-700 dark:text-emerald-300 shrink-0" />
                      )}
                      {hasAnswered && isSelected && !isCorrect && (
                        <XCircle size={18} className="text-rose-700 dark:text-rose-300 shrink-0" />
                      )}
                    </button>
                  );
                })}
              </div>

              {/* Screen readers hear the verdict as soon as the server has graded the answer. */}
              <p className="sr-only" role="status" aria-live="polite" aria-atomic="true">
                {showExplanation && verifiedAnswers[currentQuestion.id]
                  ? verifiedAnswers[currentQuestion.id].pending
                    ? "حُفظت إجابتك وستُصحَّح عند عودة الاتصال."
                    : verifiedAnswers[currentQuestion.id].isCorrect
                      ? "إجابة صحيحة."
                      : `إجابة خاطئة. الإجابة الصحيحة: ${verifiedAnswers[currentQuestion.id].correctAnswer}`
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
                    <span className="font-black text-primary-readable me-2">💡 الشرح الكنسي:</span>
                    {verifiedAnswers[currentQuestion.id]?.explanation || "إجابة مباركة وسليمة!"}
                  </div>

                  <button
                    onClick={handleNextQuestion}
                    className="w-full py-2 bg-primary hover:opacity-90 text-primary-foreground font-black text-sm rounded-xl shadow-lg transition active:scale-98 flex items-center justify-center gap-2 min-h-[46px]"
                  >
                    <span>
                      {currentIdx + 1 < questions.length ? "السؤال التالي ⬅️" : "عرض النتيجة النهائية 🏆"}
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
              className="bg-card border border-border rounded-3xl p-2 sm:p-4 text-center space-y-2 shadow-2xl"
            >
              <div className="w-64 h-64 rounded-full bg-primary text-primary-foreground flex items-center justify-center mx-auto text-3xl shadow-lg shadow-amber-500/20">
                <Trophy size={32} />
              </div>

              <div className="space-y-2">
                <h2 className="text-2xl sm:text-3xl font-black text-foreground">
                  {stageResult
                    ? stageResult.passed
                      ? `أحسنت! اجتزت المرحلة ${stage}`
                      : `لم تجتز المرحلة ${stage} بعد`
                    : "مبروك يا بطل! أنهيت التحدي بنجاح"}
                </h2>
                <p className="text-xs sm:text-sm text-muted-foreground">
                  {stageResult
                    ? `إجاباتك الصحيحة: ${stageResult.correct} من ${stageResult.total} — المطلوب ${Math.round(STAGE_PASS_RATIO * 100)}% لفتح المرحلة التالية.`
                    : "تم حفظ النقاط في ملفك الشخصي لترقية رتبتك الكنسية!"}
                </p>
                {Object.values(verifiedAnswers).some((v) => v.pending) && (
                  <p className="text-xs font-bold text-muted-foreground">بعض الإجابات تنتظر الاتصال لتصحيحها.</p>
                )}
              </div>

              {/* Stats Box */}
              <div className="grid grid-cols-3 gap-4 max-w-lg mx-auto py-4">
                <div className="p-4 rounded-2xl bg-muted border border-border">
                  <span className="text-xs text-muted-foreground block">مجموع النقاط</span>
                  <span className="text-lg sm:text-xl font-black text-primary-readable">+{score}</span>
                </div>
                <div className="p-4 rounded-2xl bg-muted border border-border">
                  <span className="text-xs text-muted-foreground block">أعلى سلسلة</span>
                  <span className="text-lg sm:text-xl font-black text-primary-readable">x{maxStreak}</span>
                </div>
                <div className="p-4 rounded-2xl bg-muted border border-border">
                  <span className="text-xs text-muted-foreground block">المستوى</span>
                  <span className="text-lg sm:text-xl font-black text-primary-readable">
                    {currentBadge.icon} {currentBadge.nameAr.split(" ")[0]}
                  </span>
                </div>
              </div>

              {/* Action Buttons */}
              <div className="flex flex-col sm:flex-row items-center justify-center gap-4 pt-4">
                <button
                  onClick={handleShare}
                  className="w-full sm:w-auto px-8 py-4 rounded-xl bg-secondary hover:bg-muted text-secondary-foreground border border-border font-bold text-xs flex items-center justify-center gap-2 shadow-md"
                >
                  <Share2 size={15} />
                  <span>مشاركة النتيجة 📲</span>
                </button>
                {stage && stageResult?.passed && stage < QUIZ_STAGE_COUNT && (
                  <button
                    type="button"
                    onClick={() => goToStage(stage + 1)}
                    className="w-full sm:w-auto px-12 py-4 rounded-xl bg-primary text-primary-foreground font-black text-xs flex items-center justify-center gap-2 shadow-md hover:opacity-90"
                  >
                    <span>المرحلة التالية ({stage + 1}) ⬅️</span>
                  </button>
                )}
                {stage && !stageResult?.passed && (
                  <button
                    type="button"
                    onClick={() => goToStage(stage)}
                    className="w-full sm:w-auto px-12 py-4 rounded-xl bg-primary text-primary-foreground font-black text-xs flex items-center justify-center gap-2 shadow-md hover:opacity-90"
                  >
                    <RotateCcw size={15} />
                    <span>أعد المحاولة</span>
                  </button>
                )}
                <Link
                  href="/exam/individual-questions"
                  replace
                  className="w-full sm:w-auto px-12 py-4 rounded-xl border border-border bg-card text-foreground font-black text-xs flex items-center justify-center gap-2 shadow-md hover:bg-muted"
                >
                  <span>خريطة المراحل</span>
                </Link>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {/* Footer */}
      <footer className="text-center text-[10px] text-muted-foreground py-2">
        مسابقة الفارس الأرثوذكسي — منصة أبونا فلتاؤس
      </footer>
    </div>
  );
}

export default function ExamIndividualPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-background text-foreground flex items-center justify-center">
          <div className="animate-spin text-primary-readable text-2xl">⏳</div>
        </div>
      }
    >
      <ArenaForParams />
    </Suspense>
  );
}

/** A new stage (or retry) remounts the arena so no state leaks from the previous run. */
function ArenaForParams() {
  const searchParams = useSearchParams()!;
  return <IndividualQuizArena key={searchParams.toString()} />;
}
