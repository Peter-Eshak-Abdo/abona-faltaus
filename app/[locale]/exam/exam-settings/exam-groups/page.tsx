"use client";
import { fetchWithTimeout } from "@/lib/fetch-timeout";
import PageSkeleton from "@/components/loading/PageSkeleton";
import PageHeader from "@/components/shell/PageHeader";
import { PageShell } from "@/components/shell/PageShell";
import { clearRun, loadRun, saveRun } from "@/lib/exam-run";
import { shareOrDownloadImage } from "@/lib/share";
import { useTranslations } from "next-intl";
import { useRouter } from "@/i18n/navigation";
import { useEffect, useState, Suspense, useCallback, useMemo } from "react";
import Image from "next/image";
import { useSearchParams } from "next/navigation";
import { motion, AnimatePresence } from "framer-motion";
import confetti from "canvas-confetti";
import "../../exam.model.css";
import html2canvas from "html2canvas";
import { Button } from "@/components/ui/button";

type Question = {
  id: number;
  text: string;
  options: string[];
  correctAnswer: string;
  type: "mcq" | "tf";
  category: string;
};

type GroupResult = {
  group: number;
  score: number;
  total: number;
};

type SavedRun = {
  questionsPool: Question[][];
  currentGroup: number;
  currentQuestionIndex: number;
  selectedAnswers: { [key: number]: string };
  timeLeft: number;
  groupResults: GroupResult[];
  questionStatus: { [key: number]: boolean };
  categoriesCount: { [key: string]: number };
};

