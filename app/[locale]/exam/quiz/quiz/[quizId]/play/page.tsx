"use client"
import CopticLoader from "@/components/loading/CopticLoader";
import { toast } from "@/lib/toast";
import { fetchWithTimeout } from "@/lib/fetch-timeout";
import { useTranslations } from "next-intl";
import { useState, useEffect, use } from "react"
import { supabase } from "@/lib/supabase"
import type { GameState, Group, PublicQuestion } from "@/types/quiz"
import { motion, AnimatePresence } from "framer-motion"

// The four answer colours match the shapes on the host screen, so they stay the same in every theme.
const COLORS = [
  { color: "bg-red-500", icon: "▲", hover: "bg-red-600" },
  { color: "bg-green-500", icon: "■", hover: "bg-green-600" },
  { color: "bg-blue-500", icon: "◆", hover: "bg-blue-600" },
  { color: "bg-yellow-500", icon: "●", hover: "bg-yellow-600" },
]

export default function PlayPage({ params: paramsPromise }: { params: Promise<{ quizId: string }> }) {
  const tx = useTranslations("ExamUi");
  const tr = useTranslations("Resilience");
  const params = use(paramsPromise);
  const quizId = params.quizId;

  const [gameState, setGameState] = useState<GameState | null>(null);
  const [currentQuestion, setCurrentQuestion] = useState<PublicQuestion | null>(null);
  const [hasAnswered, setHasAnswered] = useState(false);
  const [team, setTeam] = useState<Group | null>(null);
  const [timer, setTimer] = useState(0);

  useEffect(() => {
    const teamId = localStorage.getItem(`team_id_${quizId}`);

    const fetchData = async () => {
      try {
        const [resPlay, resTeam] = await Promise.all([
          fetchWithTimeout(`/api/quizzes/${quizId}/play-data`),
          supabase.from("quiz_groups").select("*").eq("id", teamId).single()
        ]);

        if (resTeam.data) setTeam(resTeam.data);
        if (resPlay.ok) {
          const { gameState: gs, currentQuestion: q } = await resPlay.json();
          setGameState(gs);
          if (q) {
            setCurrentQuestion(q);
            setTimer(q.timeLimit + 4);
          }
        }
      } catch (err) {
        console.error("Failed to load play data:", err);
      }
    };

    fetchData();

    const channel = supabase.channel(`game-${quizId}`)
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'game_state', filter: `quiz_id=eq.${quizId}` },
        async (payload) => {
          setGameState(payload.new as GameState);
          setHasAnswered(false);
          try {
            const resPlay = await fetchWithTimeout(`/api/quizzes/${quizId}/play-data`);
            if (resPlay.ok) {
              const { currentQuestion: q } = await resPlay.json();
              if (q) {
                setCurrentQuestion(q);
                setTimer((q?.timeLimit || 20) + 4);
              }
            }
          } catch (err) {
            console.error("Error refreshing question on update:", err);
          }
        }).subscribe();

    // تحديث السكور الخاص بالفريق Live
    const channelTeam = supabase.channel(`t-${teamId}`).on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'quiz_groups', filter: `id=eq.${teamId}` },
      (p) => setTeam(p.new as Group)).subscribe();

    return () => { supabase.removeChannel(channel); supabase.removeChannel(channelTeam); };
  }, [quizId]);

  // تايمر ديناميكي يعتمد على وقت السؤال
  useEffect(() => {
    if (gameState?.phase !== 'question' || timer <= 0) return;
    const interval = setInterval(() => {
      setTimer((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(interval);
  }, [timer, gameState?.phase]);

  const answerNotSent = () => {
    setHasAnswered(false); // the choices come back, so the player can send it again
    toast.error(tr("answerNotSent"));
  };

  const submitAnswer = async (choiceIndex: number) => {
    if (hasAnswered || !gameState || gameState.phase !== 'question' || !team) return;
    setHasAnswered(true);

    const timeTaken = Math.max(0, (currentQuestion?.timeLimit || 20) - timer);

    try {
      const res = await fetchWithTimeout(`/api/quizzes/${quizId}/submit-answer`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          teamId: team.id,
          questionIndex: gameState.current_question_index ?? 0,
          choiceIndex,
          timeTaken,
        }),
      });

      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        console.error("submit-answer failed:", errData);
        // 4xx means the server decided (already answered, time over); 5xx means the answer was not recorded.
        if (res.status >= 500) answerNotSent();
      }
    } catch (err) {
      console.warn("submit-answer unreachable:", err);
      answerNotSent();
    }
  };

  if (!gameState || !currentQuestion) {
    return (
      <div className="min-h-[100dvh] bg-primary flex flex-col items-center justify-center text-primary-foreground p-4 text-center">
        <CopticLoader size="sm" label={tx("waitingForTheRoundToStart")} className="[&_p]:text-primary-foreground [&_svg]:text-primary-foreground" />
        <p className="text-primary-foreground text-xs mt-2">{tx("checkThatTheHostHasStarted")}</p>
      </div>
    );
  }

  if (gameState?.phase === 'final') {
    return (
      <div className="min-h-[100dvh] bg-primary text-primary-foreground flex flex-col items-center justify-center p-4 text-center font-sans">
        <h2 className="text-2xl sm:text-4xl font-black mb-2 text-primary-foreground">{tx("theQuizIsOver")}</h2>
        <div className="bg-primary-foreground/15 p-4 rounded-2xl w-full max-w-sm border border-primary-foreground/25 shadow-sm">
          <p className="text-xl font-black mb-2">{team?.group_name}</p>
          <div className="flex flex-wrap gap-1.5 justify-center p-2 bg-primary-foreground/15 rounded-xl mb-2">
            {team?.members?.map((name: string, i: number) => (
              <span key={i} className="bg-primary-foreground/15 px-2 py-1 rounded text-xs font-bold">{name}</span>
            ))}
          </div>
          <p className="text-4xl font-black text-primary-foreground shadow-sm leading-none">{team?.score}</p>
          <p className="text-xs font-bold opacity-60 mt-1">{tx("points")}</p>
        </div>
      </div>
    );
  }
  // اللاعب ينتظر 3 ثواني قبل ظهور الأزرار
  const showButtons = timer <= (currentQuestion?.timeLimit || 20);

  return (
    <div className="min-h-[100dvh] w-full font-sans p-2 sm:p-4 overflow-hidden flex flex-col justify-center">
      <AnimatePresence mode="wait">
        {gameState?.phase === 'question' && !hasAnswered ? (
          showButtons ? (
            <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="h-[80dvh] grid grid-cols-2 gap-1 sm:gap-2">
              {COLORS.slice(0, currentQuestion?.choices?.length).map((c, i) => (
                <button key={i} onClick={() => submitAnswer(i)} className={`${c.color} flex items-center justify-center rounded-2xl active:scale-95 transition-transform shadow-sm`}>
                  <span className="text-6xl text-white drop-shadow-lg sm:text-8xl">{c.icon}</span>
                </button>
              ))}
            </motion.div>
          ) : (
            <div className="h-full flex flex-col items-center justify-center text-foreground py-4">
              <CopticLoader size="sm" label={tx("readTheQuestion")} />
            </div>
          )
        ) : (
          <div className="h-full flex flex-col items-center justify-center text-primary-foreground bg-primary rounded-2xl p-6 py-8">
            <h2 className="text-2xl sm:text-4xl font-black">{hasAnswered ? tx("sent") : tx("getReady")}</h2>
            <p className="text-sm sm:text-base opacity-60 mt-2 font-bold">{tx("lookAtTheMainScreen")}</p>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}
