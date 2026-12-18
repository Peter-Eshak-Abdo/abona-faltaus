"use client"
import PageSkeleton from "@/components/loading/PageSkeleton";
import PageHeader from "@/components/shell/PageHeader";
import { PageShell, SurfaceCard } from "@/components/shell/PageShell";
import { toast } from "@/lib/toast";
import UnavailableCard from "@/components/UnavailableCard";
import { useTranslations } from "next-intl";
import { useRouter } from "@/i18n/navigation";
import Image from "next/image";

import { useState, useEffect, use, useRef } from "react"
import { supabase } from "@/lib/supabase"
import type { Quiz, Group, Saint } from "@/types/quiz"
import { SAINTS_DATA } from "@/lib/saints-data"
import { motion } from "framer-motion"
import { Button } from "@/components/ui/button"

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

  if (!quiz) return <PageSkeleton variant="form" title={tx("loading2")} backHref="/exam" />;

  if (hasJoined) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center bg-primary text-primary-foreground p-4 text-center">
        <motion.div initial={{ scale: 0.8 }} animate={{ scale: 1 }}>
          <div className="bg-card p-4 rounded-full inline-block shadow-sm mb-4">
            {selectedSaint && <Image src={selectedSaint.src} width={208} height={288} className="w-52 h-72 rounded-full object-cover" alt={selectedSaint.name} />}
          </div>
          <h1 className="font-heading mb-4 text-3xl font-bold sm:text-4xl">
            {tx("wellDoneTeam")} <span className="block text-4xl sm:text-5xl">{selectedSaint?.name}</span>
          </h1>
            <div className="flex flex-wrap gap-2 justify-center p-2 bg-primary-foreground/15 rounded-lg overflow-y-auto custom-scrollbar">
              {members?.map((name: string, index: number) => (
                <span key={index} className="bg-primary-foreground/15 px-4 py-2 rounded text-sm text-primary-foreground">
                  {name}
                </span>
              ))}
            </div>

          <p className="text-xl">{tx("yourTeamHasJoinedGetReady")}</p>
          <div className="mt-6 flex gap-4 justify-center">
            {[0, 200, 400].map((delay) => (
              <div key={delay} className="size-4 animate-bounce rounded-full bg-card" style={{ animationDelay: `${delay}ms` }} />
            ))}
          </div>
        </motion.div>
      </div>
    );
  }

  return (
    <>
      <PageHeader title={quiz.title} backHref="/exam" width="lg" />
      <PageShell>
        <SurfaceCard className="space-y-4">
          {/* اختيار الشفيع */}
          <section>
            <h3 className="text-xl font-black mb-4 text-foreground flex items-center gap-4">
              <span className="grid size-8 shrink-0 place-items-center rounded-full bg-primary text-base text-primary-foreground">1</span>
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
                      ${isSelected ? 'border-primary bg-primary/10 shadow-sm' : 'border-transparent hover:border-border disabled:opacity-50'}`}
                  >
                    <Image src={saint.src} width={80} height={128} className="w-20 h-32 rounded-full object-cover mb-2 shadow-sm" alt={saint.name} />
                    <span className="text-xs font-black text-center">{saint.name}</span>
                    {isTaken && <span className="text-xs text-danger font-bold">{tx("taken")}</span>}
                  </button>
                );
              })}
            </div>
          </section>

          {/* أسماء الأعضاء */}
          <section ref={membersSectionRef} className="pt-4 border-t">
            <div className="flex justify-between items-center mb-4">
              <h3 className="text-xl font-black text-foreground flex items-center gap-2">
                <span className="grid size-8 shrink-0 place-items-center rounded-full bg-primary text-base text-primary-foreground">2</span>
                {tx("membersNames")}
              </h3>
              <div className="flex items-center gap-2 bg-muted p-2 rounded-2xl border">
                <button onClick={() => handleCountChange(Math.max(1, members.length - 1))} className="size-11 bg-card rounded-xl shadow-sm font-black text-xl text-primary-readable hover:bg-primary/15">-</button>
                <span className="font-black text-2xl text-primary-readable w-8 text-center">{members.length}</span>
                <button onClick={() => handleCountChange(Math.min(10, members.length + 1))} className="size-11 bg-card rounded-xl shadow-sm font-black text-xl text-primary-readable hover:bg-primary/15">+</button>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
              {members.map((name, index) => (
                <motion.div key={index} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }}>
                  <input
                    type="text"
                    placeholder={tx("memberN", { n: index + 1 })}
                    className="w-full p-4 rounded-xl border-2 border-border focus:border-primary focus:bg-muted outline-none font-bold bg-muted transition-all"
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
            className="w-full h-14 text-xl"
          >
            {loading ? tx("joining") : tx("joinNow")}
          </Button>
        </SurfaceCard>
      </PageShell>
    </>
  );
}
