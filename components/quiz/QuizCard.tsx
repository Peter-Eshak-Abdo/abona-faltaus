"use client";
import { copyWithToast } from "@/lib/share";
import { dateLocale } from "@/lib/date-locale";
import { useLocale, useTranslations } from "next-intl";
import { Link, useRouter } from "@/i18n/navigation";
import { useState } from "react";
import { Quiz } from "@/types/quiz";
import { Button } from "@/components/ui/button";
import { ListChecks, Play, Edit3, Trash2, Clock, Eye, X, Check, Calendar } from "lucide-react";
import { useModalA11y } from "@/lib/use-modal-a11y";

// مكون مصغر لعرض المراجعة السريعة
function QuickPreviewModal({ quiz, onClose }: { quiz: Quiz, onClose: () => void }) {
  const tx = useTranslations("ExamUi");
  const dialogRef = useModalA11y(onClose, tx("quickReviewOfTheQuiz"));
  const [showAns, setShowAns] = useState(false);
  return (
    <div ref={dialogRef} className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-3">
      <div className="flex max-h-[90dvh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl border border-border bg-card text-card-foreground shadow-sm">
        <div className="flex items-center justify-between gap-2 border-b border-border p-3">
          <h2 className="min-w-0 truncate font-heading text-lg font-bold">{tx("reviewOf", { title: quiz.title })}</h2>
          <div className="flex shrink-0 gap-2">
            <Button onClick={() => setShowAns(!showAns)} variant="secondary">
              {showAns ? tx("hideAnswers") : tx("showAnswers")}
            </Button>
            <Button onClick={onClose} variant="ghost" size="icon" aria-label={tx("close")}>
              <X aria-hidden />
            </Button>
          </div>
        </div>
        <div className="flex flex-col gap-3 overflow-y-auto p-3">
          {quiz.questions?.map((q, i: number) => (
            <div key={i} className="rounded-xl border border-border p-3">
              <div className="flex justify-between text-sm font-bold text-primary-readable">
                <span>{tx("questions2")} {i + 1}</span>
                <span>{tx("secondsN", { n: q.timeLimit ?? 0 })}</span>
              </div>
              <h3 className="my-2 text-lg font-bold">{q.text}</h3>
              <div className="grid gap-2 sm:grid-cols-2">
                {q.choices.map((c: string, ci: number) => (
                  <div key={ci} className={`flex items-center justify-between rounded-lg border px-3 py-2 font-medium ${showAns && q.correctAnswer === ci ? "border-success bg-success/10 text-success" : "border-border bg-muted"}`}>
                    <span>{c}</span>
                    {showAns && q.correctAnswer === ci && <Check size={18} />}
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

// الكارت الأساسي
interface QuizCardProps {
  quiz: Quiz;
  index: number;
  onEdit: (quiz: Quiz) => void;
  onDelete: (id: string) => void;
}

export function QuizCard({ quiz, onEdit, onDelete, index }: QuizCardProps) {
  const tx = useTranslations("ExamUi");
  const locale = useLocale();
  const router = useRouter();
  const [showPreview, setShowPreview] = useState(false);

  // حساب الوقت التقديري: (4 ثواني عرض + وقت السؤال + 5 ثواني إجابة + 3 ثواني ترتيب) * عدد الأسئلة + 20 ثانية للنهاية
  const estimatedSeconds = quiz.questions?.reduce((acc: number, q) => acc + 4 + (q.timeLimit || 20) + 5 + 3, 0) + 20;
  const mins = Math.floor(estimatedSeconds / 60);
  const secs = estimatedSeconds % 60;
  const rawDate = quiz.created_at || quiz.createdAt;
  const parsedDate = rawDate ? new Date(rawDate) : null;
  const createdDate = parsedDate && !isNaN(parsedDate.getTime())
    ? parsedDate.toLocaleDateString(dateLocale(locale), {
        year: 'numeric',
        month: 'long',
        day: 'numeric'
      })
    : tx("notSet");

  return (
    <>
      <div className="group bg-card border border-border p-4 rounded-2xl shadow-sm transition-all duration-300 font-sans relative flex flex-col justify-between">
        <div>
          <div className="flex justify-between items-start mb-2">
            <button
              onClick={() => setShowPreview(true)}
              className="grid size-11 place-items-center rounded-xl bg-primary/10 text-primary-readable hover:bg-primary hover:text-primary-foreground transition-colors"
              title={tx("quickReview")}
              aria-label={tx("quickReview")}
            >
              <Eye size={18} />
            </button>
            <p>{index+1}</p>
            <div className="flex gap-1">
              <button
                onClick={() => onEdit(quiz)}
                className="grid size-11 place-items-center hover:bg-primary/15 text-primary-readable rounded-xl transition-colors"
                title={tx("edit")}
              aria-label={tx("edit")}
              >
                <Edit3 size={18} />
              </button>
              <button
                onClick={() => onDelete(quiz.id)}
                className="grid size-11 place-items-center hover:bg-danger/15 text-danger rounded-xl transition-colors"
                title={tx("delete")}
              aria-label={tx("delete")}
              >
                <Trash2 size={18} />
              </button>
            </div>
          </div>

          <h3 className="text-xl font-bold mb-1 text-foreground truncate">{quiz.title}</h3>
          <p className="text-xs text-muted-foreground mb-2 line-clamp-2 min-h-[32px]">{quiz.description || tx("noDescription")}</p>

          {/* كود المسابقة الرقمي */}
          {(quiz.code || quiz.admin_code) && (
            <div className="flex items-center justify-between bg-primary/10 border border-primary/30 px-2 py-1 rounded-2xl mb-2">
              <span className="text-xs font-semibold text-primary-readable">{tx("quizCode")}</span>
              <div className="flex items-center gap-1">
                <span className="font-mono font-bold text-sm tracking-widest text-primary-readable" dir="ltr">
                  {quiz.code || quiz.admin_code}
                </span>
                <button
                  onClick={() => {
                    const c = quiz.code || quiz.admin_code;
                    if (!c) return;
                    void copyWithToast(c, tx("codeCopied", { code: c }));
                  }}
                  className="px-2 py-1 text-xs bg-card border border-primary/30 rounded-lg text-primary-readable hover:bg-primary/15 font-medium"
                  title={tx("copyCode")}
                >
                  {tx("copy")}
                </button>
              </div>
            </div>
          )}

          <div className="grid grid-cols-2 gap-1 mb-2 text-xs text-muted-foreground">
            <div className="bg-muted px-2 py-1.5 rounded-xl flex items-center gap-1">
              <Clock size={14} className="text-primary-readable shrink-0" />
              <span className="font-medium">{tx("questionsN", { count: quiz.questions?.length || 0 })}</span>
            </div>
            <div className="bg-muted px-2 py-1.5 rounded-xl flex items-center gap-1">
              <Clock size={14} className="text-primary-readable shrink-0" />
              <span className="font-medium">{tx("minSec", { mins, secs })}</span>
            </div>
            <div className="col-span-2 bg-muted px-2 py-1.5 rounded-xl flex items-center gap-1">
              <Calendar size={14} className="text-success shrink-0" />
              <span className="font-medium">{tx("createdOn", { date: createdDate })}</span>
            </div>
          </div>
        </div>

        <Button
          onClick={() => router.push(`/exam/quiz/quiz/${quiz.id}/host`)}
          className="w-full"
        >
          <Play size={16} className="fill-current" /> {tx("startQuiz")}
        </Button>
        {quiz.created_by && quiz.created_by !== "guest" && (
          <Button asChild variant="outline" className="mt-2 w-full">
            <Link href={`/exam/quiz/quiz/${quiz.id}/review`}><ListChecks aria-hidden /> {tx("reviewResult")}</Link>
          </Button>
        )}
      </div>

      {showPreview && <QuickPreviewModal quiz={quiz} onClose={() => setShowPreview(false)} />}
    </>
  );
}
