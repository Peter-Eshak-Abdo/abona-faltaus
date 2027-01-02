"use client"
import { soundElement, unlockAtFirstTap } from "@/lib/audio/first-tap";
import CopticLoader from "@/components/loading/CopticLoader";
import { Link } from "@/i18n/navigation";
import { useTranslations } from "next-intl";
import Image from "next/image";
import { useState, useEffect, useEffectEvent, useRef } from "react"
import { supabase } from "@/lib/supabase"
import type { Quiz, Group, GameState, GamePhase } from "@/types/quiz"
import { motion, AnimatePresence, animate } from "framer-motion"
import { Button } from "@/components/ui/button"
import { VolumeX, Volume2 } from "lucide-react"

/** Same colours as the answer buttons on the phones (play/page.tsx), in every theme. */
const CHOICE_COLORS = ["bg-red-700", "bg-green-700", "bg-blue-700", "bg-yellow-700"];

const AnimatedNumber = ({ from, to }: { from: number, to: number }) => {
  const nodeRef = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    // ننتظر ثانية قبل ما العداد يبدأ يزيد ليتزامن مع حركة ترتيب الفرق
    const timeout = setTimeout(() => {
      animate(from, to, {
        duration: 1.5,
        onUpdate(v) { if (nodeRef.current) nodeRef.current.textContent = Math.round(v).toString(); }
      });
    }, 1000);
    if (nodeRef.current) nodeRef.current.textContent = from.toString();
    return () => clearTimeout(timeout);
  }, [from, to]);
  return <span ref={nodeRef}>{from}</span>;
};

interface QuizHostGameProps {
  quiz: Quiz;
  groups: Group[];
  gameState: GameState;
}

