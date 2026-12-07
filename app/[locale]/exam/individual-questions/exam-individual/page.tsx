"use client";

import { useEffect, useEffectEvent, useState, Suspense } from "react";
import { useSearchParams } from "next/navigation";
import { useStoredState } from "@/lib/use-stored-state";
import { motion, AnimatePresence } from "framer-motion";
import confetti from "canvas-confetti";
import html2canvas from "html2canvas";
import Link from "next/link";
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
  LEVEL_BADGES,
  QUIZ_CATEGORIES,
  type PublicQuizLevelQuestion
} from "@/lib/church-quiz-levels";

const NO_PROFILE: { userName?: string } = {};

function IndividualQuizArena() {
  const searchParams = useSearchParams()!;

  const levelParam = Number(searchParams.get("level") || 1);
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
    const qs = new URLSearchParams({
      level: String(levelParam),
      categories: categoriesKey,
      count: String(countParam),
    });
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
  }, [levelParam, categoriesKey, countParam, timeLimitParam]);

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

  const [verifiedAnswers, setVerifiedAnswers] = useState<Record<string, { isCorrect: boolean; correctAnswer: string; explanation: string }>>({});

  const handleSelectAnswer = async (option: string) => {
    if (selectedAnswers[currentQuestion?.id]) return; // already answered

    setSelectedAnswers((prev) => ({ ...prev, [currentQuestion.id]: option }));
    setTimerRunning(false);

    // Answers are graded only on the server; offline we can't grade, so the answer is shown as wrong.
    let isCorrect = false;
    let explanationText = "";
    let correctAns = "";

    try {
      const res = await fetch("/api/exam/individual/verify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          questionId: currentQuestion.id,
          selectedAnswer: option,
        }),
      });

      if (res.ok) {
        const data = await res.json();
        isCorrect = data.isCorrect;
        correctAns = data.correctAnswer;
        explanationText = data.explanation || explanationText;
      } else {
        explanationText = "تعذر التحقق من الإجابة الآن. حاول مرة أخرى عند توفر الاتصال.";
      }
    } catch {
      explanationText = "تعذر التحقق من الإجابة: لا يوجد اتصال بالإنترنت.";
    }

    setVerifiedAnswers((prev) => ({
      ...prev,
      [currentQuestion.id]: {
        isCorrect,
        correctAnswer: correctAns,
        explanation: explanationText,
      },
    }));

    setShowExplanation(true);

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
    } catch (e) {
      console.error(e);
    }

    confetti({
      particleCount: 120,
      spread: 90,
      origin: { y: 0.5 },
    });
  };

  const handleShare = async () => {
    const el = document.getElementById("quiz-result-card");
    if (!el) return;

    try {
      const canvas = await html2canvas(el, {
        scale: 2,
        useCORS: true,
        backgroundColor: "#18181b",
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
    } catch (e) {
      console.error(e);
    }
  };

  if (questions.length === 0) {
    return (
      <div className="min-h-screen bg-black text-white flex items-center justify-center p-8">
        <div className="text-center space-y-8">
          {loadError ? (
            <>
              <p className="text-lg font-bold">تعذر تحميل الأسئلة. تأكد من اتصالك بالإنترنت ثم أعد المحاولة.</p>
              <button onClick={() => window.location.reload()} className="px-4 py-2 rounded-xl bg-amber-500 text-black font-bold">
                إعادة المحاولة
              </button>
            </>
          ) : (
            <>
              <div className="animate-spin text-amber-400 mx-auto text-3xl">⏳</div>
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
    <div className="min-h-[100dvh] bg-linear-to-b from-slate-950 via-zinc-900 to-black text-white p-2 sm:p-4 font-sans flex flex-col justify-between" dir="rtl">
      {/* Top HUD Bar */}
      <div className="max-w-4xl mx-auto w-full space-y-2">
        <div className="flex items-center justify-between border-b border-zinc-800 pb-2">
          <Link
            href="/exam/individual-questions"
            className="text-xs sm:text-sm font-bold text-zinc-400 hover:text-white flex items-center gap-2 p-1 rounded-lg transition"
          >
            <ArrowRight size={16} />
            <span>إنهاء / خروج</span>
          </Link>

          <div className="flex items-center gap-2">
            {streak >= 2 && (
              <motion.div
                initial={{ scale: 0.8 }}
                animate={{ scale: 1 }}
                className="flex items-center gap-1 px-2 py-1 rounded-full bg-orange-500/20 text-orange-400 border border-orange-500/30 text-xs font-black"
              >
                <Flame size={14} className="animate-bounce" />
                <span>سلسلة x{streak}</span>
              </motion.div>
            )}

            <div className="flex items-center gap-2 px-2 py-1 rounded-xl bg-amber-500/10 border border-amber-500/30 text-amber-400 text-xs sm:text-sm font-black">
              <Zap size={15} />
              <span>{score} نقطة</span>
            </div>
          </div>
        </div>

        {/* Progress & Timer Bar */}
        {!isFinished && (
          <div className="space-y-2">
            <div className="flex items-center justify-between text-xs sm:text-sm text-zinc-400">
              <span className="font-bold">
                السؤال {currentIdx + 1} من {questions.length}
              </span>
              <span className="flex items-center gap-2 font-mono text-amber-400 font-bold">
                <Clock size={14} /> {timeLeft} ثانية
              </span>
            </div>

            <div className="w-full h-8 bg-zinc-800 rounded-full overflow-hidden">
              <motion.div
                className="h-full bg-linear-to-r from-blue-500 to-amber-500"
                style={{ width: `${((currentIdx + 1) / questions.length) * 100}%` }}
              />
            </div>
          </div>
        )}
      </div>

      {/* Main Question / Result Area */}
      <main className="max-w-4xl mx-auto w-full my-auto py-2 sm:py-4">
        <AnimatePresence mode="wait">
          {!isFinished ? (
            <motion.div
              key={currentQuestion.id}
              initial={{ opacity: 0, y: 15 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -15 }}
              className="bg-zinc-900/90 border border-zinc-800 rounded-3xl p-2 sm:p-4 shadow-2xl space-y-4 backdrop-blur-md"
            >
              {/* Category & Badge Header */}
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <div className="flex items-center gap-2">
                  <span className="text-xl p-2 rounded-xl bg-black/40 border border-white/10">
                    {categoryMeta?.icon}
                  </span>
                  <div>
                    <h3 className={`text-xs sm:text-sm font-black ${categoryMeta?.color}`}>
                      {categoryMeta?.titleAr}
                    </h3>
                    <span className="text-[11px] text-zinc-400">
                      المستوى {currentQuestion.level} ({currentBadge.nameAr})
                    </span>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  {currentQuestion.mysteryHint && !showMysteryHint && !showExplanation && (
                    <button
                      onClick={() => setShowMysteryHint(true)}
                      className="px-2 py-2 rounded-xl bg-purple-500/10 border border-purple-500/30 text-purple-300 text-xs font-bold hover:bg-purple-500/20 transition flex items-center gap-2"
                    >
                      <HelpCircle size={14} />
                      <span>كشف التلميح 🔮</span>
                    </button>
                  )}
                  <span className="px-2 py-2 rounded-lg bg-zinc-800 text-xs font-bold text-amber-400">
                    +{currentQuestion.points} نقطة
                  </span>
                </div>
              </div>

              {/* Mystery Hint Box */}
              {showMysteryHint && (
                <motion.div
                  initial={{ opacity: 0, height: 0 }}
                  animate={{ opacity: 1, height: "auto" }}
                  className="p-2 rounded-2xl bg-purple-950/40 border border-purple-500/30 text-purple-200 text-xs sm:text-sm leading-relaxed"
                >
                  <span className="font-black text-purple-400 ml-2">🔮 التلميح الكنسي:</span>
                  {currentQuestion.mysteryHint}
                </motion.div>
              )}

              {/* Question Text */}
              <h2 className="text-base sm:text-xl font-black text-white leading-relaxed text-right">
                {currentQuestion.question}
              </h2>

              {/* Options Grid */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-1 sm:gap-2 pt-2">
                {currentQuestion.options.map((option, idx) => {
                  const isSelected = selectedAnswers[currentQuestion.id] === option;
                  const verified = verifiedAnswers[currentQuestion.id];
                  const hasAnswered = !!selectedAnswers[currentQuestion.id];
                  const isCorrect = !!verified && verified.correctAnswer === option;

                  let btnStyle = "bg-zinc-800/80 hover:bg-zinc-700/80 border-zinc-700 text-zinc-100";
                  if (hasAnswered) {
                    if (isCorrect) {
                      btnStyle = "bg-emerald-600/30 border-emerald-500 text-emerald-200 shadow-md shadow-emerald-500/20";
                    } else if (isSelected) {
                      btnStyle = "bg-rose-600/30 border-rose-500 text-rose-200";
                    } else {
                      btnStyle = "opacity-40 bg-zinc-900 border-zinc-800 text-zinc-500";
                    }
                  }

                  return (
                    <button
                      key={idx}
                      data-testid="answer-option"
                      onClick={() => handleSelectAnswer(option)}
                      disabled={hasAnswered}
                      className={`p-2 sm:p-4 rounded-2xl border-2 text-right transition-all font-bold text-xs sm:text-sm flex items-center justify-between gap-8 min-h-[52px] ${btnStyle}`}
                    >
                      <span className="flex-1 leading-relaxed">{option}</span>
                      {hasAnswered && isCorrect && (
                        <CheckCircle2 size={18} className="text-emerald-400 shrink-0" />
                      )}
                      {hasAnswered && isSelected && !isCorrect && (
                        <XCircle size={18} className="text-rose-400 shrink-0" />
                      )}
                    </button>
                  );
                })}
              </div>

              {/* Explanation & Next Step */}
              {showExplanation && (
                <motion.div
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  className="p-2 sm:p-4 rounded-2xl bg-zinc-950/80 border border-zinc-800 space-y-2"
                >
                  <div className="text-xs sm:text-sm text-zinc-300 leading-relaxed">
                    <span className="font-black text-amber-400 ml-2">💡 الشرح الكنسي:</span>
                    {verifiedAnswers[currentQuestion.id]?.explanation || "إجابة مباركة وسليمة!"}
                  </div>

                  <button
                    onClick={handleNextQuestion}
                    className="w-full py-2 bg-linear-to-r from-blue-600 to-indigo-600 hover:from-blue-500 hover:to-indigo-500 text-white font-black text-sm rounded-xl shadow-lg transition active:scale-98 flex items-center justify-center gap-2 min-h-[46px]"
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
              className="bg-linear-to-b from-zinc-900 to-zinc-950 border border-amber-500/30 rounded-3xl p-2 sm:p-4 text-center space-y-2 shadow-2xl"
            >
              <div className="w-64 h-64 rounded-full bg-amber-500/20 border border-amber-500/40 text-amber-400 flex items-center justify-center mx-auto text-3xl shadow-lg shadow-amber-500/20">
                <Trophy size={32} />
              </div>

              <div className="space-y-2">
                <h2 className="text-2xl sm:text-3xl font-black text-white">
                  مبروك يا بطل! أنهيت التحدي بنجاح
                </h2>
                <p className="text-xs sm:text-sm text-zinc-400">
                  تم حفظ النقاط في ملفك الشخصي لترقية رتبتك الكنسية!
                </p>
              </div>

              {/* Stats Box */}
              <div className="grid grid-cols-3 gap-4 max-w-lg mx-auto py-4">
                <div className="p-4 rounded-2xl bg-zinc-800/60 border border-zinc-700">
                  <span className="text-xs text-zinc-400 block">مجموع النقاط</span>
                  <span className="text-lg sm:text-xl font-black text-amber-400">+{score}</span>
                </div>
                <div className="p-4 rounded-2xl bg-zinc-800/60 border border-zinc-700">
                  <span className="text-xs text-zinc-400 block">أعلى سلسلة</span>
                  <span className="text-lg sm:text-xl font-black text-orange-400">x{maxStreak}</span>
                </div>
                <div className="p-4 rounded-2xl bg-zinc-800/60 border border-zinc-700">
                  <span className="text-xs text-zinc-400 block">المستوى</span>
                  <span className="text-lg sm:text-xl font-black text-cyan-400">
                    {currentBadge.icon} {currentBadge.nameAr.split(" ")[0]}
                  </span>
                </div>
              </div>

              {/* Action Buttons */}
              <div className="flex flex-col sm:flex-row items-center justify-center gap-4 pt-4">
                <button
                  onClick={handleShare}
                  className="w-full sm:w-auto px-8 py-4 rounded-xl bg-purple-600 hover:bg-purple-500 text-white font-bold text-xs flex items-center justify-center gap-2 shadow-md"
                >
                  <Share2 size={15} />
                  <span>مشاركة النتيجة 📲</span>
                </button>
                <Link
                  href="/exam/individual-questions"
                  className="w-full sm:w-auto px-12 py-4 rounded-xl bg-blue-600 hover:bg-blue-500 text-white font-black text-xs flex items-center justify-center gap-2 shadow-md"
                >
                  <RotateCcw size={15} />
                  <span>تحدي مستوى آخر 🔄</span>
                </Link>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </main>

      {/* Footer */}
      <footer className="text-center text-[10px] text-zinc-500 py-2">
        مسابقة الفارس الأرثوذكسي — منصة أبونا فلتاؤس
      </footer>
    </div>
  );
}

export default function ExamIndividualPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-black text-white flex items-center justify-center">
          <div className="animate-spin text-amber-400 text-2xl">⏳</div>
        </div>
      }
    >
      <IndividualQuizArena />
    </Suspense>
  );
}
