'use client';
import { useDraft } from "@/lib/use-draft";
import { fetchWithTimeout } from "@/lib/fetch-timeout";
import { dateLocale } from "@/lib/date-locale";
import { useLocale, useTranslations } from "next-intl";

import { useState, useEffect } from 'react';
import { toast } from "@/lib/toast";

/** Public feedback as returned by /api/feedback (see lib/feedback-privacy.ts allow-list). */
type PublicReview = {
  id: string;
  name?: string | null;
  feedback_text: string;
  rating: number | null;
  is_public: boolean;
  admin_reply?: string | null;
  created_at: string;
};

export default function ReviewClient() {
  const tx = useTranslations("Misc");
  const tr = useTranslations("Resilience");
  const locale = useLocale();
  const [reviews, setReviews] = useState<PublicReview[]>([]);
  const [feedback, setFeedback, clearFeedback] = useDraft("review", "");
  const [rating, setRating] = useState<number | null>(null);
  const [isPublic, setIsPublic] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);

  // جلب تاريخ التقييمات
  const fetchHistory = async () => {
    try {
      const res = await fetchWithTimeout('/api/feedback');
      const data = await res.json();
      if (Array.isArray(data)) setReviews(data);
    } catch {
      // offline: the form still works as a draft
    }
  };

  useEffect(() => { fetchHistory(); }, []);

  const handleSubmit = async (e?: React.FormEvent) => {
    e?.preventDefault();
    if (!feedback.trim() || !rating || isSubmitting) return;
    setIsSubmitting(true);
    try {
      const response = await fetchWithTimeout('/api/feedback', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ feedback: feedback.trim(), rating, is_public: isPublic }),
      });

      if (response.ok) {
        clearFeedback();
        setRating(null);
        await fetchHistory(); // تحديث القائمة فوراً
        toast.success(tx("yourReviewWasSentThankYou"));
      } else {
        toast.error(tx("yourReviewCouldNotBeSent"));
      }
    } catch {
      toast.error(tr("keptDraft"), { duration: 15_000, action: { label: tr("retry"), onClick: () => void handleSubmit() } });
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="max-w-7xl mx-auto space-y-4">
      {/* نموذج إرسال تقييم جديد */}
      <form onSubmit={handleSubmit} className="bg-card p-2 sm:p-4 rounded-2xl shadow-sm border border-border space-y-2">
        <div>
          <label htmlFor="review-text" className="block text-xs sm:text-sm font-bold text-foreground mb-2">
            {tx("yourOpinionOrSuggestion")}
          </label>
          <textarea
            id="review-text"
            className="w-full p-2 border border-border rounded-xl focus:ring-2 focus:ring-ring bg-muted text-sm outline-none text-foreground min-h-[100px]"
            placeholder={tx("writeYourNotesQuestionsOrSuggestions")}
            value={feedback}
            onChange={(e) => setFeedback(e.target.value)}
            required
          />
        </div>

        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <span className="block text-xs sm:text-sm font-bold text-muted-foreground mb-2">{tx("ratingOutOf10")}</span>
            <div className="flex items-center gap-2 flex-wrap">
              {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((star) => (
                <button
                  key={star}
                  type="button"
                  onClick={() => setRating(star)}
                  aria-label={tx("outOfTen", { n: star })}
                  aria-pressed={rating === star}
                  className={`grid min-h-9 min-w-8 place-items-center text-xl transition-transform hover:scale-125 ${rating && star <= rating ? 'text-primary-readable' : 'text-foreground'}`}
                  title={`${star} / 10`}
                >
                  ★
                </button>
              ))}
              {rating && <span className="text-xs font-bold text-primary-readable mr-2">{rating}/10</span>}
            </div>
          </div>

          <label className="flex items-center gap-2 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={isPublic}
              onChange={(e) => setIsPublic(e.target.checked)}
              className="w-4 h-4 rounded text-primary-readable focus:ring-ring"
            />
            <span className="text-xs sm:text-sm font-medium text-muted-foreground">{tx("showMyReviewPublicly")}</span>
          </label>
        </div>

        <button
          disabled={isSubmitting || !feedback.trim() || !rating}
          className="w-full bg-primary hover:bg-primary/90 text-primary-foreground py-2 px-4 rounded-xl font-bold text-sm shadow-sm transition-all active:scale-[0.98] disabled:opacity-50 disabled:cursor-not-allowed min-h-[46px]"
        >
          {isSubmitting ? tx("sending") : tx("sendReview")}
        </button>
      </form>

      {/* عرض التقييمات السابقة */}
      <div className="space-y-2">
        <h2 className="text-sm font-bold text-muted-foreground px-4">{tx("recentReviews")}</h2>
        <div className="bg-muted p-2 sm:p-4 rounded-2xl border border-border max-h-[450px] overflow-y-auto space-y-2">
          {reviews.map((rev) => (
            <div key={rev.id} className="space-y-2">
              <div className={`p-0.5 sm:p-1 rounded-xl ${rev.is_public ? 'bg-card border border-border' : 'bg-primary/10 border border-primary/30'}`}>
                <div className="flex justify-between items-center text-xs mb-2">
                  <span className={`font-bold ${rev.is_public ? 'text-muted-foreground' : 'text-primary-readable'}`}>
                    {rev.is_public ? tx("publicReview") : tx("privateReview")}
                  </span>
                  <div className="flex items-center gap-1">
                    <span className="text-primary-readable font-bold">{rev.rating}/10 ⭐</span>
                    <span className="text-muted-foreground text-xs">{new Date(rev.created_at).toLocaleDateString(dateLocale(locale))}</span>
                  </div>
                </div>
                <p className="text-xs sm:text-sm text-foreground leading-relaxed">{rev.feedback_text}</p>
              </div>

              {/* رد المسؤول */}
              {rev.admin_reply && (
                <div className="mr-2 p-2 rounded-xl bg-success/10 border border-success/30">
                  <p className="text-xs font-bold text-success mb-2">{tx("replyFromTheTeam")}</p>
                  <p className="text-xs sm:text-sm text-success">{rev.admin_reply}</p>
                </div>
              )}
            </div>
          ))}

          {reviews.length === 0 && (
            <p className="text-center py-6 text-xs text-muted-foreground">{tx("noReviewsYetBeTheFirst")}</p>
          )}
        </div>
      </div>
    </div>
  );
}
