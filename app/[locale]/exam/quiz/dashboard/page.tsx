"use client";
import { normalizeQuizCode } from "@/lib/normalize-input";
import { useRouter } from "@/i18n/navigation";
import { useEffect, useEffectEvent, useState, useCallback } from "react";
import { getUserQuizzes, deleteQuiz, createQuiz, getQuiz, PUBLIC_QUIZ_COLUMNS as PUBLIC_QUIZ_LIST_COLUMNS } from "@/lib/supabase-utils";
import { supabase } from "@/lib/supabase";
import CreateQuizDialog from "@/components/quiz/CreateQuizDialog";
import type { Quiz } from "@/types/quiz";
import BackButton from "@/components/navigation/BackButton";
import { Button } from "@/components/ui/button";
import {
  Plus,
  WifiOff,
  RefreshCw,
  CheckCircle2,
  KeyRound,
  Sparkles,
} from "lucide-react";
import { QuizCard } from "@/components/quiz/QuizCard";
import {
  getLocalQuizList,
  cacheQuizList,
  syncPendingQuizzes,
  getPendingQuizzes,
} from "@/lib/offline-quiz-store";
import { toast } from "sonner";
import { useTranslations } from "next-intl";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

type QuizHistoryItem = { id: string; code: string; title: string };

export default function Dashboard() {
  const tx = useTranslations("ExamUi");
  const t = useTranslations("QuizDashboard");
  const router = useRouter();
  const [quizzes, setQuizzes] = useState<Quiz[]>([]);
  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [selectedQuiz, setSelectedQuiz] = useState<Quiz | null>(null);
  const [loading, setLoading] = useState(true);
  const [isOnline, setIsOnline] = useState(true);
  const [pendingCount, setPendingCount] = useState(0);
  const [isSyncing, setIsSyncing] = useState(false);

  // حالة الدخول بالكود (10 أرقام)
  const [codeInput, setCodeInput] = useState("");
  const [isEnteringCode, setIsEnteringCode] = useState(false);
  const [codeError, setCodeError] = useState("");
  const [history, setHistory] = useState<QuizHistoryItem[]>([]);

  // تحميل التاريخ المحفوظ محلياً
  useEffect(() => {
    const saved = localStorage.getItem("my_quizzes_history");
    if (saved) {
      try {
        setHistory(JSON.parse(saved));
      } catch (e) {
        console.error(e);
      }
    }
  }, []);

  const saveToHistory = (id: string, code: string, title: string) => {
    const updated = [...history];
    const index = updated.findIndex((h) => h.id === id || h.code === code);
    if (index > -1) {
      updated[index] = { id, code, title };
    } else {
      updated.unshift({ id, code, title });
    }
    setHistory(updated);
    localStorage.setItem("my_quizzes_history", JSON.stringify(updated));
  };

  // مراقبة حالة الشبكة
  useEffect(() => {
    const updateOnlineStatus = () => setIsOnline(navigator.onLine);
    setIsOnline(navigator.onLine);
    window.addEventListener("online", updateOnlineStatus);
    window.addEventListener("offline", updateOnlineStatus);
    return () => {
      window.removeEventListener("online", updateOnlineStatus);
      window.removeEventListener("offline", updateOnlineStatus);
    };
  }, []);

  // تحديث عداد المسابقات المعلقة
  const refreshPendingCount = useCallback(async () => {
    const pending = await getPendingQuizzes();
    setPendingCount(pending.length);
  }, []);

  // رفع المسابقات المعلقة
  const syncAllPending = async () => {
    const pending = await getPendingQuizzes();
    if (pending.length === 0) return;

    setIsSyncing(true);
    try {
      const { synced, failed } = await syncPendingQuizzes(async (quizData) => {
        await createQuiz(quizData);
      });

      if (synced > 0) {
        toast.success(tx("synced", { count: synced }));
        await refreshQuizzes();
      }
      if (failed > 0) {
        toast.error(tx("syncFailed", { count: failed }));
      }
    } finally {
      setIsSyncing(false);
      await refreshPendingCount();
    }
  };

  const syncAllPendingEvent = useEffectEvent(syncAllPending);
  // عند عودة الإنترنت، ارفع المسابقات المعلقة
  useEffect(() => {
    if (!isOnline) return;
    syncAllPendingEvent();
  }, [isOnline]);

  // جلب البيانات عند فتح الصفحة
  const refreshQuizzes = useCallback(async () => {
    setLoading(true);
    try {
      let combinedQuizzes: Quiz[] = [];
      const savedHistory = localStorage.getItem("my_quizzes_history");
      const localHistory: QuizHistoryItem[] = savedHistory ? JSON.parse(savedHistory) : [];

      if (isOnline || navigator.onLine) {
        const { data: { session } } = await supabase.auth.getSession();
        let userQuizzes: Quiz[] = [];

        if (session?.user) {
          userQuizzes = (await getUserQuizzes(session.user.id)) || [];
        }

        // جلب تفاصيل المسابقات المحفوظة في تاريخ الكود المحلي إن لم تكن مكررة
        const validIds = localHistory.map((h) => h.id).filter((id): id is string => !!id && typeof id === "string" && id.includes("-"));
        const validCodes = localHistory.map((h) => h.code).filter((c): c is string => !!c && typeof c === "string");

        const historyQuizzes: Quiz[] = [];

        // One bounded query: by id OR by join code (stored in admin_code — there is no `code`
        // column, and `select=*&code=in.(...)` was answered with HTTP 400 on every visit).
        const ids = Array.from(new Set(validIds.filter((id) => UUID_RE.test(id)))).slice(0, 100);
        const codes = Array.from(new Set(validCodes.filter((c) => /^[A-Za-z0-9]{4,12}$/.test(c)))).slice(0, 100);
        const filters = [
          ids.length ? `id.in.(${ids.join(",")})` : "",
          codes.length ? `admin_code.in.(${codes.join(",")})` : "",
        ].filter(Boolean);
        if (filters.length > 0) {
          const { data: found, error: historyError } = await supabase
            .from("quizzes")
            .select(PUBLIC_QUIZ_LIST_COLUMNS)
            .or(filters.join(","))
            .limit(200);
          if (historyError) console.warn("Quiz history lookup failed:", historyError.message);
          if (found) {
            historyQuizzes.push(
              ...(found as unknown as Quiz[]).map((q) => ({ ...q, code: q.admin_code ?? q.code })),
            );
          }
        }

        // دمج النتائج بدون تكرار
        const quizMap = new Map();
        [...userQuizzes, ...historyQuizzes].forEach((q) => {
          if (q?.id) {
            // إذا لم يكن بالمسابقة كود رقمي ووجد في التاريخ المحلي نرفقه بها
            const historyItem = localHistory.find((h) => h.id === q.id);
            if (!q.code && historyItem?.code) {
              q.code = historyItem.code;
            }
            quizMap.set(q.id, q);
          }
        });

        combinedQuizzes = Array.from(quizMap.values());
        setQuizzes(combinedQuizzes);
        await cacheQuizList(combinedQuizzes);
      } else {
        // أوفلاين: نقرأ من الكاش المحلي
        const cached = await getLocalQuizList();
        setQuizzes(cached);
      }
    } catch (error) {
      console.error(error);
      const cached = await getLocalQuizList();
      if (cached.length > 0) {
        setQuizzes(cached);
        toast.info(tx("showingQuizzesSavedOnThisDevice"));
      }
    } finally {
      setLoading(false);
      await refreshPendingCount();
    }
  }, [isOnline, refreshPendingCount, tx]);

  const refreshQuizzesEvent = useEffectEvent(refreshQuizzes);
  useEffect(() => {
    refreshQuizzesEvent();
  }, []);

  // دالة الدخول بالكود (من 8 إلى 10 أرقام)
  const handleEnterByCode = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const cleanCode = normalizeQuizCode(codeInput);
    if (cleanCode.length < 8 || cleanCode.length > 10) {
      setCodeError(t("codeLengthError") || tx("theCodeMustHave8To"));
      return;
    }

    setIsEnteringCode(true);
    setCodeError("");

    try {
      // 1. نبحث أولاً في المسابقات المحملة مسبقاً في الصفحة
      let quiz: Quiz | null | undefined = quizzes.find((q) => q.code === cleanCode || q.id === cleanCode || q.admin_code === cleanCode);

      // 2. إذا لم تكن في الصفحة، نبحث في قاعدة البيانات والكاش
      if (!quiz) {
        quiz = await getQuiz(cleanCode);
      }

      if (!quiz) {
        setCodeError(t("quizNotFound"));
        return;
      }

      // حفظ في التاريخ المحلي
      saveToHistory(quiz.id, cleanCode, quiz.title);
      // The host page sends this code to /api/quizzes/:id/host-data to unlock the answer key.
      sessionStorage.setItem(`quiz_host_code_${quiz.id}`, cleanCode);
      toast.success(t("quizFound", { title: quiz.title }));
      router.push(`/exam/quiz/quiz/${quiz.id}/host`);
    } catch (err) {
      console.error("handleEnterByCode error:", err);
      setCodeError(t("searchError"));
    } finally {
      setIsEnteringCode(false);
    }
  };

  // دالة إنشاء مسابقة جديدة
  const handleCreateNew = () => {
    setSelectedQuiz(null);
    setIsDialogOpen(true);
  };

  // دالة التعديل
  const handleEdit = (quiz: Quiz) => {
    setSelectedQuiz(quiz);
    setIsDialogOpen(true);
  };

  // دالة الحذف
  const handleDelete = async (id: string) => {
    if (confirm(t("confirmDelete"))) {
      await deleteQuiz(id);
      const updatedHistory = history.filter((h) => h.id !== id);
      setHistory(updatedHistory);
      localStorage.setItem("my_quizzes_history", JSON.stringify(updatedHistory));
      refreshQuizzes();
    }
  };

  return (
    <div className="p-2 max-w-8xl mx-auto font-sans">
      {/* قسم الترويسة الرئيسي */}
      <div className="flex justify-between items-center mb-4 flex-wrap gap-4">
        <div className="flex items-center gap-2">
          <BackButton
            fallbackUrl="/exam"
            className="p-2 bg-zinc-100 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300 rounded-2xl hover:bg-zinc-200 dark:hover:bg-zinc-700 transition shadow-sm flex items-center justify-center"
            iconSize={20}
            title={t("back")}
          />
          <div>
            <h1 className="text-2xl sm:text-3xl font-black text-gray-800 dark:text-gray-100 flex items-center gap-2">
              {t("title")}
            </h1>
            <p className="text-xs sm:text-sm text-zinc-500 font-medium mt-2">
              {t("subtitle")}
            </p>
          </div>

          {!isOnline && (
            <span className="flex items-center gap-2 px-4 py-2 bg-amber-100 dark:bg-amber-900/40 text-amber-700 dark:text-amber-400 border border-amber-300 dark:border-amber-700 rounded-full text-xs font-bold">
              <WifiOff size={13} />
              {t("offline")}
            </span>
          )}
          {pendingCount > 0 && (
            <span className="flex items-center gap-2 px-4 py-2 bg-blue-100 dark:bg-blue-900/40 text-blue-700 dark:text-blue-400 border border-blue-300 dark:border-blue-700 rounded-full text-xs font-bold">
              {t("pendingUpload", { count: pendingCount })}
            </span>
          )}
        </div>

        <div className="flex gap-2 items-center flex-wrap">
          {isOnline && pendingCount > 0 && (
            <Button
              onClick={syncAllPending}
              disabled={isSyncing}
              variant="outline"
              className="gap-2 text-xs sm:text-sm rounded-xl h-12 px-4"
            >
              {isSyncing ? (
                <RefreshCw size={14} className="animate-spin" />
              ) : (
                <CheckCircle2 size={14} />
              )}
              {isSyncing ? t("syncing") : t("syncOffline")}
            </Button>
          )}
          <Button
            onClick={handleCreateNew}
            className="gap-2 bg-blue-600 hover:bg-blue-700 text-white font-bold text-sm sm:text-base rounded-2xl h-12 px-4 shadow-lg shadow-blue-500/20 transition-all active:scale-[0.98] w-32"
          >
            <Plus size={18} /> {t("newQuiz")}
          </Button>
        </div>
      </div>

      {/* قسم الدخول المباشر بكود المسابقة (8 - 10 أرقام) */}
      <div className="bg-linear-to-r from-blue-50/80 to-indigo-50/80 dark:from-zinc-900 dark:to-zinc-800/80 p-4 rounded-3xl border border-blue-100 dark:border-zinc-800 shadow-sm mb-4">
        <div className="max-w-xl mx-auto text-center space-y-2">
          <div className="flex items-center justify-center gap-2 text-blue-600 dark:text-blue-400 font-bold text-lg">
            <KeyRound size={20} />
            <h2>{t("enterByCodeTitle")}</h2>
          </div>
          <p className="text-xs text-zinc-500 font-medium">
            {t("enterByCodeDesc")}
          </p>

          <form onSubmit={handleEnterByCode} className="flex flex-col sm:flex-row gap-2 mt-2">
            <input
              type="text"
              inputMode="numeric"
              autoComplete="one-time-code"
              aria-label={t("enterByCodeTitle")}
              aria-invalid={Boolean(codeError)}
              value={codeInput}
              onChange={(e) => setCodeInput(normalizeQuizCode(e.target.value))}
              placeholder={t("codePlaceholder")}
              dir="ltr"
              className="flex-1 px-4 py-2 border-2 border-blue-200 dark:border-zinc-700 rounded-2xl text-center tracking-[0.2em] font-black text-lg bg-white dark:bg-zinc-800 outline-none focus:border-blue-500 transition-colors"
            />
            <Button
              type="submit"
              disabled={isEnteringCode || codeInput.length < 8 || codeInput.length > 10}
              className="bg-blue-600 hover:bg-blue-700 text-white font-bold px-4 h-12 rounded-2xl text-sm shadow-md transition disabled:opacity-50 w-24"
            >
              {isEnteringCode ? t("searching") : t("enterBtn")}
            </Button>
          </form>

          {codeError && (
            <p role="alert" className="text-red-700 dark:text-red-400 text-xs font-bold text-center mt-4">{codeError}</p>
          )}
        </div>
      </div>

      {!isOnline && (
        <div className="mb-4 p-4 bg-amber-50 dark:bg-amber-900/20 border border-amber-200 dark:border-amber-800 rounded-2xl flex items-center gap-2 text-xs sm:text-sm text-amber-700 dark:text-amber-300">
          <WifiOff size={16} className="shrink-0" />
          <span>{t("offlineNotice")}</span>
        </div>
      )}

      {/* قائمة المسابقات */}
      {loading ? (
        <div className="text-center py-2 font-bold text-zinc-400 text-lg animate-pulse">
          {t("searching")}
        </div>
      ) : (
        <div className="space-y-2">
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-6 gap-2">
            {quizzes.map((quiz,i) => (
              <QuizCard
                key={quiz.id}
                index={i}
                quiz={quiz}
                onEdit={handleEdit}
                onDelete={handleDelete}
              />
            ))}
          </div>

          {quizzes.length === 0 && (
            <div className="text-center py-2 text-zinc-400 bg-white dark:bg-zinc-900 rounded-3xl border border-zinc-100 dark:border-zinc-800 p-4">
              <Sparkles className="mx-auto text-blue-500 mb-2" size={24} />
              <p className="text-lg font-bold text-zinc-700 dark:text-zinc-200 mb-4">
                {t("noQuizzes")}
              </p>
              <Button
                onClick={handleCreateNew}
                className="bg-blue-600 hover:bg-blue-700 text-white font-bold rounded-2xl px-4 h-12 text-sm"
              >
                {t("newQuiz")}
              </Button>
            </div>
          )}
        </div>
      )}

      <CreateQuizDialog
        open={isDialogOpen}
        onOpenChange={setIsDialogOpen}
        onSuccess={refreshQuizzes}
        initialData={selectedQuiz}
      />
    </div>
  );
}
