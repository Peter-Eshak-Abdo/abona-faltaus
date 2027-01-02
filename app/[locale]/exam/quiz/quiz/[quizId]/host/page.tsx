"use client"
import PageSkeleton from "@/components/loading/PageSkeleton";
import PageHeader from "@/components/shell/PageHeader";
import { PageShell, SurfaceCard } from "@/components/shell/PageShell";
import { Link } from "@/i18n/navigation";
import { fetchWithTimeout } from "@/lib/fetch-timeout";
import { copyWithToast } from "@/lib/share";
import { useLocale, useTranslations } from "next-intl";
import { ReportIssueButton } from "@/components/errors/ReportIssue";
import { useEffect, useEffectEvent, useState, use } from "react"
import { supabase } from "@/lib/supabase"
import { GroupsSection } from "@/components/quiz/GroupsSection"
import QRCodeSection from "@/components/quiz/QRCodeSection"
import { QuizStats } from "@/components/quiz/QuizStats"
import { Button } from "@/components/ui/button"
import { ListChecks, Play, Loader2, RefreshCcw, KeyRound, ShieldAlert } from "lucide-react"
import QuizHostGame from "@/components/quiz/QuizHostGame"
import type { Quiz, Group, GameState } from "@/types/quiz"
import { toast } from "@/lib/toast"

