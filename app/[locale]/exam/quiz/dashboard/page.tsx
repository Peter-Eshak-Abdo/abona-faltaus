"use client";
import { SectionSkeleton } from "@/components/loading/PageSkeleton";
import PageHeader from "@/components/shell/PageHeader";
import { PageShell } from "@/components/shell/PageShell";
import { EmptyState } from "@/components/shell/States";
import { normalizeQuizCode } from "@/lib/normalize-input";
import { useRouter } from "@/i18n/navigation";
import { useEffect, useEffectEvent, useState, useCallback } from "react";
import { getUserQuizzes, deleteQuiz, createQuiz, getQuiz, PUBLIC_QUIZ_COLUMNS as PUBLIC_QUIZ_LIST_COLUMNS } from "@/lib/supabase-utils";
import { supabase } from "@/lib/supabase";
import CreateQuizDialog from "@/components/quiz/CreateQuizDialog";
import type { Quiz } from "@/types/quiz";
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
import { toast } from "@/lib/toast";
import { useLocale, useTranslations } from "next-intl";
import { ReportIssueButton } from "@/components/errors/ReportIssue";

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
  const locale = useLocale();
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
    <>
      <PageHeader
        title={t("title")}
        subtitle={t("subtitle")}
        backHref="/exam"
        width="xl"
        actions={
          <Button onClick={handleCreateNew} aria-label={t("newQuiz")} className="size-11 rounded-full px-0 sm:w-auto sm:px-4">
            <Plus aria-hidden /> <span className="hidden sm:inline">{t("newQuiz")}</span>
          </Button>
        }
      />
      <PageShell width="xl">
      <div className="mb-4 flex flex-wrap items-center gap-2 empty:hidden">
          {!isOnline && (
            <span className="flex items-center gap-2 px-4 py-2 bg-primary/10 text-primary-readable border border-primary/30 rounded-full text-xs font-bold">
              <WifiOff size={13} />
              {t("offline")}
            </span>
          )}
          {pendingCount > 0 && (
            <span className="flex items-center gap-2 px-4 py-2 bg-primary/10 text-primary-readable border border-primary/30 rounded-full text-xs font-bold">
              {t("pendingUpload", { count: pendingCount })}
            </span>
          )}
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
      </div>

      {/* قسم الدخول المباشر بكود المسابقة (8 - 10 أرقام) */}
      <div className="bg-primary/10 p-4 rounded-2xl border border-primary/30 shadow-sm mb-4">
        <div className="max-w-xl mx-auto text-center space-y-2">
          <div className="flex items-center justify-center gap-2 text-primary-readable font-bold text-lg">
            <KeyRound size={20} />
            <h2>{t("enterByCodeTitle")}</h2>
          </div>
          <p className="text-xs text-muted-foreground font-medium">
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
              className="flex-1 px-4 py-2 border-2 border-primary/30 rounded-2xl text-center tracking-[0.2em] font-bold text-lg bg-card text-card-foreground outline-none focus:border-primary min-w-0"
            />
            <Button
              type="submit"
              disabled={isEnteringCode || codeInput.length < 8 || codeInput.length > 10}
              className="bg-primary hover:bg-primary/90 text-primary-foreground font-bold px-4 h-12 rounded-2xl text-sm shadow-sm transition disabled:opacity-50 w-24"
            >
              {isEnteringCode ? t("searching") : t("enterBtn")}
            </Button>
          </form>

          {codeError && (
            <div role="alert" className="mt-4 flex flex-wrap items-center justify-center gap-x-2 text-sm font-bold text-danger">
              {codeError}
              <ReportIssueButton locale={locale} context={{ code: "server.not_found", summary: codeError, component: "quiz/dashboard", action: "join with code" }} />
            </div>
          )}
        </div>
      </div>

      {!isOnline && (
        <div className="mb-4 p-4 bg-primary/10 border border-primary/30 rounded-2xl flex items-center gap-2 text-xs sm:text-sm text-primary-readable">
          <WifiOff size={16} className="shrink-0" />
          <span>{t("offlineNotice")}</span>
        </div>
      )}

      {/* قائمة المسابقات */}
      {loading ? (
        <div role="status" aria-label={t("searching")}>
          <SectionSkeleton variant="cards" />
        </div>
      ) : (
        <div className="space-y-2">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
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
            <EmptyState icon={<Sparkles />} title={t("noQuizzes")} action={<Button onClick={handleCreateNew}>{t("newQuiz")}</Button>} />
          )}
        </div>
      )}

      <CreateQuizDialog
        open={isDialogOpen}
        onOpenChange={setIsDialogOpen}
        onSuccess={refreshQuizzes}
        initialData={selectedQuiz}
      />
      </PageShell>
    </>
  );
}
