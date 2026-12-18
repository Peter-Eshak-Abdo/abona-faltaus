"use client";
import PageHeader from "@/components/shell/PageHeader";
import { PageShell, SectionHeading, SurfaceCard } from "@/components/shell/PageShell";
import { Link, useRouter } from "@/i18n/navigation";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ArrowLeft, KeyRound, Loader2, Radio, Trophy, Users } from "lucide-react";
import { toast } from "@/lib/toast";
import { useTranslations } from "next-intl";

export default function ExamPage() {
  const tx = useTranslations("ExamUi");
  const t = useTranslations('Exams');
  const router = useRouter();
  const [examCode, setExamCode] = useState("");
  const [isVerifyingCode, setIsVerifyingCode] = useState(false);

  const handleJoinWithCode = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanCode = examCode.trim();
    if (!cleanCode) {
      toast.error(tx("pleaseEnterTheExamCode"));
      return;
    }

    setIsVerifyingCode(true);
    try {
      const { getQuiz } = await import("@/lib/supabase-utils");
      const quiz = await getQuiz(cleanCode);
      if (quiz) {
        toast.success(tx("quizFound", { title: quiz.title }));
        router.push(`/exam/quiz/quiz/${quiz.id}/join`);
      } else {
        toast.error(tx("theExamCodeIsWrongOr"));
      }
    } catch {
      toast.error(tx("theExamCodeCouldNotBe"));
    } finally {
      setIsVerifyingCode(false);
    }
  };

  return (
    <>
      <PageHeader title={t("title")} subtitle={t("subtitle")} />
      <PageShell className="space-y-4">
        <SurfaceCard>
          <form onSubmit={handleJoinWithCode} className="mx-auto flex max-w-xl flex-col items-center gap-3 sm:flex-row">
            <div className="relative w-full flex-1">
              <KeyRound aria-hidden className="pointer-events-none absolute start-3 top-1/2 size-5 -translate-y-1/2 text-primary-readable" />
              <Input
                value={examCode}
                onChange={(e) => setExamCode(e.target.value)}
                aria-label={tx("enterTheExamCodeEG")}
                placeholder={tx("enterTheExamCodeEG")}
                className="px-11 text-center font-mono font-bold tracking-widest placeholder:font-sans placeholder:tracking-normal"
                dir="ltr"
              />
            </div>
            <Button type="submit" disabled={isVerifyingCode || !examCode.trim()} className="w-full sm:w-auto">
              {isVerifyingCode ? <Loader2 aria-hidden className="animate-spin" /> : null}
              {tx("enterTheExam")}
              <ArrowLeft aria-hidden className="ltr:rotate-180" />
            </Button>
          </form>
        </SurfaceCard>

        <ul className="grid gap-4 md:grid-cols-3">
          {[
            { href: "/exam/exam-settings", icon: <Users />, title: t("groupedTitle"), desc: t("groupedDesc"), cta: t("startGrouped") },
            { href: "/exam/individual-questions", icon: <Trophy />, title: t("individualTitle"), desc: t("individualDesc"), cta: t("startIndividual") },
            { href: "/exam/quiz/dashboard", icon: <Radio />, title: t("kahootTitle"), desc: t("kahootDesc"), cta: t("startKahoot") },
          ].map((c) => (
            <li key={c.href}>
              <SurfaceCard className="flex h-full flex-col gap-3">
                <SectionHeading icon={c.icon}>{c.title}</SectionHeading>
                <p className="flex-1 leading-relaxed text-muted-foreground">{c.desc}</p>
                <Button asChild className="w-full">
                  <Link href={c.href}>{c.cta}</Link>
                </Button>
              </SurfaceCard>
            </li>
          ))}
        </ul>
      </PageShell>
    </>
  );
}