export default function HostPage({ params: paramsPromise }: { params: Promise<{ quizId: string }> }) {
  const tx = useTranslations("ExamUi");
  const locale = useLocale();
  const params = use(paramsPromise);
  const quizId = params.quizId;

  const [quiz, setQuiz] = useState<Quiz | null>(null);
  const [groups, setGroups] = useState<Group[]>([]);
  const [gameState, setGameState] = useState<GameState | null>(null);
  const [isStarted, setIsStarted] = useState(false);
  const [loading, setLoading] = useState(true);

  // حالة التحقق من كود المسؤول (Admin Host Code)
  const [isAuthorized, setIsAuthorized] = useState(false);
  const [enteredCode, setEnteredCode] = useState("");
  const [isVerifying, setIsVerifying] = useState(false);
  const [verifyError, setVerifyError] = useState("");

  // The host view needs the answer key; only /host-data returns it (the owner's session, or the code of a guest quiz).
  const loadHostQuiz = async (targetQuizId: string, code: string | null) => {
    try {
      const res = await fetchWithTimeout(`/api/quizzes/${targetQuizId}/host-data`, {
        headers: code ? { "x-quiz-code": code } : undefined,
        cache: "no-store",
      });
      if (!res.ok) return null;
      return await res.json();
    } catch {
      return null;
    }
  };

  // دالة التحقق من كود الاستضافة
  const verifyHostCode = async (codeToVerify: string, targetQuizId: string) => {
    if (!codeToVerify.trim()) return;
    setIsVerifying(true);
    setVerifyError("");
    try {
      const hostQuiz = await loadHostQuiz(targetQuizId, codeToVerify.trim());
      if (hostQuiz) {
        setQuiz(hostQuiz);
        setIsAuthorized(true);
        sessionStorage.setItem(`quiz_host_code_${targetQuizId}`, codeToVerify.trim());
        toast.success(tx("hostCodeAccepted"));
      } else {
        setVerifyError(tx("theHostCodeIsWrongPlease"));
      }
    } catch {
      setVerifyError(tx("theCodeCouldNotBeChecked"));
    } finally {
      setIsVerifying(false);
    }
  };

  // دالة جلب البيانات (دمجنا فيها كل حاجة)
  const refreshAllData = async () => {
    try {
      setLoading(true);
      const { getQuiz } = await import("@/lib/supabase-utils");
      const qData = await getQuiz(quizId);

      if (qData) {
        setQuiz(qData);
        const actualQuizId = qData.id;

        // Authorisation is decided by the server (owner session, stored quiz code, or open legacy quiz);
        // on success it also returns the questions WITH the answer key, which the public read lacks.
        const storedCode = sessionStorage.getItem(`quiz_host_code_${actualQuizId}`);
        const hostQuiz = await loadHostQuiz(actualQuizId, storedCode);
        if (hostQuiz) {
          setQuiz(hostQuiz);
          setIsAuthorized(true);
        }

        // جلب حالة اللعبة والفرق
        const { data: gs } = await supabase.from("game_state").select("*").eq("quiz_id", actualQuizId).single();
        setGameState(gs);

        const { data: grps } = await supabase.from("quiz_groups").select("*").eq("quiz_id", actualQuizId).limit(200);
        setGroups(grps || []);
      }

    } catch (err) {
      console.error("Fetch Error:", err);
    } finally {
      setLoading(false);
    }
  };

  const actualQuizId = quiz?.id || quizId;
  const hasOwner = Boolean(quiz?.created_by) && quiz?.created_by !== "guest";

  const refreshAllDataEvent = useEffectEvent(refreshAllData);
  // الاستدعاء عند فتح الصفحة
  useEffect(() => {
    refreshAllDataEvent();

    // مراقبة الفرق
    const groupsChannel = supabase.channel(`groups-${actualQuizId}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'quiz_groups', filter: `quiz_id=eq.${actualQuizId}` },
        () => {
          supabase.from("quiz_groups").select("*").eq("quiz_id", actualQuizId).limit(200).then((res) => setGroups(res.data || []));
        })
      .subscribe();

    // 2. جديد: مراقبة حالة اللعبة (Game State)
    const gameStateChannel = supabase.channel(`state-${actualQuizId}`)
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'game_state', filter: `quiz_id=eq.${actualQuizId}` },
        (payload) => {
          setGameState(payload.new as GameState);
        })
      .subscribe();

    return () => {
      supabase.removeChannel(groupsChannel);
      supabase.removeChannel(gameStateChannel);
    };
  }, [actualQuizId]);

  // دالة حذف الفريق
  const handleDeleteGroup = async (id: string, name: string) => {
    if (!confirm(tx("kickTeam", { name }))) return;
    const { error } = await supabase.from("quiz_groups").delete().eq("id", id);
    if (!error) setGroups(prev => prev.filter(g => g.id !== id));
  };

  // دالة البدء
  const handleStart = async () => {
    if (!quiz?.questions?.length) return void toast.error(tx("noQuestionsAreLoaded"));
    if (groups.length === 0) return void toast.error(tx("atLeastOneTeamMustJoin"));
    const newState = { is_active: true, phase: 'question' as const, current_question_index: 0 };

    // تحديث قاعدة البيانات
    const { error } = await supabase.from("game_state").update(newState).eq("quiz_id", actualQuizId);

    if (!error) {
      // تحديث الحالة محلياً عشان QuizHostGame يستلم البيانات الجديدة فوراً
      setGameState((prev) => (prev ? { ...prev, ...newState } : prev));
      setIsStarted(true);
    }
  };

  // دالة التصفير
  const handleReset = async () => {
    if (!confirm(tx("resetTheQuiz"))) return;
    setLoading(true);
    await supabase.from("answers").delete().eq("quiz_id", actualQuizId);
    await supabase.from("quiz_groups").delete().eq("quiz_id", actualQuizId);
    await supabase.from("game_state").update({ phase: 'lobby', is_active: false, current_question_index: 0 }).eq("quiz_id", actualQuizId);
    window.location.reload();
  };

  if (loading) return <PageSkeleton variant="cards" width="xl" title={tx("loading2")} backHref="/exam/quiz/dashboard" />;

  // A quiz with an owner is run from its creator's account (the database accepts nobody else either).
  if (!isAuthorized && quiz?.created_by && quiz.created_by !== "guest") {
    return (
      <>
        <PageHeader title={tx("quizHostSignIn")} backHref="/exam/quiz/dashboard" width="sm" />
        <PageShell width="sm">
          <SurfaceCard className="space-y-4 text-center">
            <div aria-hidden className="mx-auto grid size-16 place-items-center rounded-2xl bg-primary/10 text-primary-readable">
              <KeyRound className="size-7" />
            </div>
            <p className="leading-relaxed text-muted-foreground">{tx("hostIsTheCreator", { title: quiz.title })}</p>
            <div className="flex flex-wrap justify-center gap-2">
              <Button asChild><Link href={`/auth/signin?next=${encodeURIComponent(`/exam/quiz/quiz/${actualQuizId}/host`)}`}>{tx("signInAsCreator")}</Link></Button>
              <Button asChild variant="outline"><Link href={`/exam/quiz/quiz/${actualQuizId}/join`}>{tx("joinAsTeam")}</Link></Button>
            </div>
          </SurfaceCard>
        </PageShell>
      </>
    );
  }

  // شاشة طلب كود المسؤول إذا لم يكن مسجل دخول أو مصرحاً له
  if (!isAuthorized && quiz?.admin_code) {
    return (
      <>
        <PageHeader title={tx("quizHostSignIn")} backHref="/exam/quiz/dashboard" width="sm" />
        <PageShell width="sm">
        <SurfaceCard className="space-y-4 text-center">
          <div aria-hidden className="mx-auto grid size-16 place-items-center rounded-2xl bg-primary/10 text-primary-readable">
            <KeyRound className="size-7" />
          </div>

          <p className="leading-relaxed text-muted-foreground">
              {tx("enterHostCodeFor", { title: quiz?.title ?? "" })}
            </p>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              verifyHostCode(enteredCode, actualQuizId);
            }}
            className="space-y-4"
          >
            <div>
              <input
                type="text"
                value={enteredCode}
                onChange={(e) => setEnteredCode(e.target.value)}
                placeholder={tx("enterTheHostCode")}
                className="w-full rounded-xl border border-input bg-card px-4 py-2 text-center font-mono text-xl uppercase tracking-widest text-card-foreground outline-none placeholder:font-sans placeholder:text-base placeholder:normal-case placeholder:tracking-normal placeholder:text-muted-foreground focus:ring-2 focus:ring-ring"
                autoFocus
              />
              {verifyError && (
                <div role="alert" className="mt-2 flex flex-wrap items-center justify-center gap-x-2 text-sm font-bold text-danger">
                  <ShieldAlert aria-hidden className="size-5" />
                  {verifyError}
                  <ReportIssueButton locale={locale} context={{ code: "server.forbidden", summary: verifyError, component: "quiz/host", action: "enter the host code" }} />
                </div>
              )}
            </div>

            <Button
              type="submit"
              disabled={isVerifying || !enteredCode.trim()}
              className="w-full"
            >
              {isVerifying ? <Loader2 className="size-5 animate-spin" /> : tx("enterAsHost")}
            </Button>
          </form>
        </SurfaceCard>
        </PageShell>
      </>
    );
  }

  if (isStarted && quiz && gameState) return <QuizHostGame quiz={quiz} groups={groups} gameState={gameState} />;

  return (
    <>
      <PageHeader title={quiz?.title ?? ""} backHref="/exam/quiz/dashboard" width="xl" />
      <PageShell width="xl">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-border bg-card p-3 shadow-sm">
        <div className="flex flex-wrap items-center gap-2">
          {quiz?.code && (
            <div className="flex items-center gap-1 bg-primary border border-transparent px-4 py-1 rounded-2xl">
              <span className="text-xs text-primary-foreground font-bold">{tx("quizCode")}</span>
              <span className="text-lg sm:text-xl font-black font-mono tracking-widest text-primary-foreground" dir="ltr">{quiz.code}</span>
              <button
                onClick={() => {
                  if (!quiz.code) return;
                  void copyWithToast(quiz.code, tx("codeCopied", { code: quiz.code }));
                }}
                className="min-h-9 rounded-lg bg-primary-foreground/15 px-3 text-sm font-bold text-primary-foreground hover:bg-primary-foreground/25"
              >
                {tx("copy")}
              </button>
            </div>
          )}
        </div>
        <div className="flex gap-2 items-center">
          <Button
            onClick={handleReset}
            variant="destructive"
            className="h-12 px-4 text-xs font-bold bg-danger/10 text-danger border border-danger/30 hover:bg-danger/15 rounded-2xl transition-all"
          >
            <RefreshCcw className="size-5" />
            <span>{tx("reset")}</span>
          </Button>
          {hasOwner && (
            <Button asChild variant="outline" className="h-12 rounded-2xl px-4 text-sm font-bold">
              <Link href={`/exam/quiz/quiz/${actualQuizId}/review`}><ListChecks className="size-5" /> {tx("reviewResult")}</Link>
            </Button>
          )}
          {/* Back from the review, or after the page was closed: the game goes on where it was. */}
          {gameState?.is_active && gameState.phase && ["question", "result", "scoreboard", "final"].includes(gameState.phase) && (
            <Button onClick={() => setIsStarted(true)} className="h-12 rounded-2xl px-4 text-sm font-bold">
              <Play className="size-5 fill-current" /> {tx(gameState.phase === "final" ? "showFinal" : "continueQuiz")}
            </Button>
          )}
          <Button
            onClick={handleStart}
            className="h-12 px-4 text-sm bg-success hover:bg-success/90 text-success-foreground font-bold rounded-2xl shadow-sm transition-all"
          >
            <Play className="size-5 fill-current" />
            <span>{tx("startNow")}</span>
          </Button>
        </div>
      </div>

      <div className="grid grid-cols-12 gap-2 sm:gap-2">
        <div className="col-span-12 lg:col-span-4 xl:col-span-3 flex flex-col gap-2">
          <QuizStats quiz={quiz} groups={groups} />
          <QRCodeSection quizId={actualQuizId} />
        </div>

        <div className="col-span-12 lg:col-span-8 xl:col-span-9 bg-card border border-border rounded-2xl p-4 sm:p-4 min-h-[300px] shadow-sm">
          <h2 className="text-xl sm:text-2xl font-bold pb-2 mb-2 border-b border-border text-primary-readable">
            {tx("teamsOnline", { count: groups.length })}
          </h2>
          <GroupsSection groups={groups} handleDeleteGroup={handleDeleteGroup} />
        </div>
      </div>
      </PageShell>
    </>
  );
}
