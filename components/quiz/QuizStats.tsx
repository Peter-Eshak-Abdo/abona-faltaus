"use client"
import { useTranslations } from "next-intl";
import { Clock, HelpCircle, Users, Trophy } from "lucide-react"
import type { Quiz, Group } from "@/types/quiz"

export function QuizStats({ quiz, groups }: { quiz: Quiz | null; groups: Group[] }) {
  const tx = useTranslations("ExamUi");
  // حساب إجمالي الدقائق بناءً على وقت كل سؤال
  const totalSeconds = quiz?.questions?.reduce((acc, q) => acc + (q.timeLimit || 20), 0) || 0;
  const totalMinutes = Math.ceil(totalSeconds / 60);

  const stats = [
    { label: tx("questions2"), value: quiz?.questions?.length || 0, icon: HelpCircle, color: "bg-blue-500" },
    { label: tx("teams"), value: groups.length, icon: Users, color: "bg-green-500" },
    { label: tx("members"), value: groups.reduce((acc, g) => acc + (g.members?.length || 0), 0), icon: Trophy, color: "bg-purple-500" },
    { label: tx("minutesApprox"), value: totalMinutes, icon: Clock, color: "bg-orange-500" },
  ]

  return (
    <div className="grid grid-cols-4 gap-4 p-2 bg-white/5 rounded-xl border border-white/10">
      {stats.map((stat, i) => (
        <div key={i} className="flex flex-col items-center p-2 rounded-lg bg-black/20">
          <stat.icon className="w-12 h-12 mb-2 text-slate-400" />
          <span className="text-2xl font-black text-white leading-none">{stat.value}</span>
          <span className="text-2xl text-slate-400 font-bold mt-2">{stat.label}</span>
        </div>
      ))}
    </div>
  )
}
