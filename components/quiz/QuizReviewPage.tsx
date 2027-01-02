"use client";

import { useCallback, useEffect, useState } from "react";
import { ArrowDown, ArrowUp, Check, CheckCheck, History, Megaphone, Plus, RotateCcw, Trash2 } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { SectionSkeleton } from "@/components/loading/PageSkeleton";
import Field, { Select } from "@/components/shell/Field";
import PageHeader from "@/components/shell/PageHeader";
import { PageShell, SurfaceCard } from "@/components/shell/PageShell";
import PillTabs from "@/components/shell/PillTabs";
import { EmptyState, ErrorState } from "@/components/shell/States";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Link, useRouter } from "@/i18n/navigation";
import { dateLocale } from "@/lib/date-locale";
import { errorMessage } from "@/lib/error-message";
import { fetchWithTimeout } from "@/lib/fetch-timeout";
import { acceptedOf, distribution, FULL_POINTS, leaderboard, MAX_POINTS, type QuestionMode, type QuestionReview, type QuizReview, REASON_MIN, type ReviewAnswer, type ReviewGroup, type ReviewQuestion, type ReviewRow } from "@/lib/quiz-review";
import { supabase } from "@/lib/supabase";
import { toast } from "@/lib/toast";
import { cn } from "@/lib/utils";

interface Data {
  title: string;
  questions: ReviewQuestion[];
  groups: ReviewGroup[];
  answers: ReviewAnswer[];
  review: QuizReview;
  revision: number;
  history: { revision: number; note: string | null; created_at: string }[];
  ready: boolean;
}
const BACK = "/exam/quiz/dashboard";

export default function QuizReviewPage({ quizId }: { quizId: string }) {
  const t = useTranslations("QuizReview");
  const [data, setData] = useState<Data | null>(null);
  const [problem, setProblem] = useState<"signed_out" | "forbidden" | "not_found" | "failed" | null>(null);

  const load = useCallback(async () => {
    setProblem(null);
    try {
      const res = await fetchWithTimeout(`/api/quizzes/${quizId}/review`, { cache: "no-store" });
      const body = (await res.json()) as Data & { code?: string };
      if (res.ok) return setData(body);
      const known = (["signed_out", "forbidden", "not_found"] as const).find((c) => c === body.code);
      setProblem(known ?? "failed");
    } catch {
      setProblem("failed");
    }
  }, [quizId]);
  useEffect(() => {
    void Promise.resolve().then(load);
  }, [load]);

  return (
    <>
      <PageHeader title={data?.title || t("title")} subtitle={t("title")} backHref={BACK} width="xl" />
      <PageShell width="xl">
        {problem === "failed" ? (
          <ErrorState onRetry={() => void load()} />
        ) : problem ? (
          <EmptyState
            icon={<History />}
            title={t(`problems.${problem}`)}
            action={problem === "signed_out" && <Button asChild><Link href={`/auth/signin?next=${encodeURIComponent(`/exam/quiz/quiz/${quizId}/review`)}`}>{t("signIn")}</Link></Button>}
          />
        ) : !data ? (
          <SectionSkeleton variant="list" />
        ) : !data.groups.length ? (
          <EmptyState icon={<History />} title={t("noTeams")} hint={t("noTeamsHint")} />
        ) : (
          <Editor key={data.revision} quizId={quizId} data={data} onSaved={load} />
        )}
      </PageShell>
    </>
  );
}

/** The fields of an adjustment while it is typed; it counts only when it is whole. */
type Typed = { groupId: string; points: string; reason: string };

