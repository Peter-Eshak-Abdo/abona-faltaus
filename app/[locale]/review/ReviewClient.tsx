"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { ChevronLeft, ChevronRight, LogIn, MessageSquareHeart, Pencil, Trash2, UserPlus, Users } from "lucide-react";
import ReviewCard from "@/components/reviews/ReviewCard";
import { StarInput, Stars } from "@/components/reviews/Stars";
import Modal from "@/components/shell/Modal";
import { SectionHeading, SurfaceCard } from "@/components/shell/PageShell";
import { EmptyState, ErrorState } from "@/components/shell/States";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Link } from "@/i18n/navigation";
import { errorMessage } from "@/lib/error-message";
import { fetchWithTimeout } from "@/lib/fetch-timeout";
import { sendOrQueue } from "@/lib/offline/background-sync";
import { EMPTY_SUMMARY, parseReview, REVIEW_MAX, REVIEW_STARS, type Review, type ReviewPage, type ReviewSummary } from "@/lib/reviews";
import { supabase } from "@/lib/supabase";
import { toast } from "@/lib/toast";
import { useDraft } from "@/lib/use-draft";

type Draft = { rating: number; comment: string };
const NOTHING: Draft = { rating: 0, comment: "" };
type State = "loading" | "signed-out" | "failed" | "ready";

