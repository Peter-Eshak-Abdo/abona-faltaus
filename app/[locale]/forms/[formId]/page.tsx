"use client";

import { use, useEffect, useRef, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { CheckCircle2, CloudOff, Copy, Send } from "lucide-react";
import AnswerInput from "@/components/forms/AnswerInput";
import PageSkeleton from "@/components/loading/PageSkeleton";
import PageHeader from "@/components/shell/PageHeader";
import { PageShell, SurfaceCard } from "@/components/shell/PageShell";
import UnavailableCard from "@/components/UnavailableCard";
import { Button } from "@/components/ui/button";
import { checkAnswers, receiptNumber, type AnswerError } from "@/lib/church-forms";
import { dateLocale } from "@/lib/date-locale";
import { serverMessage } from "@/lib/error-message";
import { FormsError, readForm } from "@/lib/forms-client";
import { sendOrQueue } from "@/lib/offline/background-sync";
import { copyWithToast } from "@/lib/share";
import { toast } from "@/lib/toast";
import { useDraft } from "@/lib/use-draft";
import { useStoredState } from "@/lib/use-stored-state";
import type { ChurchForm, FormAnswer } from "@/types/forms";

const NO_ANSWERS: Record<string, FormAnswer> = {};
type Sent = { id: string; at: number; queued?: boolean };

/** A form as the person who fills it sees it. What is written stays on the device until it is sent. */
export default function FillFormPage({ params }: { params: Promise<{ formId: string }> }) {
  const t = useTranslations("Forms");
  const tr = useTranslations("Resilience");
  const locale = useLocale();
  const { formId } = use(params);
  const [form, setForm] = useState<ChurchForm | null>(null);
  const [state, setState] = useState<"loading" | "ready" | "missing" | "offline">("loading");
  const [attempt, setAttempt] = useState(0);
  const [answers, setAnswers, clearAnswers] = useDraft<Record<string, FormAnswer>>(`form_${formId}`, NO_ANSWERS);
  const [errors, setErrors] = useState<Record<string, AnswerError>>({});
  const [busy, setBusy] = useState(false);
  // One answer from each device, unless the person asks for another.
  const [sent, setSent] = useStoredState<Sent | null>(`form_sent_${formId}`, null);
  const [again, setAgain] = useState(false);
  const place = useRef<HTMLFormElement>(null);

  useEffect(() => {
    let live = true;
    readForm(formId).then(
      (d) => {
        if (!live) return;
        setForm(d.form);
        setState("ready");
      },
      (err) => live && setState(err instanceof FormsError && err.status === 404 ? "missing" : "offline"),
    );
    return () => {
      live = false;
    };
  }, [formId, attempt]);

  if (state === "loading") return <PageSkeleton variant="form" width="md" title={t("churchForm")} />;
  if (!form) return <UnavailableCard what="form" reason={state === "missing" ? "missing" : "offline"} onRetry={() => { setState("loading"); setAttempt((n) => n + 1); }} />;

  const show = (found: Record<string, AnswerError>) => {
    setErrors(found);
    const first = form.fields.find((f) => found[f.id]);
    if (first) requestAnimationFrame(() => place.current?.querySelector<HTMLElement>(`[data-question="${CSS.escape(first.id)}"] :is(input,textarea)`)?.focus());
    toast.error(t("checkTheAnswers", { count: Object.keys(found).length }));
  };
  const submit = async (e?: React.FormEvent) => {
    e?.preventDefault();
    if (busy) return;
    const checked = checkAnswers(form.fields, answers);
    if (Object.keys(checked.errors).length) return show(checked.errors);
    if (!Object.keys(checked.answers).length) return void toast.error(t("emptyForm"));
    setBusy(true);
    try {
      const result = await sendOrQueue({ kind: "form", url: "/api/forms", body: { action: "submit_response", formId, responses: checked.answers } });
      const done = (id: string, queued: boolean) => {
        setSent({ id, at: Date.now(), ...(queued && { queued }) });
        setAgain(false);
        setErrors({});
        clearAnswers();
      };
      if (result.status === "queued") return done(result.id, true);
      const data = (await result.response.json()) as { id?: string; error?: string; errors?: Record<string, AnswerError> };
      if (result.status === "sent") done(data.id ?? "", false);
      else if (data.errors) show(data.errors);
      else toast.error(serverMessage(data.error, t("yourResponseWasNotSent")));
    } catch {
      toast.error(tr("keptDraft"), { duration: 15_000, action: { label: tr("retry"), onClick: () => void submit() } });
    } finally {
      setBusy(false);
    }
  };

  const receipt = sent && typeof sent.id === "string" && !again ? sent : null;
  return (
    <>
      <PageHeader title={form.title} subtitle={t("churchForm")} width="md" />
      <PageShell width="md" className="grid grid-cols-[minmax(0,1fr)] gap-4">
        {receipt ? (
          <SurfaceCard role="status" className="grid justify-items-center gap-3 py-8 text-center" data-testid="form-receipt">
            {receipt.queued ? <CloudOff aria-hidden className="size-12 text-primary-readable" /> : <CheckCircle2 aria-hidden className="size-12 text-success" />}
            <h2 className="font-heading text-xl font-bold">{t(receipt.queued ? "keptForLater" : "yourResponseIsRecorded")}</h2>
            <p className="max-w-md leading-relaxed text-muted-foreground">{receipt.queued ? t("keptForLaterHint") : t("thanksFor", { title: form.title })}</p>
            {receipt.id && (
              <p className="grid gap-1">
                <span className="text-sm text-muted-foreground">{t("receipt")}</span>
                <bdi className="font-mono text-2xl font-bold tracking-widest" data-testid="receipt-number">{receiptNumber(receipt.id)}</bdi>
                <time className="text-sm text-muted-foreground" dateTime={new Date(receipt.at).toISOString()}>{new Date(receipt.at).toLocaleString(dateLocale(locale), { dateStyle: "full", timeStyle: "short" })}</time>
              </p>
            )}
            <div className="flex flex-wrap justify-center gap-2 print:hidden">
              {receipt.id && <Button type="button" variant="outline" className="min-h-11" onClick={() => void copyWithToast(`${form.title}\n${t("receipt")}: ${receiptNumber(receipt.id)}`, t("receiptCopied"))}><Copy aria-hidden /> {t("copyReceipt")}</Button>}
              {form.is_active !== false && <Button type="button" variant="outline" className="min-h-11" onClick={() => setAgain(true)}>{t("sendAnotherResponse")}</Button>}
            </div>
          </SurfaceCard>
        ) : form.is_active === false ? (
          <SurfaceCard className="py-8 text-center" role="status">
            <h2 className="font-heading text-xl font-bold">{t("closedTitle")}</h2>
            <p className="text-muted-foreground">{t("closedHint")}</p>
          </SurfaceCard>
        ) : (
          <form ref={place} onSubmit={(e) => void submit(e)} noValidate className="grid grid-cols-[minmax(0,1fr)] gap-4">
            <SurfaceCard>
              {form.description && <p className="mb-2 whitespace-pre-line leading-relaxed">{form.description}</p>}
              <p className="text-sm text-muted-foreground"><span className="font-bold text-danger">*</span> {t("requiredMark")} · {t("keptOnDevice")}</p>
            </SurfaceCard>
            <SurfaceCard className="grid grid-cols-[minmax(0,1fr)] gap-5">
              {form.fields.map((f) => (
                <AnswerInput
                  key={f.id}
                  field={f}
                  value={answers[f.id]}
                  error={errors[f.id]}
                  onChange={(value) => {
                    setAnswers((prev) => ({ ...prev, [f.id]: value }));
                    if (errors[f.id]) setErrors(({ [f.id]: _fixed, ...rest }) => rest);
                  }}
                />
              ))}
            </SurfaceCard>
            <p className="text-sm leading-relaxed text-muted-foreground">{t("whoReads")}</p>
            <div className="flex flex-wrap gap-2">
              <Button type="submit" className="min-h-12 px-6" disabled={busy}><Send aria-hidden className="rtl:-scale-x-100" /> {busy ? t("sending") : t("submit")}</Button>
              <Button type="button" variant="ghost" className="min-h-12" onClick={() => { clearAnswers(); setErrors({}); }}>{t("clearForm")}</Button>
            </div>
          </form>
        )}
      </PageShell>
    </>
  );
}