function Editor({ quizId, data, onSaved }: { quizId: string; data: Data; onSaved: () => Promise<void> }) {
  const t = useTranslations("QuizReview");
  const router = useRouter();
  const { questions, groups, answers } = data;
  const [changes, setChanges] = useState(data.review.questions);
  const [typed, setTyped] = useState<Typed[]>(() => data.review.adjustments.map((a) => ({ ...a, points: String(a.points) })));
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);

  const isWhole = (a: Typed) => Number.isInteger(Number(a.points)) && Number(a.points) !== 0 && a.reason.trim().length >= REASON_MIN;
  const review: QuizReview = { questions: changes, adjustments: typed.filter(isWhole).map((a) => ({ groupId: a.groupId, points: Number(a.points), reason: a.reason.trim() })) };
  const unfinished = typed.some((a) => !isWhole(a));
  const rows = leaderboard(groups, questions, answers, review);
  const moved = rows.some((r) => r.before !== r.after);
  const edited = JSON.stringify(review) !== JSON.stringify(data.review);

  const change = (index: number, next: QuestionReview) =>
    setChanges((all) => {
      const copy = { ...all };
      const clean: QuestionReview = {};
      if (next.accepted && JSON.stringify(next.accepted) !== JSON.stringify(acceptedOf(questions[index]))) clean.accepted = next.accepted;
      if (next.points !== undefined && next.points !== FULL_POINTS) clean.points = next.points;
      if (next.mode && next.mode !== "normal") clean.mode = next.mode;
      if (Object.keys(clean).length) copy[index] = clean;
      else delete copy[index];
      return copy;
    });

  const save = async () => {
    setBusy(true);
    try {
      const res = await fetchWithTimeout(`/api/quizzes/${quizId}/review`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ review, revision: data.revision, note }) });
      const code = res.ok ? null : ((await res.json().catch(() => null)) as { code?: string } | null)?.code;
      if (code === "not_ready") return void toast.error(t("notReady"));
      if (code === "changed_meanwhile") {
        toast.error(t("changedMeanwhile"));
        return void (await onSaved());
      }
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      toast.success(t("saved"));
      await onSaved();
    } catch (err) {
      toast.error(t("notSaved"), { report: { summary: errorMessage(err), component: "QuizReview" } });
    } finally {
      setBusy(false);
    }
  };
  const announce = async () => {
    setBusy(true);
    const { data: state, error } = await supabase.from("game_state").update({ phase: "final", is_active: true }).eq("quiz_id", quizId).select("quiz_id");
    setBusy(false);
    if (error || !state?.length) return void toast.error(t("notAnnounced"));
    router.push(`/exam/quiz/quiz/${quizId}/host`);
  };

  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-4 lg:grid-cols-[minmax(0,1fr)_26rem]">
      <div className="grid grid-cols-[minmax(0,1fr)] content-start gap-4">
        <p className="leading-relaxed text-muted-foreground">{t("intro")}</p>
        {!data.ready && <p role="status" className="rounded-xl border border-border bg-muted p-3 font-bold">{t("notReady")}</p>}
        {questions.map((q, i) => (
          <Question key={i} index={i} question={q} groups={groups} answers={answers} value={changes[i]} onChange={(v) => change(i, v)} />
        ))}

        <SurfaceCard className="space-y-3">
          <h2 className="font-heading text-lg font-bold">{t("adjust")}</h2>
          <p className="text-sm text-muted-foreground">{t("adjustHint")}</p>
          {typed.map((a, i) => {
            const set = (next: Partial<Typed>) => setTyped((all) => all.map((x, k) => (k === i ? { ...x, ...next } : x)));
            return (
              <div key={i} className="grid grid-cols-[minmax(0,1fr)_7rem] gap-2 rounded-xl border border-border p-3 sm:grid-cols-[12rem_7rem_minmax(0,1fr)_auto]">
                <Field label={t("team")}>{(c) => <Select {...c} value={a.groupId} onChange={(e) => set({ groupId: e.target.value })}>{groups.map((g) => <option key={g.id} value={g.id}>{g.name}</option>)}</Select>}</Field>
                <Field label={t("points")}>{(c) => <Input {...c} type="number" step={10} dir="ltr" className="h-11 text-base" value={a.points} onChange={(e) => set({ points: e.target.value })} />}</Field>
                <Field label={t("reason")} required className="max-sm:col-span-2" error={!isWhole(a) && Number(a.points) !== 0 && t("reasonNeeded")}>{(c) => <Input {...c} maxLength={300} className="h-11 text-base" value={a.reason} onChange={(e) => set({ reason: e.target.value })} />}</Field>
                <Button type="button" variant="ghost" className="min-h-11 self-end text-danger max-sm:col-span-2" onClick={() => setTyped((all) => all.filter((_, k) => k !== i))}><Trash2 aria-hidden /> {t("remove")}</Button>
              </div>
            );
          })}
          <Button type="button" variant="outline" className="min-h-11" onClick={() => setTyped((all) => [...all, { groupId: groups[0].id, points: "", reason: "" }])}><Plus aria-hidden /> {t("addAdjustment")}</Button>
        </SurfaceCard>
      </div>

      <aside className="grid grid-cols-[minmax(0,1fr)] content-start gap-4 lg:sticky lg:top-20 lg:self-start">
        <Board rows={rows} />
        <SurfaceCard className="space-y-3">
          <Field label={t("note")} hint={t("noteHint")}>{(c) => <Input {...c} maxLength={500} className="h-11 text-base" value={note} onChange={(e) => setNote(e.target.value)} />}</Field>
          {unfinished && <p role="status" className="text-sm font-bold text-danger">{t("unfinished")}</p>}
          <Button type="button" data-testid="review-save" className="min-h-12 w-full" disabled={busy || unfinished || !data.ready || (!edited && !moved)} onClick={() => void save()}><CheckCheck aria-hidden /> {t("save")}</Button>
          <Button type="button" variant="outline" className="min-h-11 w-full" disabled={busy || (edited && data.ready)} onClick={() => void announce()}><Megaphone aria-hidden /> {t("announce")}</Button>
          {edited && data.ready && <p className="text-sm text-muted-foreground">{t("saveFirst")}</p>}
          {edited && (
            <Button
              type="button"
              variant="ghost"
              className="min-h-11 w-full"
              onClick={() => {
                setChanges(data.review.questions);
                setTyped(data.review.adjustments.map((a) => ({ ...a, points: String(a.points) })));
              }}
            >
              <RotateCcw aria-hidden /> {t("undo")}
            </Button>
          )}
        </SurfaceCard>
        {data.history.length > 0 && <Revisions items={data.history} />}
      </aside>
    </div>
  );
}