export default function ReviewClient() {
  const t = useTranslations("Reviews");
  const [state, setState] = useState<State>("loading");
  const [data, setData] = useState<ReviewPage | null>(null);
  const [summary, setSummary] = useState<ReviewSummary | null>(null);
  const [editing, setEditing] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const list = useRef<HTMLElement>(null);

  const load = useCallback(async (page: number) => {
    setState("loading");
    try {
      const { data: auth } = await supabase.auth.getSession();
      if (!auth.session) return setState("signed-out");
      const res = await fetchWithTimeout(`/api/reviews?page=${page}`);
      if (res.status === 401) return setState("signed-out");
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      setData((await res.json()) as ReviewPage);
      setState("ready");
    } catch {
      setState("failed");
    }
  }, []);
  const loadSummary = useCallback(
    (fresh = false) =>
      fetchWithTimeout("/api/reviews/summary", fresh ? { cache: "reload" } : undefined)
        .then((res) => (res.ok ? (res.json() as Promise<ReviewSummary>) : EMPTY_SUMMARY))
        .then(setSummary, () => setSummary(EMPTY_SUMMARY)),
    [],
  );

  useEffect(() => {
    void Promise.resolve().then(() => Promise.all([load(1), loadSummary()]));
  }, [load, loadSummary]);

  const goTo = (page: number) => {
    void load(page);
    list.current?.scrollIntoView({ block: "start" });
  };

  const saved = (review: Review | null) => {
    setEditing(false);
    if (review) setData((d) => d && { ...d, mine: review });
    void load(1);
    void loadSummary(true);
  };

  const remove = async () => {
    setBusy(true);
    try {
      const res = await fetchWithTimeout("/api/reviews", { method: "DELETE" });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      setConfirming(false);
      setData((d) => d && { ...d, mine: null });
      toast.success(t("deleted"));
      void load(1);
      void loadSummary(true);
    } catch (err) {
      toast.error(t("notDeleted"), { report: { summary: errorMessage(err), component: "ReviewClient", action: "delete review" } });
    } finally {
      setBusy(false);
    }
  };

  const mine = data?.mine ?? null;
  return (
    <div className="grid gap-6 lg:grid-cols-[20rem_minmax(0,1fr)] lg:items-start">
      <div className="grid gap-4 lg:sticky lg:top-20">
        <Summary summary={summary} />
      </div>

      <div className="grid min-w-0 gap-6">
        <section aria-labelledby="my-review">
          <SurfaceCard>
            <SectionHeading id="my-review" icon={<MessageSquareHeart />} hint={t("formHint")}>
              {mine && !editing ? t("yourReview") : t("rateTheSite")}
            </SectionHeading>
            {state === "signed-out" ? (
              <div className="grid gap-3">
                <p className="text-sm leading-relaxed">{t("signInToRate")}</p>
                <div className="flex flex-wrap gap-2">
                  <Button asChild className="min-h-11">
                    <Link href="/auth/signin">
                      <LogIn aria-hidden /> {t("signIn")}
                    </Link>
                  </Button>
                  <Button asChild variant="outline" className="min-h-11">
                    <Link href="/auth/signup">
                      <UserPlus aria-hidden /> {t("signUp")}
                    </Link>
                  </Button>
                </div>
              </div>
            ) : !data && state === "loading" ? (
              <Skeleton className="h-40 w-full" />
            ) : mine && !editing ? (
              <div className="grid gap-3">
                <ReviewCard review={mine} className="shadow-none" />
                <div className="flex flex-wrap gap-2">
                  <Button type="button" className="min-h-11" onClick={() => setEditing(true)}>
                    <Pencil aria-hidden /> {t("edit")}
                  </Button>
                  <Button type="button" variant="outline" className="min-h-11" onClick={() => setConfirming(true)}>
                    <Trash2 aria-hidden /> {t("delete")}
                  </Button>
                </div>
              </div>
            ) : (
              <ReviewForm key={mine?.id ?? "new"} initial={mine} onSaved={saved} onCancel={mine ? () => setEditing(false) : undefined} />
            )}
          </SurfaceCard>
        </section>

        <section id="all" ref={list} aria-labelledby="all-reviews" className="scroll-mt-20">
          <SectionHeading id="all-reviews" icon={<Users />}>
            {t("allReviews")}
          </SectionHeading>
          {state === "signed-out" ? (
            <EmptyState icon={<LogIn />} title={t("membersOnly")} hint={t("membersOnlyHint")} />
          ) : state === "failed" ? (
            <ErrorState onRetry={() => void load(data?.page ?? 1)} />
          ) : state === "loading" ? (
            <ul aria-busy className="grid gap-3">
              {[0, 1, 2].map((i) => (
                <li key={i}>
                  <Skeleton className="h-32 w-full rounded-2xl" />
                </li>
              ))}
            </ul>
          ) : data?.reviews.length ? (
            <>
              <ul className="grid gap-3" data-testid="review-list">
                {data.reviews.map((r) => (
                  <li key={r.id}>
                    <ReviewCard review={r} />
                  </li>
                ))}
              </ul>
              {data.pages > 1 && (
                <nav aria-label={t("pages")} className="mt-4 flex items-center justify-center gap-3">
                  <Button type="button" variant="outline" className="min-h-11 min-w-11" disabled={data.page <= 1} onClick={() => goTo(data.page - 1)} aria-label={t("newer")}>
                    <ChevronRight aria-hidden className="ltr:rotate-180" />
                  </Button>
                  <span className="text-sm font-bold" aria-live="polite">{t("pageOf", { page: data.page, pages: data.pages })}</span>
                  <Button type="button" variant="outline" className="min-h-11 min-w-11" disabled={data.page >= data.pages} onClick={() => goTo(data.page + 1)} aria-label={t("older")}>
                    <ChevronLeft aria-hidden className="ltr:rotate-180" />
                  </Button>
                </nav>
              )}
            </>
          ) : (
            <EmptyState icon={<MessageSquareHeart />} title={t("none")} hint={t("noneHint")} />
          )}
        </section>
      </div>

      {confirming && (
        <Modal
          title={t("deleteTitle")}
          onClose={() => setConfirming(false)}
          footer={
            <div className="flex flex-wrap justify-end gap-2">
              <Button type="button" variant="outline" className="min-h-11" onClick={() => setConfirming(false)}>
                {t("cancel")}
              </Button>
              <Button type="button" variant="destructive" className="min-h-11" disabled={busy} onClick={() => void remove()}>
                {t("delete")}
              </Button>
            </div>
          }
        >
          <p className="leading-relaxed">{t("deleteHint")}</p>
        </Modal>
      )}
    </div>
  );
}

