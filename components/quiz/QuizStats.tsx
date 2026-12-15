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
    { label: tx("questions2"), value: quiz?.questions?.length || 0, icon: HelpCircle },
    { label: tx("teams"), value: groups.length, icon: Users },
    { label: tx("members"), value: groups.reduce((acc, g) => acc + (g.members?.length || 0), 0), icon: Trophy },
    { label: tx("minutesApprox"), value: totalMinutes, icon: Clock },
  ]

  return (
    <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
      {stats.map((stat, i) => (
        <div key={i} className="flex flex-col items-center rounded-2xl border border-border bg-card p-3">
          <stat.icon className="mb-1 size-5 text-primary-readable" />
          <span className="text-2xl font-black text-foreground leading-none">{stat.value}</span>
          <span className="mt-1 text-sm font-medium text-muted-foreground">{stat.label}</span>
        </div>
      ))}
    </div>
  )
}