function Question({ index, question, groups, answers, value = {}, onChange }: { index: number; question: ReviewQuestion; groups: ReviewGroup[]; answers: ReviewAnswer[]; value?: QuestionReview; onChange: (v: QuestionReview) => void }) {
  const t = useTranslations("QuizReview");
  const { counts, none } = distribution(index, question.choices.length, groups, answers);
  const accepted = acceptedOf(question, value);
  const mode: QuestionMode = value.mode ?? "normal";
  const toggle = (choice: number) => {
    const next = accepted.includes(choice) ? accepted.filter((c) => c !== choice) : [...accepted, choice].sort((a, b) => a - b);
    if (next.length) onChange({ ...value, accepted: next });
    else toast.info(t("oneNeeded"));
  };
  return (
    <SurfaceCard className={cn("space-y-3", mode === "drop" && "opacity-80")} data-testid="review-question">
      <h2 className="flex gap-2 font-bold leading-relaxed"><span className="text-primary-readable">{index + 1}.</span> <span dir="auto" className={cn("min-w-0 flex-1", mode === "drop" && "line-through")}>{question.text}</span></h2>
      <ul aria-label={t("answers")} className="grid gap-2">
        {question.choices.map((choice, c) => {
          const right = accepted.includes(c);
          return (
            <li key={c}>
              <button
                type="button"
                aria-pressed={right}
                disabled={mode !== "normal"}
                onClick={() => toggle(c)}
                className={cn("relative flex min-h-11 w-full items-center gap-3 overflow-hidden rounded-xl border px-3 py-2 text-start", right ? "border-success font-bold" : "border-border")}
              >
                <span aria-hidden className={cn("absolute inset-y-0 start-0", right ? "bg-success/15" : "bg-muted")} style={{ width: `${groups.length ? (counts[c] / groups.length) * 100 : 0}%` }} />
                <span aria-hidden className={cn("relative grid size-6 shrink-0 place-items-center rounded-md border-2", right ? "border-success bg-success text-success-foreground" : "border-muted-foreground/50")}>{right && <Check className="size-4" />}</span>
                <span dir="auto" className="relative min-w-0 flex-1 break-words">{choice}</span>
                <span className="relative shrink-0 text-sm tabular-nums">{t("teamsN", { count: counts[c] })}</span>
              </button>
            </li>
          );
        })}
      </ul>
      {none > 0 && <p className="text-sm text-muted-foreground">{t("noAnswer", { count: none })}</p>}
      <div className="flex flex-wrap items-end gap-3">
        <PillTabs<QuestionMode> label={t("mode")} size="sm" value={mode} onChange={(m) => onChange({ ...value, mode: m })} options={(["normal", "full", "drop"] as const).map((m) => ({ value: m, label: t(`modes.${m}`) }))} />
        {mode !== "drop" && (
          <label className="flex items-center gap-2 text-sm font-bold">
            {t("worth")}
            <Input
              type="number"
              min={0}
              max={MAX_POINTS}
              step={100}
              dir="ltr"
              className="h-11 w-28 text-base"
              value={value.points ?? FULL_POINTS}
              onChange={(e) => onChange({ ...value, points: Math.max(0, Math.min(MAX_POINTS, Math.round(Number(e.target.value) || 0))) })}
            />
          </label>
        )}
      </div>
    </SurfaceCard>
  );
}

