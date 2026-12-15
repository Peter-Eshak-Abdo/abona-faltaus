"use client"
import { toast } from "sonner";
import UnavailableCard from "@/components/UnavailableCard";
import { useTranslations } from "next-intl";
import { useRouter } from "@/i18n/navigation";
import Image from "next/image";

import { useState, useEffect, use, useRef } from "react"
import { supabase } from "@/lib/supabase"
import type { Quiz, Group, Saint } from "@/types/quiz"
import { SAINTS_DATA } from "@/lib/saints-data"
import { motion } from "framer-motion"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import BackButton from "@/components/navigation/BackButton"

export default function JoinQuizPage({ params: paramsPromise }: { params: Promise<{ quizId: string }> }) {
  const tx = useTranslations("ExamUi");
  const tr = useTranslations("Resilience");
  const params = use(paramsPromise);
  const quizId = params.quizId;
  const router = useRouter();
  const [quiz, setQuiz] = useState<Quiz | null>(null);
  const [selectedSaint, setSelectedSaint] = useState<Saint | null>(null);
  const [members, setMembers] = useState<string[]>(Array(5).fill(""));
  const [loading, setLoading] = useState(false);
  const [lookup, setLookup] = useState<"loading" | "missing" | "offline">("loading");
  const [attempt, setAttempt] = useState(0);
  const [hasJoined, setHasJoined] = useState(false);
  const [takenSaints, setTakenSaints] = useState<string[]>([]);
  const [takenMembers, setTakenMembers] = useState<string[]>([]);

  const membersSectionRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let active = true;
    const fetchQuiz = async () => {
      const { getQuiz } = await import("@/lib/supabase-utils");
      const data = await getQuiz(quizId);
      if (!active) return;
      if (!data) setLookup(navigator.onLine ? "missing" : "offline");

      if (data) {
        setQuiz(data);
        const actualId = data.id;
        const { data: groupsData } = await supabase.from("quiz_groups").select("group_name, members").eq("quiz_id", actualId);
        if (groupsData) {
          const taken = groupsData as Array<Pick<Group, "group_name" | "members">>;
          setTakenSaints(taken.map((g) => g.group_name));
          setTakenMembers(taken.flatMap((g) => g.members || []));
        }
      }
    };
    fetchQuiz().catch(() => active && setLookup("offline"));

    const groupsChannel = supabase
      .channel(`groups-${quizId}`)
      .on('postgres_changes', {
        event: 'INSERT',
        schema: 'public',
        table: 'quiz_groups',
        filter: `quiz_id=eq.${quizId}`
      }, (payload) => {
        setTakenSaints(prev => [...prev, payload.new.group_name]);
        setTakenMembers(prev => [...prev, ...(payload.new.members || [])]);
      })
      .subscribe();

    const gameChannel = supabase.channel(`game-state-${quizId}`)
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'game_state', filter: `quiz_id=eq.${quizId}` },
        (payload) => {
          const teamId = localStorage.getItem(`team_id_${quizId}`);
          if (payload.new.phase === "question" && teamId) {
            router.push(`/exam/quiz/quiz/${quizId}/play`);
          }
        }
      ).subscribe();

    return () => { active = false; supabase.removeChannel(groupsChannel); supabase.removeChannel(gameChannel); };
  }, [quizId, router, attempt]);

  const handleJoin = async () => {
    if (!selectedSaint) return void toast.error(tx("pleaseChooseATeamNamePatron"));

    // تصفية الأسماء الفارغة
    const filledMembers = members.filter(n => n.trim() !== "");
    if (filledMembers.length === 0) return void toast.error(tx("pleaseEnterAtLeastOneMember"));
    // التحقق من تكرار الأسماء
    const duplicateMembers = filledMembers.filter(m => takenMembers.includes(m));
    if (duplicateMembers.length > 0) {
      return void toast.error(tx("duplicateNames", { names: duplicateMembers.join(', ') }));
    }

    setLoading(true);
    const { data, error } = await supabase
      .from("quiz_groups")
      .insert({
        quiz_id: quizId,
        group_name: selectedSaint.name,
        members: filledMembers,
        saint_image: selectedSaint.src,
        score: 0
      })
      .select().single();

    if (error) {
      console.error("join quiz failed", error);
      toast.error(tr("sendFailed"), { duration: 15_000, action: { label: tr("retry"), onClick: () => void handleJoin() } });
      setLoading(false);
    } else {
      localStorage.setItem(`team_id_${quizId}`, data.id);
      setHasJoined(true);
      setLoading(false);
    }
  };

  // دالة تحديث العدد بقت أبسط بكتير
  const handleCountChange = (newCount: number) => {
    setMembers(prev => {
      if (newCount > prev.length) {
        return [...prev, ...Array(newCount - prev.length).fill("")];
      }
      return prev.slice(0, newCount);
    });
  };

  if (!quiz && lookup !== "loading") {
    return <UnavailableCard what="quiz" reason={lookup} onRetry={() => { setLookup("loading"); setAttempt((n) => n + 1); }} />;
  }

  if (!quiz) return <div role="status" className="p-8 text-center font-bold">{tx("loading2")}</div>;

  if (hasJoined) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center bg-[#46178f] text-white p-4 text-center">
        <motion.div initial={{ scale: 0.8 }} animate={{ scale: 1 }}>
          <div className="bg-white p-4 rounded-full inline-block shadow-xl top-4">
            {selectedSaint && <Image src={selectedSaint.src} width={208} height={288} className="w-52 h-72 rounded-full object-cover" alt={selectedSaint.name} />}
          </div>
          <h1 className="text-4xl font-black mb-4">{tx("wellDoneTeam")}
            <p className="font-bold text-5xl mb-2">{selectedSaint?.name}</p>
            <div className="flex flex-wrap gap-2 justify-center p-2 bg-black/20 rounded-lg overflow-y-auto custom-scrollbar">
              {members?.map((name: string, index: number) => (
                <span key={index} className="bg-white/10 px-4 py-2 rounded text-sm text-slate-300">
                  {name}
                </span>
              ))}
            </div>
          </h1>

          <p className="text-xl opacity-80">{tx("yourTeamHasJoinedGetReady")}</p>
          <div className="mt-6 flex gap-4 justify-center bottom-4">
            {[0, 200, 400].map((delay) => (
              <div key={delay} className="w-16 h-16 bg-white rounded-full animate-bounce" style={{ animationDelay: `${delay}ms` }} />
            ))}
          </div>
        </motion.div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-zinc-50 p-2">
      <Card className="max-w-4xl mx-auto shadow-2xl border-none overflow-hidden">
        <CardHeader className="bg-[#46178f] text-white flex flex-row items-center justify-between py-4 px-6">
          <BackButton
            fallbackUrl="/exam"
            className="p-2 rounded-full bg-white/20 hover:bg-white/30 text-white transition flex items-center justify-center"
            iconSize={18}
            title={tx("backToQuizzes")}
          />
          <CardTitle className="text-3xl sm:text-5xl font-black text-center flex-1">{quiz.title}</CardTitle>
          <div className="w-32" />
        </CardHeader>

        <CardContent className="p-4 space-y-4">
          {/* اختيار الشفيع */}
          <section>
            <h3 className="text-xl font-black mb-4 text-slate-800 flex items-center gap-4">
              <span className="bg-blue-600 text-white w-12 h-16 rounded-full flex items-center justify-center text-xl">1</span>
              {tx("chooseYourTeamSPatronSaint")}
            </h3>
            <div className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-5 gap-2">
              {SAINTS_DATA.map((saint) => {
                const isSelected = selectedSaint?.name === saint.name;
                const isTaken = takenSaints.includes(saint.name) && !isSelected; // تعطيل إذا كان محجوز

                return (
                  <button
                    key={saint.name}
                    disabled={isTaken}
                    onClick={() => {
                      setSelectedSaint(saint);
                      setTimeout(() => membersSectionRef.current?.scrollIntoView({ behavior: "smooth" }), 300);
                    }}
                    className={`flex flex-col items-center rounded-2xl transition-all border-2
                      ${isSelected ? 'border-blue-500 bg-blue-50 scale-105 shadow-md' : 'border-transparent opacity-60 hover:opacity-100'}`}
                  >
                    <Image src={saint.src} width={80} height={128} className="w-20 h-32 rounded-full object-cover mb-2 shadow-sm" alt={saint.name} />
                    <span className="text-xs font-black text-center">{saint.name}</span>
                    {isTaken && <span className="text-[10px] text-red-500 font-bold mt-4">{tx("taken")}</span>}
                  </button>
                );
              })}
            </div>
          </section>

          {/* أسماء الأعضاء */}
          <section ref={membersSectionRef} className="pt-4 border-t">
            <div className="flex justify-between items-center mb-4">
              <h3 className="text-xl font-black text-slate-800 flex items-center gap-2">
                <span className="bg-blue-600 text-white w-12 h-16 rounded-full flex items-center justify-center text-xl">2</span>
                {tx("membersNames")}
              </h3>
              <div className="flex items-center gap-2 bg-slate-100 p-2 rounded-2xl border">
                <button onClick={() => handleCountChange(Math.max(1, members.length - 1))} className="w-8 h-12 bg-white rounded-xl shadow-sm font-black text-xl text-blue-600 hover:bg-blue-50">-</button>
                <span className="font-black text-2xl text-blue-700 w-8 text-center">{members.length}</span>
                <button onClick={() => handleCountChange(Math.min(10, members.length + 1))} className="w-8 h-12 bg-white rounded-xl shadow-sm font-black text-xl text-blue-600 hover:bg-blue-50">+</button>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
              {members.map((name, index) => (
                <motion.div key={index} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }}>
                  <input
                    type="text"
                    placeholder={tx("memberN", { n: index + 1 })}
                    className="w-full p-4 rounded-xl border-2 border-zinc-100 focus:border-blue-500 focus:bg-white outline-none font-bold bg-zinc-50/50 transition-all"
                    value={name}
                    onChange={(e) => {
                      const newMembers = [...members];
                      newMembers[index] = e.target.value;
                      setMembers(newMembers);
                    }}
                  />
                </motion.div>
              ))}
            </div>
          </section>

          <Button
            disabled={loading}
            onClick={handleJoin}
            className="w-full py-4 text-2xl font-black bg-green-400 hover:bg-green-700 rounded-2xl transition-all shadow-[0_8px_0_0_#15803d] active:translate-y-1 active:shadow-none"
          >
            {loading ? tx("joining") : tx("joinNow")}
          </Button>
        </CardContent>
      </Card>
    </div>
  );
}