export default function QuizHostGame({ quiz, groups, gameState: initialGS }: QuizHostGameProps) {
  const tx = useTranslations("ExamUi");
  const [gs, setGs] = useState(initialGS);
  const [timer, setTimer] = useState(0);
  const [answersCount, setAnswersCount] = useState(0);
  const [answerDistribution, setAnswerDistribution] = useState<number[]>([0, 0, 0, 0]); // لحفظ توزيع الإجابات
  const [isIntro, setIsIntro] = useState(true);
  const [isMuted, setIsMuted] = useState(false);
  const [scoreboardRevealed, setScoreboardRevealed] = useState(false);
  const [podiumStep, setPodiumStep] = useState(0);
  // تجميد الاسكور القديم أثناء مقدمة كل سؤال عشان نقارن بيه في السكوربورد
  // (state يتعدّل أثناء الـ render بدل ref يتقري أثناء الـ render)
  const [prevGroups, setPrevGroups] = useState(groups);
  if (gs.phase === 'question' && isIntro && prevGroups !== groups) {
    setPrevGroups(groups);
  }

  // بداية مرحلة جديدة: مقدمة 4 ثواني للسؤال، وإعادة أنيميشن السكوربورد (state يتعدّل أثناء الـ render)
  const phaseKey = `${gs.phase}:${gs.current_question_index}`;
  const [seenPhaseKey, setSeenPhaseKey] = useState<string | null>(null);
  if (phaseKey !== seenPhaseKey) {
    setSeenPhaseKey(phaseKey);
    setScoreboardRevealed(false);
    if (gs.phase === 'question') {
      setIsIntro(true);
      setTimer(4);
    }
  }

  // السكوربورد: نعرض الترتيب القديم أولاً، وبعد ثانية الجديد لتبدأ الحركة
  const displayGroups = gs.phase === 'scoreboard' && !scoreboardRevealed ? prevGroups : groups;

  const currentQuestion = quiz?.questions?.[gs.current_question_index] || null;
  const qTime = currentQuestion?.timeLimit || 20;
  const isMutedRef = useRef(isMuted);
  const audioRef = useRef<HTMLAudioElement>(null);
  const activeAudiosRef = useRef<HTMLAudioElement[]>([]);

  const playAudio = (path: string, loop: boolean = false) => {
    if (typeof window !== "undefined") {
      const audio = soundElement(path);
      audio.loop = loop;
      audio.muted = isMutedRef.current;
      audio.play().catch((e) => console.log("Audio ignored:", e));
      activeAudiosRef.current.push(audio);
      audio.onended = () => {
        activeAudiosRef.current = activeAudiosRef.current.filter(a => a !== audio);
      };
      return audio;
    }
    return null;
  };

  const stopAllMusic = () => {
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.currentTime = 0;
    }
    activeAudiosRef.current.forEach(audio => {
      audio.pause();
      audio.currentTime = 0;
    });
    activeAudiosRef.current = [];
  };

  useEffect(() => unlockAtFirstTap(), []);
  useEffect(() => {
    isMutedRef.current = isMuted;
    if (audioRef.current) audioRef.current.muted = isMuted;
    activeAudiosRef.current.forEach(audio => { audio.muted = isMuted });
  }, [isMuted]);

  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;
    if (gs.phase === 'question' && !isIntro) {
      audio.volume = 0.7;
      if (!audio.src.includes('question-music.mp3')) {
        audio.src = "/sounds/question-music.mp3";
      }
      const playPromise = audio.play();
      if (playPromise !== undefined) {
        playPromise.catch(error => console.log("playback skipped:", error));
      }
    } else stopAllMusic();
  }, [gs.phase, isIntro]);

  const beforeResult = gs.phase === 'result' && gs.current_question_index >= quiz.questions.length - 1 && Boolean(quiz.created_by) && quiz.created_by !== 'guest';

  const goToPhase = async (newPhase: GamePhase, nextIndex?: number) => {
    const updateData: Partial<GameState> = { phase: newPhase, current_question_index: nextIndex ?? gs.current_question_index };
    const { data } = await supabase.from("game_state").update(updateData).eq("quiz_id", quiz.id).select().single();
    if (data) {
      setGs(data);
      if (newPhase === 'question') setAnswersCount(0);
    }
  };

  const handlePhaseEnd = () => {
    stopAllMusic();
    if (gs.phase === 'question') goToPhase('result');
    else if (gs.phase === 'result') {
      if (gs.current_question_index >= quiz.questions.length - 1) goToPhase('final');
      else goToPhase('scoreboard');
    } else if (gs.phase === 'scoreboard') {
      goToPhase('question', gs.current_question_index + 1);
    }
  };

  const onPhaseEnd = useEffectEvent(() => handlePhaseEnd());
  const onTick = useEffectEvent(() => playAudio('/sounds/tick.mp3', false));
  const readTimer = useEffectEvent(() => timer);

  // إدارة التايمر للسؤال: interval واحد لكل مرحلة (مش كل ثانية)، والأصوات خارج الـ state updater
  useEffect(() => {
    if (gs.phase !== 'question') return;
    let left = readTimer();
    if (left <= 0) {
      if (!isIntro) onPhaseEnd();
      return;
    }
    const interval = setInterval(() => {
      left -= 1;
      setTimer(Math.max(0, left));
      if (left <= 5 && left > 0) onTick();
      if (left <= 0) {
        clearInterval(interval);
        if (!isIntro) onPhaseEnd();
      }
    }, 1000);
    return () => clearInterval(interval);
  }, [gs.phase, isIntro]);

  // التخطي التلقائي عند إجابة كل الفرق
  useEffect(() => {
    if (gs.phase === 'question' && !isIntro && groups.length > 0 && answersCount >= groups.length) {
      onPhaseEnd();
    }
  }, [answersCount, groups.length, gs.phase, isIntro]);

  // إعداد التايمر للمرحلة الجديدة
  useEffect(() => {
    if (gs.phase === 'question') {
      const timeout = setTimeout(() => { setIsIntro(false); setTimer(qTime); }, 4000);
      return () => clearTimeout(timeout);
    }
  }, [gs.phase, gs.current_question_index, qTime]);

  // الانتقال التلقائي بعد 5 ثواني للـ Result و Scoreboard
  useEffect(() => {
    // After the last question of a quiz with an owner, the host chooses: announce, or look at the result first.
    if ((gs.phase === 'result' && !beforeResult) || gs.phase === 'scoreboard') {
      const autoSkip = setTimeout(() => {
        onPhaseEnd();
      }, 5000); // 5 ثواني وتنتقل للمرحلة اللي بعدها
      return () => clearTimeout(autoSkip);
    }
  }, [gs.phase, beforeResult]);

  // جلب إحصائيات الإجابات في مرحلة النتيجة
  useEffect(() => {
    if (gs.phase === 'result') {
      const fetchDistribution = async () => {
        const { data } = await supabase
          .from('answers')
          .select('answer_index')
          .eq('quiz_id', quiz.id)
          .eq('question_id', String(gs.current_question_index));

        if (data) {
          const dist = [0, 0, 0, 0];
          for (const { answer_index } of data) if (answer_index in dist) dist[answer_index]++;
          setAnswerDistribution(dist);
        }
      };
      fetchDistribution();
    }
  }, [gs.phase, gs.current_question_index, quiz.id, currentQuestion]);

  // أنيميشن السكوربورد: نعرض القديم أولاً، وبعد ثانية نعرض الجديد لتبدأ الحركة
  useEffect(() => {
    if (gs.phase === 'scoreboard') {
      playAudio('/sounds/score-up.mp3', false);
      const t = setTimeout(() => setScoreboardRevealed(true), 1000);
      return () => clearTimeout(t);
    }
  }, [gs.phase]);

  // تتابع المرحلة النهائية (التشويق)
  useEffect(() => {
    if (gs.phase === 'final') {
      const t1 = setTimeout(() => { setPodiumStep(1); playAudio('/sounds/podium3.mp3', false); }, 5000); // يظهر الثالث
      const t2 = setTimeout(() => { setPodiumStep(2); playAudio('/sounds/podium2.m4a', false); }, 10000); // يظهر الثاني
      const t3 = setTimeout(() => { setPodiumStep(3); playAudio('/sounds/podium1.mp3', true); }, 15000); // يظهر الأول
      return () => { clearTimeout(t1); clearTimeout(t2); clearTimeout(t3); };
    }
  }, [gs.phase]);

  // تتبع عدد الإجابات أثناء السؤال
  useEffect(() => {
    if (!currentQuestion || gs.phase !== 'question') return;
    const fetchInitialAnswers = async () => {
      const { count } = await supabase
        .from('answers')
        .select('*', { count: 'exact', head: true })
        .eq('quiz_id', quiz.id).eq('question_id', gs.current_question_index.toString());
      if (count !== null) setAnswersCount(count);
    };
    fetchInitialAnswers();

    const channel = supabase.channel(`ans-${gs.current_question_index}`)
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'answers', filter: `quiz_id=eq.${quiz.id}` }, (payload) => {
        if (String(payload.new.question_id) === String(gs.current_question_index)) {
          setAnswersCount(prev => prev + 1);
        }
      }).subscribe();
    return () => { supabase.removeChannel(channel); };
  }, [gs.phase, gs.current_question_index, quiz.id, currentQuestion]);

  const progress = gs.phase === 'question' ? Math.min(100, (timer / qTime) * 100) : 100;
  const isDanger = timer < 5 && gs.phase === 'question' && !isIntro;

  if (!currentQuestion && gs.phase !== 'final') return <div className="flex h-app items-center justify-center bg-background"><CopticLoader /></div>;

  // --- شاشة النهاية التشويقية ---
  if (gs.phase === 'final') {
    const winners = [...groups].sort((a, b) => b.score - a.score).slice(0, 3);
    return (
      <div className="h-app w-full bg-card text-foreground p-2 flex flex-col items-center justify-end font-sans pb-4 overflow-hidden relative">
        <AnimatePresence>
          {podiumStep === 0 && (
            <motion.div exit={{ opacity: 0 }} className="absolute inset-0 flex items-center justify-center bg-card z-50">
              <h1 className="text-[6vw] font-black text-primary-readable">{tx("collectingResults")}</h1>
            </motion.div>
          )}
        </AnimatePresence>

        <motion.h1 initial={{ opacity: 0, y: -50 }} animate={{ opacity: podiumStep > 0 ? 1 : 0, y: 0 }} className="text-[6vw] font-black mb-auto mt-4 text-primary-readable z-10">
          {tx("quizChampions")}
        </motion.h1>

        <div className="flex items-end justify-center gap-4 w-full h-[75vh] max-w-7xl z-10">
          {/* المركز الثالث */}
          {winners[2] && (
            <motion.div initial={{ y: "100%" }} animate={{ y: podiumStep >= 1 ? 0 : "100%" }} transition={{ type: "spring", bounce: 0.3 }}
              className="bg-primary w-1/3 p-2 flex flex-col items-center rounded-t-2xl shadow-sm border-t-4 border-transparent" style={{ height: '50%' }}>
              <Image src={winners[2].saint_image || '/images/logo.webp'} alt={winners[2].group_name} width={240} height={280} sizes="7vw" className="w-[6vw] h-[7vw] rounded-full object-cover mb-4 shadow-sm border-2 border-primary-foreground/25" />
              <span className="text-[2vw] font-black text-center truncate w-full">{winners[2].group_name}</span>
              <div className="flex flex-wrap justify-center gap-4 opacity-80 text-[1.5vw]">{winners[2].members?.slice(0, 5).map((m, i: number) => <span key={i}>{m}</span>)}</div>
              <div className="mt-auto text-[5vw] font-black text-primary-foreground">3</div>
              <div className="text-[3vw] font-black text-primary-foreground">{winners[2].score}</div>
            </motion.div>
          )}

          {/* المركز الأول */}
          {winners[0] && (
            <motion.div initial={{ y: "100%" }} animate={{ y: podiumStep >= 3 ? 0 : "100%" }} transition={{ type: "spring", bounce: 0.4 }}
              className="bg-primary w-1/3 p-4 flex flex-col items-center rounded-t-2xl shadow-sm border-t-8 border-transparent z-20" style={{ height: '95%' }}>
              <Image src={winners[0].saint_image || '/images/logo.webp'} alt={winners[0].group_name} width={360} height={400} sizes="10vw" className="w-[9vw] h-[10vw] rounded-full object-cover mb-4 shadow-sm border-4 border-primary-foreground/25" />
              <span className="text-[4vw] font-black text-center truncate w-full drop-shadow-lg">{winners[0].group_name}</span>
              <div className="flex flex-wrap justify-center gap-4 opacity-90 text-[1.8vw]">{winners[0].members?.slice(0, 5).map((m, i: number) => <span key={i}>{m}</span>)}</div>
              <div className="mt-auto text-[8vw] font-black text-primary-foreground drop-shadow-md">1</div>
              <div className="text-[4vw] font-black text-primary-foreground">{winners[0].score}</div>
            </motion.div>
          )}

          {/* المركز الثاني */}
          {winners[1] && (
            <motion.div initial={{ y: "100%" }} animate={{ y: podiumStep >= 2 ? 0 : "100%" }} transition={{ type: "spring", bounce: 0.3 }}
              className="bg-secondary w-1/3 p-4 flex flex-col items-center rounded-t-2xl shadow-sm border-t-4 border-border" style={{ height: '70%' }}>
              <Image src={winners[1].saint_image || '/images/logo.webp'} alt={winners[1].group_name} width={240} height={280} sizes="7vw" className="w-[6vw] h-[7vw] rounded-full object-cover mb-4 shadow-sm border-2 border-border" />
              <span className="text-[3.5vw] font-black text-center truncate w-full">{winners[1].group_name}</span>
              <div className="flex flex-wrap justify-center gap-4 opacity-80 text-[1.5vw]">{winners[1].members?.slice(0, 5).map((m, i: number) => <span key={i}>{m}</span>)}</div>
              <div className="mt-auto text-[7vw] font-black text-foreground">2</div>
              <div className="text-[3vw] font-black text-foreground">{winners[1].score}</div>
            </motion.div>
          )}
        </div>
        <Button onClick={() => window.location.reload()} className="absolute top-4 right-4 bg-muted text-foreground hover:bg-muted h-9 px-4 text-xs rounded-xl">{tx("close")}</Button>
      </div>
    );
  }

  return (
    <div className="h-app w-full bg-primary text-primary-foreground p-4 flex flex-col items-center font-sans overflow-hidden">


      {/* الشريط التقدمي والتايمر في الأعلى */}
      {gs.phase === 'question' && !isIntro && (
        <div className="w-full h-[6vh] bg-primary-foreground/15 rounded-xl mb-4 relative overflow-hidden flex items-center">
          <motion.div
            initial={{ width: "100%" }}
            animate={{
              width: `${progress}%`,
              backgroundColor: timer < 5 ? "#ef4444" : "#10b981",
              x: isDanger ? [0, -5, 5, -5, 0] : 0
            }}
            transition={{ width: { duration: 1, ease: "linear" }, x: { repeat: Infinity, duration: 0.1 } }}
            className="absolute top-0 left-0 h-full"
          />
          <span className="relative z-10 w-full text-center text-[4vh] font-black drop-shadow-[0_2px_2px_rgba(0,0,0,0.8)]">{timer}</span>
        </div>
      )}

      {/* زر التخطي وعدد الإجابات تحت الشريط مباشرة */}
      {gs.phase === 'question' && !isIntro && (
        <div className="w-full flex justify-between items-center px-4 mb-4">
          <div className="absolute top-8 right-8 bg-primary-foreground/15 p-4 rounded-full text-[2.5vh] font-black shadow-lg z-50">
            {gs.current_question_index + 1} / {quiz.questions?.length || 0}
          </div>
          <span className="bg-primary-foreground/15 p-4 rounded-lg text-[3vh] font-black">{tx("answersLabel")} <span className="text-primary-foreground">{answersCount}</span> / {groups.length}</span>
          <Button onClick={handlePhaseEnd} className="bg-card text-foreground hover:bg-muted text-[3vh] h-[6vh] px-4 font-black shadow-sm">{tx("skip")}</Button>
        </div>
      )}

      <AnimatePresence mode="wait">
        {gs.phase === 'question' && (
          <motion.div key="q" className="flex-1 flex flex-col w-full h-full">
            <motion.h1 layout transition={{ duration: 0.5, type: "spring" }}
              className={`flex items-center justify-center text-center font-black leading-tight px-1 drop-shadow-xl ${isIntro ? "flex-1 text-[8vw]" : "h-[30vh] text-[5vw]"}`}>
              {currentQuestion?.text}
            </motion.h1>

            {!isIntro && (
              <motion.div initial={{ opacity: 0, y: 50 }} animate={{ opacity: 1, y: 0 }} className="flex-1 grid grid-cols-2 gap-4 p-4">
                {currentQuestion?.choices.map((opt, i: number) => (
                  <div key={i} className={`rounded-2xl flex items-center justify-center p-1 text-center shadow-sm border-2 border-primary-foreground/25 ${CHOICE_COLORS[i]}`}>
                    <span className="text-[5vw] font-black drop-shadow-lg">{opt}</span>
                  </div>
                ))}
              </motion.div>
            )}
          </motion.div>
        )}

        {/* عرض الإجابة الصحيحة */}
        {gs.phase === 'result' && (
          <motion.div key="r" initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="flex-1 flex flex-col w-full h-full">
            <div className="h-[6vh] flex items-center justify-center">
              <span className="text-[4vw] opacity-80 font-black uppercase tracking-widest text-center">{tx("result")}</span>
            </div>
            <div className="flex-1 grid grid-cols-2 gap-4 p-4 w-full max-w-7xl mx-auto">
              {currentQuestion?.choices.map((opt, i: number) => {
                const isCorrect = i === currentQuestion.correctAnswer;
                return (
                  <motion.div
                    key={i}
                    initial={{ scale: 0.8 }}
                    animate={{
                      scale: isCorrect ? 1.00 : 0.90,
                      opacity: isCorrect ? 1 : 0.6
                    }}
                    className={`relative rounded-2xl flex flex-col items-center justify-center p-1 text-center border-4 transition-all duration-500
                        ${CHOICE_COLORS[i]}
                        ${isCorrect ? 'border-success-foreground/25 shadow-sm z-10' : 'border-transparent shadow-none'}
                      `}
                  >
                    {/* علامة الصح للاختيار الصحيح */}
                    {isCorrect && <div className="absolute -top-4 -right-4 bg-card rounded-full p-2 text-success shadow-xl text-4xl">✅</div>}

                    <span className="text-[3.5vw] font-black drop-shadow-lg mb-4">{opt}</span>

                    {/* عدد الفرق التي اختارت هذه الإجابة */}
                    <div className="bg-success-foreground/15 p-4 rounded-full text-[2vw] font-black flex items-center gap-4 mt-auto">
                      👤 {answerDistribution[i] || 0}
                    </div>
                  </motion.div>
                )
              })}
            </div>
            <div className="p-4 flex flex-wrap justify-start gap-4">
              <Button onClick={handlePhaseEnd} className="h-[6vh] px-4 text-[3vh] font-black bg-card text-foreground hover:bg-muted rounded-full shadow-sm">
                {tx(beforeResult ? "announce" : "next")}
              </Button>
              {beforeResult && (
                <Button asChild className="h-[6vh] px-4 text-[3vh] font-black bg-card text-foreground hover:bg-muted rounded-full shadow-sm">
                  <Link href={`/exam/quiz/quiz/${quiz.id}/review`}>{tx("reviewFirst")}</Link>
                </Button>
              )}
            </div>
          </motion.div>
        )}

        {/* السكوربورد مع الأنيميشن */}
        {gs.phase === 'scoreboard' && (
          <motion.div key="s" initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="flex-1 flex flex-col items-center justify-center w-full max-w-6xl mx-auto p-4">
            <h2 className="text-[5vw] font-black mb-4 text-primary-foreground drop-shadow-lg bg-primary-foreground/15 px-4 py-4 rounded-lg">{tx("scoreboard")}</h2>
            <div className="w-full flex flex-col gap-4 relative">
              <AnimatePresence>
                {[...displayGroups].sort((a, b) => b.score - a.score).slice(0, 5).map((g, i: number) => {
                  const oldGroupData = prevGroups.find((pg) => pg.id === g.id);
                  const oldScore = oldGroupData ? oldGroupData.score : 0;

                  return (
                    <motion.div
                      layout
                      key={g.id}
                      initial={{ x: -50, opacity: 0 }}
                      animate={{ x: 0, opacity: 1 }}
                      transition={{ type: "spring", stiffness: 300, damping: 25 }}
                      className="flex justify-between items-center p-4 rounded-2xl bg-primary-foreground/15 text-[3.5vw] font-black shadow-sm"
                    >
                      <div className="flex items-center gap-4">
                        <span className="bg-primary-foreground/15 w-[5vw] h-[5vw] flex items-center justify-center rounded-full text-primary-foreground">{i + 1}</span>
                        <span>{g.group_name}</span>
                      </div>
                      <span className="text-primary-foreground">
                        <AnimatedNumber from={oldScore} to={g.score} />
                      </span>
                    </motion.div>
                  )
                })}
              </AnimatePresence>
            </div>
            <Button onClick={handlePhaseEnd} className="absolute bottom-6 end-6 h-[8vh] px-4 text-[3vh] font-black bg-card text-foreground hover:bg-muted rounded-full shadow-xl">
              {tx("next")}
            </Button>
          </motion.div>
        )}

        <div className="fixed bottom-4 start-4 z-50">
          <button
            onClick={() => setIsMuted(!isMuted)}
            className="p-4 bg-primary-foreground/15 border-2 border-primary-foreground/25 rounded-full transition-colors shadow-sm"
          >
            {isMuted ? (
              <VolumeX className="text-primary-foreground" size={18} />
            ) : (
              <Volume2 className="text-primary-foreground" size={18} />
            )}
          </button>
          <audio ref={audioRef} src="/sounds/question-music.mp3" loop />
        </div>
      </AnimatePresence>
    </div>
  );
}