function Board({ rows }: { rows: ReviewRow[] }) {
  const t = useTranslations("QuizReview");
  return (
    <SurfaceCard className="p-3 sm:p-4">
      <h2 className="mb-2 font-heading text-lg font-bold">{t("board")}</h2>
      <div className="max-h-[55dvh] overflow-auto" tabIndex={0} role="region" aria-label={t("board")}>
        <table className="w-full text-sm" data-testid="review-board">
          <thead className="sticky top-0 bg-card text-muted-foreground">
            <tr><th scope="col" className="p-1 text-start">#</th><th scope="col" className="p-1 text-start">{t("team")}</th><th scope="col" className="p-1 text-end">{t("before")}</th><th scope="col" className="p-1 text-end">{t("after")}</th></tr>
          </thead>
          <tbody>
            {rows.map((r) => {
              const up = r.rankBefore - r.rankAfter;
              return (
                <tr key={r.groupId} className="border-t border-border">
                  <td className="whitespace-nowrap p-1 font-bold tabular-nums">
                    {r.rankAfter}
                    {up !== 0 && <span className={cn("ms-1 inline-flex items-center text-xs", up > 0 ? "text-success" : "text-danger")}>{up > 0 ? <ArrowUp aria-hidden className="size-3" /> : <ArrowDown aria-hidden className="size-3" />}{Math.abs(up)}<span className="sr-only">{t(up > 0 ? "movedUp" : "movedDown")}</span></span>}
                  </td>
                  <th scope="row" className="break-words p-1 text-start font-bold">{r.name}</th>
                  <td className="p-1 text-end tabular-nums text-muted-foreground">{r.before}</td>
                  <td className={cn("p-1 text-end font-bold tabular-nums", r.after !== r.before && "text-primary-readable")}>{r.after}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <p className="mt-2 text-xs text-muted-foreground">{t("ties")}</p>
    </SurfaceCard>
  );
}

function Revisions({ items }: { items: Data["history"] }) {
  const t = useTranslations("QuizReview");
  const locale = useLocale();
  return (
    <SurfaceCard>
      <h2 className="mb-2 flex items-center gap-2 font-heading text-lg font-bold"><History aria-hidden className="size-5" /> {t("history")}</h2>
      <ol className="space-y-2 text-sm" data-testid="review-history">
        {items.map((h) => (
          <li key={h.revision}><b>{t("revision", { n: h.revision })}</b> <time dateTime={h.created_at} className="text-muted-foreground">{new Date(h.created_at).toLocaleString(dateLocale(locale), { dateStyle: "medium", timeStyle: "short" })}</time>{h.note && <p dir="auto" className="break-words">{h.note}</p>}</li>
        ))}
      </ol>
      <p className="mt-2 text-xs text-muted-foreground">{t("historyHint")}</p>
    </SurfaceCard>
  );
}