function GroupedQuestionsContent() {
  const tx = useTranslations("ExamUi");
  const searchParams = useSearchParams()!;
  const runKey = `groups?${searchParams.toString()}`;
  const router = useRouter();

  const totalQuestions = Number(searchParams.get("questions") || 10);
  const totalGroups = Number(searchParams.get("groups") || 1);
  const timePerGroup = Number(searchParams.get("time") || 10);
  const selectedCategories = useMemo(() => searchParams.get("categories")?.split(",") || [], [searchParams]);

  const [questionsPool, setQuestionsPool] = useState<Question[][]>([]);
  const [currentGroup, setCurrentGroup] = useState(0);
  const [currentQuestionIndex, setCurrentQuestionIndex] = useState(0);
  const [selectedAnswers, setSelectedAnswers] = useState<{ [key: number]: string }>({});
  const [isLoading, setIsLoading] = useState(true);
  const [timeLeft, setTimeLeft] = useState(timePerGroup * 60);
  const [timerActive, setTimerActive] = useState(true);
  const [groupResults, setGroupResults] = useState<GroupResult[]>([]);
  const [quizFinished, setQuizFinished] = useState(false);
  const [questionStatus, setQuestionStatus] = useState<{ [key: number]: boolean }>({});
  const [categoriesCount, setCategoriesCount] = useState<{ [key: string]: number }>({});
  const [shareImageURL, setShareImageURL] = useState<string | null>(null);
  const [hasLoaded, setHasLoaded] = useState(false);

  const currentQuestions = questionsPool[currentGroup] || [];
  const currentQuestion = currentQuestions[currentQuestionIndex];

  useEffect(() => {
    if (hasLoaded) return;
    const loadQuestions = async () => {
      try {
        // Back/Forward or a reload in the middle of an exam: continue it instead of drawing new questions.
        const saved = await Promise.resolve(loadRun<SavedRun>(runKey));
        if (saved?.questionsPool?.length) {
          setQuestionsPool(saved.questionsPool);
          setCurrentGroup(saved.currentGroup);
          setCurrentQuestionIndex(saved.currentQuestionIndex);
          setSelectedAnswers(saved.selectedAnswers);
          setTimeLeft(Math.max(1, saved.timeLeft));
          setGroupResults(saved.groupResults);
          setQuestionStatus(saved.questionStatus);
          setCategoriesCount(saved.categoriesCount);
          return;
        }
        const res = await fetchWithTimeout("/exam/simple.json");
        if (!res.ok) throw new Error("Failed to load questions");
        const data = await res.json();

        if (!Array.isArray(data)) {
          throw new Error("Invalid data format");
        }

        const counts: { [key: string]: number } = {};
        const allQuestions: Question[] = [];

        data.forEach((category: { category: string; questions: { question: string; options?: string[]; answer: boolean | string; type: "mcq" | "tf" }[] }) => {
          if (!category || !category.category || !category.questions) return;
          if (!selectedCategories.includes(category.category)) return;

          counts[category.category] = category.questions.length;

          if (selectedCategories.includes(category.category)) {
            category.questions.forEach((q: { question: string; options?: string[]; answer: boolean | string; type: "mcq" | "tf" }) => {
              if (!q) return;

              if (q.type === "tf") {
                allQuestions.push({
                  id: allQuestions.length + 1,
                  text: q.question || "",
                  options: ["صح", "خطأ"],
                  correctAnswer: q.answer ? "صح" : "خطأ",
                  type: q.type,
                  category: category.category
                });
              } else {
                allQuestions.push({
                  id: allQuestions.length + 1,
                  text: q.question || "",
                  options: q.options || [],
                  correctAnswer: String(q.answer) || "",
                  type: q.type,
                  category: category.category
                });
              }
            });
          }
        });

        const actualCounts = allQuestions.reduce((acc, q) => {
          acc[q.category] = (acc[q.category] || 0) + 1;
          return acc;
        }, {} as { [key: string]: number });
        setCategoriesCount(actualCounts);

        if (allQuestions.length === 0) {
          // Nothing selected / no matches: an expected state, rendered by the empty-pool UI.
          setQuestionsPool([]);
          return;
        }

        // التصحيح الرئيسي هنا: إنشاء مجموعة أسئلة لكل مجموعة
        const pool: Question[][] = [];
        for (let i = 0; i < totalGroups; i++) {
          const shuffled = [...allQuestions].sort(() => Math.random() - 0.5);
          pool.push(shuffled.slice(0, totalQuestions));
        }
        setQuestionsPool(pool); // حفظ كل المجموعات

      } catch (error) {
        console.error("Could not load questions:", error instanceof Error ? error.message : error);
        setQuestionsPool([]);
      } finally {
        setIsLoading(false);
        setTimerActive(true);
      }
    };
    loadQuestions().then(() => setHasLoaded(true));
  }, [hasLoaded, runKey, selectedCategories, totalGroups, totalQuestions]);

  useEffect(() => {
    if (!hasLoaded || questionsPool.length === 0) return;
    if (quizFinished) clearRun(runKey);
    else saveRun(runKey, { questionsPool, currentGroup, currentQuestionIndex, selectedAnswers, timeLeft, groupResults, questionStatus, categoriesCount } satisfies SavedRun);
  }, [hasLoaded, quizFinished, runKey, questionsPool, currentGroup, currentQuestionIndex, selectedAnswers, timeLeft, groupResults, questionStatus, categoriesCount]);

  // إتمام المجموعة الحالية
  const finishCurrentGroup = useCallback(() => {
    const currentQs = questionsPool[currentGroup];
    let correct = 0;

    currentQs.forEach((q) => {
      const isCorrect = selectedAnswers[q.id] === q.correctAnswer;
      if (isCorrect) correct++;
      setQuestionStatus(prev => ({ ...prev, [q.id]: isCorrect }));
    });

    setGroupResults((prev) => [
      ...prev,
      { group: currentGroup + 1, score: correct, total: currentQs.length }
    ]);

    confetti({
      particleCount: 100,
      spread: 100,
      origin: { y: 0.6 },
      colors: ['#FFD700', '#FF69B4', '#00FF00']
    });

    if (currentGroup + 1 >= totalGroups) {
      setQuizFinished(true);
    } else {
      setCurrentGroup(prev => prev + 1);
      setCurrentQuestionIndex(0);
      setSelectedAnswers({});
      setTimeLeft(timePerGroup * 60);
      setTimerActive(true);
    }
  }, [questionsPool, currentGroup, selectedAnswers, totalGroups, setQuizFinished, setCurrentGroup, setCurrentQuestionIndex, setSelectedAnswers, setTimeLeft, setTimerActive, setGroupResults, setQuestionStatus, timePerGroup]);

  // إدارة المؤقت الزمني
  useEffect(() => {
    if (!timerActive || quizFinished) return;

    const interval = setInterval(() => {
      setTimeLeft((prev) => {
        if (prev <= 1) {
          clearInterval(interval);
          finishCurrentGroup();
          return 0;
        }
        return prev - 1;
      });
    }, 1000);

    return () => clearInterval(interval);
  }, [timerActive, quizFinished, finishCurrentGroup]);

  // التعامل مع الزر التالي/إنهاء
  const handleNextOrFinish = () => {
    if (currentQuestionIndex === currentQuestions.length - 1) {
      finishCurrentGroup();
    } else {
      setCurrentQuestionIndex(prev => prev + 1);
    }
  };
  // تنسيق الوقت
  const formatTime = (seconds: number) => {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins}:${secs < 10 ? "0" : ""}${secs}`;
  };

  // عرض أزرار الترقيم
  const renderPagination = () => (
    <div className="flex flex-wrap gap-2 justify-center my-4">
      {currentQuestions.map((q, index) => {
        const answered = selectedAnswers[q.id];
        const status = questionStatus[q.id];
        let variant: "default" | "secondary" | "destructive" | "outline" = "outline";
        if (currentQuestionIndex === index) {
          variant = "default";
        } else if (answered) {
          variant = status ? "default" : "destructive";
        }
        return (
          <Button
            key={q.id}
            size="sm"
            variant={variant}
            className="rounded-full"
            onClick={() => setCurrentQuestionIndex(index)}
          >
            {index + 1}
          </Button>
        );
      })}
    </div>
  );

  const handleAnswer = (option: string) => {
    if (!currentQuestion) return;

    const isCorrect = option === currentQuestion.correctAnswer;

    setSelectedAnswers(prev => ({
      ...prev,
      [currentQuestion.id]: option
    }));

    setQuestionStatus(prev => ({
      ...prev,
      [currentQuestion.id]: isCorrect
    }));
  };

  useEffect(() => {
    setTimeLeft(timePerGroup * 60);
  }, [currentGroup, timePerGroup]);

  const generateShareImage = async () => {
    const element = document.getElementById("result-share-box");
    if (!element) return;

    const canvas = await html2canvas(element, {
      scale: 2,
      useCORS: true,
      backgroundColor: getComputedStyle(document.body).backgroundColor,
      onclone: (clonedDoc) => {
        const el = clonedDoc.getElementById("result-share-box");
        if (el) {
          el.querySelectorAll<HTMLElement>("*").forEach((node) => {
            const style = window.getComputedStyle(node);
            if (style.color?.includes("lab") || style.backgroundColor?.includes("lab")) {
              node.style.color = "#ffffff";
              node.style.backgroundColor = "transparent";
            }
          });
        }
      },
    });
    const dataUrl = canvas.toDataURL("image/png");
    setShareImageURL(dataUrl);

    await shareOrDownloadImage(canvas, "result.png", { title: tx("myExamResult"), text: tx("tryThisQuizApp") });
  };

  if (isLoading) {
    return <PageSkeleton variant="question" width="md" title={tx("groupExam")} />;
  }

  return (
    <>
    <PageHeader title={tx("groupExam")} width="md" />
    <PageShell width="md">
      <AnimatePresence mode="wait">
        <motion.div
          key={quizFinished ? "done" : currentGroup}
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -20 }}
          transition={{ duration: 0.3 }}
          className="rounded-2xl border border-border bg-card p-4 text-card-foreground shadow-sm sm:p-6"
        >
          {quizFinished ? (
            <div id="result-share-box" className="text-center">
              <audio autoPlay>
                <source src="/exam/success.mp3" type="audio/mpeg" />
              </audio>

              <motion.div
                initial={{ scale: 0.5, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                className="space-y-5"
              >
                <h2 className="font-heading text-2xl font-bold">{tx("finalResults")}</h2>

                <ul className="space-y-2 text-lg">
                  {groupResults.map((group) => (
                    <li key={group.group} className="flex items-center justify-between rounded-xl bg-muted px-4 py-3">
                      <span className="font-bold">{tx("groupN", { n: group.group })}</span>
                      <span className="font-bold text-success">
                        {group.score}/{group.total}
                      </span>
                    </li>
                  ))}
                </ul>

                <div>
                  <h3 className="mb-2 font-bold">{tx("questionBreakdown")}</h3>
                  <div className="flex flex-wrap justify-center gap-2">
                    {Object.entries(categoriesCount).map(([cat, count]) => (
                      <span key={cat} className="rounded-full bg-primary px-3 py-1 text-sm text-primary-foreground">
                        {cat}: {count}
                      </span>
                    ))}
                  </div>
                </div>

                <Image src="/exam/celebration.webp" unoptimized alt={tx("celebration")} width={125} height={125} className="mx-auto size-32 rounded-full object-cover" />

                <div className="flex flex-col items-center gap-3">
                  <Button onClick={generateShareImage}>{tx("shareMyResult")}</Button>
                  {shareImageURL && (
                    <a href={shareImageURL} download="my_exam_result.png" className="text-sm text-primary-readable underline">
                      {tx("downloadImage")}
                    </a>
                  )}
                </div>

                <Button
                  onClick={() => router.push("/exam")}
                  variant="secondary"
                  
                >
                  {tx("backToHome")}
                </Button>
              </motion.div>
            </div>
          ) : (currentQuestion && (
            <>
              <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
                <span className="text-muted-foreground">
                  {tx("groupN", { n: currentGroup + 1 })} - {tx("questionOf", { n: currentQuestionIndex + 1, total: currentQuestions.length })}
                </span>
                <div className={`px-2 py-1 rounded ${timeLeft < 60 ? 'bg-destructive text-destructive-foreground' : 'bg-primary text-primary-foreground'}`}>
                  {tx("timeLeft", { time: formatTime(timeLeft) })}
                </div>
              </div>

              <div className="mb-3">
                <span className="rounded-full bg-secondary px-3 py-1 text-sm text-secondary-foreground">
                  {currentQuestion.category}
                </span>
              </div>

              <div className="mb-4">
                <h2 className="text-xl font-bold leading-relaxed">{currentQuestion.text}</h2>
                {currentQuestion.type === "mcq" && (
                  <small className="text-muted-foreground">{tx("chooseTheCorrectAnswer")}</small>
                )}
              </div>

              <div className="mb-4 grid gap-2">
                {currentQuestion.options.map((option, index) => (
                  <Button
                    key={index}
                    onClick={() => handleAnswer(option)}
                    variant="outline"
                    className={`h-auto min-h-12 justify-start whitespace-normal py-3 text-start text-base ${selectedAnswers[currentQuestion.id] === option ? "bg-primary text-primary-foreground" : ""}`}
                  >
                    {option}
                  </Button>
                ))}
              </div>

              {renderPagination()}

              <div className="flex justify-between">
                <Button
                  onClick={() => setCurrentQuestionIndex(prev => Math.max(0, prev - 1))}
                  disabled={currentQuestionIndex === 0}
                  variant="secondary"
                >
                  {tx("previous")}
                </Button>

                <Button
                  onClick={handleNextOrFinish}
                  variant="default"
                >
                  {currentQuestionIndex === currentQuestions.length - 1 ? tx("finishGroup") : tx("next2")}
                </Button>
              </div>
            </>
          )
          )}
        </motion.div>
      </AnimatePresence>
    </PageShell>
    </>
  );
}

export default function GroupedQuestionsPage() {
  const tx = useTranslations("ExamUi");
  return (
    <Suspense fallback={<PageSkeleton variant="question" width="md" title={tx("groupExam")} />}>
      <GroupedQuestionsContent />
    </Suspense>
  );
}
