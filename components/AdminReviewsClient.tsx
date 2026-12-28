'use client';
import { fetchWithTimeout } from "@/lib/fetch-timeout";
import { dateLocale } from "@/lib/date-locale";
import { useLocale, useTranslations } from "next-intl";
import { useState, useEffect, useEffectEvent } from 'react';
import { toast } from "@/lib/toast";

interface AdminReview {
  id: string;
  user_id: string | null;
  name: string | null;
  email: string | null;
  rating: number | null;
  feedback_text: string | null;
  admin_reply: string | null;
  is_public: boolean | null;
  created_at: string;
  /** Community reviews (1 to 5 stars); the older messages have neither and are out of 10. */
  source?: "reviews";
  out_of?: number;
}

export default function AdminReviews() {
  const tx = useTranslations("Misc");
  const locale = useLocale();
  const [reviews, setReviews] = useState<AdminReview[]>([]);
  const [replyText, setReplyText] = useState<{ [key: string]: string }>({});

  const fetchAll = async () => {
    const res = await fetchWithTimeout('/api/admin/feedback'); // سننشئ هذا المسار
    const data = await res.json();
    setReviews(data);
  };

  const fetchAllEvent = useEffectEvent(fetchAll);
  useEffect(() => {
    fetchAllEvent();
  }, []);

  const sendReply = async ({ id, user_id: userId, source }: AdminReview) => {
    await fetchWithTimeout('/api/admin/reply', {
      method: 'POST',
      body: JSON.stringify({ id, reply: replyText[id], userId, source })
    });
    toast.success(tx("replySentAndTheUserWas"));
    fetchAll();
  };

  return (
    <div>
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-2 mb-4">
        <div>
          <h2 className="font-heading text-xl font-bold">{tx("userReviews")}</h2>
          <p className="text-xs text-muted-foreground mt-2">{tx("readAndAnswerMessages")}</p>
        </div>
        <button
          onClick={fetchAll}
          className="min-h-11 px-4 bg-primary/10 text-primary-readable rounded-xl text-xs font-bold hover:bg-primary/15 transition"
        >
          {tx("refresh")}
        </button>
      </div>

      <div className="grid gap-3">
        {reviews.map((rev) => (
          <div key={rev.id} className="border border-border p-2 sm:p-4 rounded-2xl bg-card shadow-sm space-y-2">
            <div className="flex justify-between items-center text-xs">
              <span className={`px-2 py-0.5 rounded-full font-bold ${rev.is_public ? 'bg-success/10 text-success' : 'bg-primary/10 text-primary-readable'}`}>
                {rev.is_public ? `🌍 ${tx("publicReview")}` : `🔒 ${tx("privateReview")}`}
              </span>
              <div className="flex items-center gap-1">
                <span className="font-bold text-primary-readable">{rev.rating}/{rev.out_of ?? 10} ⭐</span>
                <span className="text-muted-foreground">{new Date(rev.created_at).toLocaleDateString(dateLocale(locale))}</span>
              </div>
            </div>

            <p className="text-sm font-medium text-foreground leading-relaxed">{rev.feedback_text}</p>

            {rev.name && (
              <p className="text-xs text-muted-foreground font-semibold">{tx("sender")} {rev.name} {rev.email ? `(${rev.email})` : ''}</p>
            )}

            {!rev.admin_reply ? (
              <div className="mt-2 flex flex-col sm:flex-row gap-1 pt-2 border-t border-border">
                <input
                  type="text"
                  className="flex-1 border border-border p-2 rounded-xl text-xs sm:text-sm bg-muted focus:outline-none focus:ring-2 focus:ring-ring text-foreground"
                  placeholder={tx("writeAReply")}
                  value={replyText[rev.id] || ''}
                  onChange={(e) => setReplyText({ ...replyText, [rev.id]: e.target.value })}
                />
                <button
                  onClick={() => sendReply(rev)}
                  disabled={!replyText[rev.id]?.trim()}
                  className="bg-primary hover:bg-primary/90 disabled:opacity-50 text-primary-foreground px-2 py-1 rounded-xl text-xs font-bold transition shadow-sm"
                >
                  {tx("sendReply")}
                </button>
              </div>
            ) : (
              <div className="mt-2 p-2 bg-success/10 rounded-xl text-xs sm:text-sm border border-success/30 text-success">
                <span className="font-bold">{tx("yourReply")} </span>
                <span>{rev.admin_reply}</span>
              </div>
            )}
          </div>
        ))}

        {reviews.length === 0 && (
          <div className="text-center py-8 text-muted-foreground">
            {tx("noReviewsOrMessagesYet")}
          </div>
        )}
      </div>
    </div>
  );
}