function ReviewForm({ initial, onSaved, onCancel }: { initial: Review | null; onSaved: (r: Review | null) => void; onCancel?: () => void }) {
  const t = useTranslations("Reviews");
  const locale = useLocale();
  const [draft, setDraft, clearDraft, dirty] = useDraft<Draft>("review-v2", NOTHING);
  const [tried, setTried] = useState(false);
  const [busy, setBusy] = useState(false);
  // The text being changed, until something is typed.
  const value = dirty || !initial ? draft : { rating: initial.rating, comment: initial.comment };
  const ready = parseReview(value);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setTried(true);
    if (!ready || busy) return;
    setBusy(true);
    try {
      const result = await sendOrQueue({ kind: "review", url: "/api/reviews", body: ready, replaceKey: "review" });
      if (result.status === "queued") {
        clearDraft();
        toast.info(t("queued"));
        return;
      }
      if (result.status === "refused") throw new Error(`HTTP ${result.response.status}`);
      const { review } = (await result.response.json()) as { review: Review };
      clearDraft();
      toast.success(initial ? t("updated") : t("thanks"));
      onSaved(review);
    } catch (err) {
      toast.error(t("notSaved"), { report: { summary: errorMessage(err), component: "ReviewForm", action: "send review" } });
    } finally {
      setBusy(false);
    }
  };

  return (
    <form onSubmit={submit} noValidate className="grid gap-4">
      <div className="grid gap-1">
        <StarInput label={t("yourRating")} value={value.rating} onChange={(rating) => setDraft({ ...value, rating })} />
        {tried && !value.rating && <p role="alert" className="text-sm text-danger">{t("chooseStars")}</p>}
      </div>
      <div className="grid gap-1">
        <label htmlFor="review-text" className="text-sm font-bold">{t("yourWords")}</label>
        <textarea
          id="review-text"
          dir="auto"
          rows={5}
          maxLength={REVIEW_MAX}
          value={value.comment}
          onChange={(e) => setDraft({ ...value, comment: e.target.value })}
          placeholder={t("placeholder")}
          aria-describedby="review-count"
          className="min-h-32 w-full rounded-xl border border-border bg-background p-3 text-base leading-relaxed text-foreground placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        />
        <p id="review-count" className="text-xs text-muted-foreground">
          {t("characters", { n: value.comment.length.toLocaleString(locale), max: REVIEW_MAX.toLocaleString(locale) })}
        </p>
        {tried && value.rating > 0 && !ready && <p role="alert" className="text-sm text-danger">{t("tooShort")}</p>}
      </div>
      <p className="text-xs leading-relaxed text-muted-foreground">{t("publicNotice")}</p>
      <div className="flex flex-wrap gap-2">
        <Button type="submit" className="min-h-11" disabled={busy}>
          {busy ? t("sending") : initial ? t("saveChange") : t("publish")}
        </Button>
        {onCancel && (
          <Button
            type="button"
            variant="outline"
            className="min-h-11"
            onClick={() => {
              clearDraft();
              onCancel();
            }}
          >
            {t("cancel")}
          </Button>
        )}
      </div>
    </form>
  );
}

function Summary({ summary }: { summary: ReviewSummary | null }) {
  const t = useTranslations("Reviews");
  const locale = useLocale();
  if (!summary) return <Skeleton className="h-56 w-full rounded-2xl" />;
  return (
    <SurfaceCard className="grid justify-items-center gap-3 text-center" data-testid="review-summary">
      <p className="font-heading text-5xl font-bold">{summary.total ? summary.average.toLocaleString(locale, { minimumFractionDigits: 1 }) : "—"}</p>
      <Stars value={summary.average} className="text-2xl" />
      <p className="text-sm text-muted-foreground">{summary.total ? t("count", { count: summary.total.toLocaleString(locale) }) : t("none")}</p>
      <ul className="grid w-full gap-1.5">
        {Array.from({ length: REVIEW_STARS }, (_, i) => REVIEW_STARS - i).map((star) => {
          const n = summary.stars[star - 1] ?? 0;
          return (
            <li key={star} className="flex items-center gap-2 text-sm">
              <span className="w-4 shrink-0 font-bold">{star.toLocaleString(locale)}</span>
              <span aria-hidden className="h-2 flex-1 overflow-hidden rounded-full bg-muted">
                <span className="block h-full rounded-full bg-primary" style={{ width: `${summary.total ? (n / summary.total) * 100 : 0}%` }} />
              </span>
              <span className="w-8 shrink-0 text-end text-muted-foreground">{n.toLocaleString(locale)}</span>
            </li>
          );
        })}
      </ul>
    </SurfaceCard>
  );
}
