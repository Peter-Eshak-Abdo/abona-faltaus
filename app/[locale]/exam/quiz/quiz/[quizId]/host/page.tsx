"use client"
import { fetchWithTimeout } from "@/lib/fetch-timeout";
import { copyWithToast } from "@/lib/share";
import { useTranslations } from "next-intl";
import { useEffect, useEffectEvent, useState, use } from "react"
import { supabase } from "@/lib/supabase"
import { GroupsSection } from "@/components/quiz/GroupsSection"
import QRCodeSection from "@/components/quiz/QRCodeSection"
import { QuizStats } from "@/components/quiz/QuizStats"
import { Button } from "@/components/ui/button"
import { Play, Loader2, RefreshCcw, KeyRound, ShieldAlert } from "lucide-react"
import QuizHostGame from "@/components/quiz/QuizHostGame"
import type { Quiz, Group, GameState } from "@/types/quiz"
import { toast } from "sonner"
import BackButton from "@/components/navigation/BackButton"

export default function HostPage({ params: paramsPromise }: { params: Promise<{ quizId: string }> }) {
  const tx = useTranslations("ExamUi");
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

  // The host view needs the answer key; only /host-data returns it (owner session or quiz code).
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
      const res = await fetchWithTimeout(`/api/quizzes/verify-admin-code?quizId=${targetQuizId}&code=${encodeURIComponent(codeToVerify.trim())}`);
      const data = await res.json();
      const hostQuiz = data.valid ? await loadHostQuiz(targetQuizId, codeToVerify.trim()) : null;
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

  if (loading) return <div className="h-screen flex items-center justify-center bg-[#1a0b2e]"><Loader2 className="animate-spin text-purple-500" /></div>;

  // شاشة طلب كود المسؤول إذا لم يكن مسجل دخول أو مصرحاً له
  if (!isAuthorized && quiz?.admin_code) {
    return (
      <div className="min-h-screen bg-[#130722] text-white flex items-center justify-center p-4">
        <div className="bg-white/5 border border-purple-500/30 rounded-3xl p-4 sm:p-4 max-w-md w-full shadow-2xl backdrop-blur-xl text-center space-y-4">
          <div className="w-16 h-16 bg-purple-600/20 text-purple-400 rounded-2xl flex items-center justify-center mx-auto border border-purple-500/30 shadow-inner">
            <KeyRound className="w-12 h-12" />
          </div>

          <div className="space-y-2">
            <h2 className="text-2xl font-black text-purple-100">{tx("quizHostSignIn")}</h2>
            <p className="text-sm text-purple-300">
              {tx("enterHostCodeFor", { title: quiz?.title ?? "" })}
            </p>
          </div>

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
                className="w-full text-center text-xl font-mono uppercase tracking-widest bg-purple-950/60 border border-purple-500/40 rounded-2xl py-2 px-4 text-white placeholder-purple-400/50 outline-none focus:border-purple-400 focus:ring-2 focus:ring-purple-400/20 transition-all"
                autoFocus
              />
              {verifyError && (
                <p className="text-xs text-red-400 font-bold mt-8 flex items-center justify-center gap-4">
                  <ShieldAlert className="w-12 h-12" />
                  {verifyError}
                </p>
              )}
            </div>

            <Button
              type="submit"
              disabled={isVerifying || !enteredCode.trim()}
              className="w-full h-48 bg-purple-600 hover:bg-purple-700 text-white font-bold rounded-2xl shadow-lg shadow-purple-600/30 transition-all text-base"
            >
              {isVerifying ? <Loader2 className="w-16 h-16 animate-spin" /> : tx("enterAsHost")}
            </Button>
          </form>
        </div>
      </div>
    );
  }

  if (isStarted && quiz && gameState) return <QuizHostGame quiz={quiz} groups={groups} gameState={gameState} />;

  return (
    <div className="min-h-screen bg-[#130722] text-white p-4 sm:p-4 font-sans">
      <div className="flex justify-between items-center bg-white/5 backdrop-blur-md rounded-3xl p-4 sm:p-4 mb-2 border border-white/10 shadow-2xl flex-wrap gap-2">
        <div className="flex items-center gap-2 flex-wrap">
          <BackButton
            fallbackUrl="/exam/quiz/dashboard"
            className="p-2 bg-white/10 hover:bg-white/20 text-purple-200 rounded-2xl transition border border-purple-500/20 flex items-center justify-center"
            iconSize={18}
            title={tx("backToTheDashboard")}
          />
          <h1 className="text-2xl sm:text-4xl font-black text-purple-200">{quiz?.title}</h1>
          {quiz?.code && (
            <div className="flex items-center gap-1 bg-purple-950/80 border border-purple-500/30 px-4 py-1 rounded-2xl shadow-inner">
              <span className="text-xs text-purple-300 font-bold">{tx("quizCode")}</span>
              <span className="text-lg sm:text-xl font-black font-mono tracking-widest text-white" dir="ltr">{quiz.code}</span>
              <button
                onClick={() => {
                  if (!quiz.code) return;
                  void copyWithToast(quiz.code, tx("codeCopied", { code: quiz.code }));
                }}
                className="text-xs bg-purple-700 hover:bg-purple-600 px-2 py-1 rounded-lg text-white font-bold transition-colors"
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
            className="h-12 px-4 text-xs font-bold bg-red-500/10 text-red-400 border border-red-500/20 hover:bg-red-500/20 rounded-2xl transition-all"
          >
            <RefreshCcw className="w-12 h-12 ml-2" />
            <span>{tx("reset")}</span>
          </Button>
          <Button
            onClick={handleStart}
            className="h-12 px-4 text-sm bg-green-600 hover:bg-green-700 text-white font-bold rounded-2xl shadow-lg shadow-green-600/30 hover:scale-105 active:scale-95 transition-all"
          >
            <Play className="w-12 h-12 ml-2 fill-current" />
            <span>{tx("startNow")}</span>
          </Button>
        </div>
      </div>

      <div className="grid grid-cols-12 gap-2 sm:gap-2">
        <div className="col-span-12 lg:col-span-4 xl:col-span-3 flex flex-col gap-2">
          <QuizStats quiz={quiz} groups={groups} />
          <QRCodeSection quizId={actualQuizId} />
        </div>

        <div className="col-span-12 lg:col-span-8 xl:col-span-9 bg-white/5 border border-white/10 rounded-3xl p-4 sm:p-4 min-h-[300px] shadow-xl">
          <h2 className="text-xl sm:text-2xl font-bold pb-2 mb-2 border-b border-white/10 text-purple-200">
            {tx("teamsOnline", { count: groups.length })}
          </h2>
          <GroupsSection groups={groups} handleDeleteGroup={handleDeleteGroup} />
        </div>
      </div>
    </div>
  );
}
