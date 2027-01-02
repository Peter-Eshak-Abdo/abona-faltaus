"use client";

import { useEffect, useMemo, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { ClipboardList, FileSpreadsheet, Phone, Printer, RefreshCw, Search, Trash2 } from "lucide-react";
import ConfirmDialog from "@/components/shell/ConfirmDialog";
import { Select } from "@/components/shell/Field";
import { SectionHeading, SurfaceCard } from "@/components/shell/PageShell";
import PillTabs from "@/components/shell/PillTabs";
import { EmptyState } from "@/components/shell/States";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { normalizeArabicSearch } from "@/lib/arabic-search";
import { answerText, receiptNumber, RESPONSE_STATUSES, type ResponseStatus } from "@/lib/church-forms";
import { csvFile } from "@/lib/csv";
import { dateLocale } from "@/lib/date-locale";
import { serverMessage } from "@/lib/error-message";
import { formsAction, FormsError } from "@/lib/forms-client";
import { downloadFile } from "@/lib/share";
import { toast } from "@/lib/toast";
import { cn } from "@/lib/utils";
import type { ChurchForm, ChurchFormResponse, FormField } from "@/types/forms";

const PAGE = 25;
const COUNTED: FormField["type"][] = ["multiple_choice", "checkboxes", "rating"];

/** The answers of one form: search, state, totals, and the ways out of the site. */
export default function FormResponses({ form, responses, marks, onChange, onRefresh }: { form: ChurchForm; responses: ChurchFormResponse[]; marks: boolean; onChange: (next: ChurchFormResponse[]) => void; onRefresh: () => void }) {
  const t = useTranslations("Forms");
  const locale = useLocale();
  const [view, setView] = useState<"answers" | "summary">("answers");
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState<ResponseStatus | "">("");
  const [limit, setLimit] = useState(PAGE);
  const [removing, setRemoving] = useState<ChurchFormResponse | null>(null);
  const [printing, setPrinting] = useState(false);
  const when = (r: ChurchFormResponse) => new Date(r.submitted_at).toLocaleString(dateLocale(locale), { dateStyle: "medium", timeStyle: "short" });

  const shown = useMemo(() => {
    const words = normalizeArabicSearch(query).split(/\s+/).filter(Boolean);
    return responses.filter((r) => {
      if (status && (r.status ?? "new") !== status) return false;
      const all = normalizeArabicSearch([receiptNumber(r.id), r.note ?? "", ...Object.values(r.responses).map(answerText)].join(" "));
      return words.every((w) => all.includes(w));
    });
  }, [responses, query, status]);

  // All of them are on the page while it prints, not the first page only.
  useEffect(() => {
    if (!printing) return;
    window.print();
    const done = setTimeout(() => setPrinting(false));
    return () => clearTimeout(done);
  }, [printing]);

  const fail = (err: unknown) => toast.error(err instanceof FormsError && err.code === "not_ready" ? t("notReady") : serverMessage(err instanceof FormsError ? err.message : "", t("notChanged")));
  const mark = async (r: ChurchFormResponse, next: ResponseStatus) => {
    const before = responses;
    onChange(responses.map((x) => (x.id === r.id ? { ...x, status: next } : x)));
    try {
      await formsAction({ action: "mark_response", responseId: r.id, status: next });
    } catch (err) {
      onChange(before);
      fail(err);
    }
  };
  const remove = async (r: ChurchFormResponse) => {
    try {
      await formsAction({ action: "delete_response", responseId: r.id });
      onChange(responses.filter((x) => x.id !== r.id));
      setRemoving(null);
      toast.success(t("answerDeleted"));
    } catch (err) {
      fail(err);
    }
  };
  const save = () => {
    const head = [t("receipt"), t("submittedOn"), ...(marks ? [t("status")] : []), ...form.fields.map((f) => f.label)];
    const rows = shown.map((r) => [receiptNumber(r.id), when(r), ...(marks ? [t(`statuses.${r.status ?? "new"}`)] : []), ...form.fields.map((f) => answerText(r.responses[f.id]))]);
    downloadFile(csvFile(form.title, [head, ...rows]));
    toast.success(t("excelFileExported"));
  };

  return (
    <section aria-labelledby="answers-title" className="grid grid-cols-[minmax(0,1fr)] gap-3">
      <div className="print:hidden">
        <SectionHeading
          id="answers-title"
          icon={<ClipboardList />}
          action={<Button type="button" variant="ghost" className="size-11 px-0" aria-label={t("refresh")} onClick={onRefresh}><RefreshCw aria-hidden /></Button>}
        >
          {t("answersTitle", { count: responses.length })}
        </SectionHeading>
      </div>
      {responses.length === 0 ? (
        <EmptyState icon={<ClipboardList />} title={t("noResponsesYet")} hint={t("shareTheLinkAndResponsesWill")} />
      ) : (
        <>
          <div className="flex flex-wrap items-center gap-2 print:hidden">
            <PillTabs size="sm" label={t("view")} value={view} onChange={setView} options={[{ value: "answers", label: t("individualResponses") }, { value: "summary", label: t("summary") }]} />
            <span className="flex-1" />
            <Button type="button" variant="outline" className="min-h-11" onClick={save}><FileSpreadsheet aria-hidden /> {t("exportExcel")}</Button>
            <Button type="button" variant="outline" className="min-h-11" onClick={() => setPrinting(true)}><Printer aria-hidden /> {t("print")}</Button>
          </div>
          {view === "summary" ? (
            <Summary form={form} responses={responses} marks={marks} />
          ) : (
            <>
              <div className="flex flex-wrap gap-2 print:hidden">
                <label className="relative min-w-0 flex-1 basis-56">
                  <span className="sr-only">{t("search")}</span>
                  <Search aria-hidden className="pointer-events-none absolute start-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
                  <Input type="search" className="ps-9" placeholder={t("search")} value={query} onChange={(e) => { setQuery(e.target.value); setLimit(PAGE); }} />
                </label>
                {marks && (
                  <Select aria-label={t("status")} className="w-auto" value={status} onChange={(e) => setStatus(e.target.value as ResponseStatus | "")}>
                    <option value="">{t("anyStatus")}</option>
                    {RESPONSE_STATUSES.map((s) => <option key={s} value={s}>{t(`statuses.${s}`)}</option>)}
                  </Select>
                )}
              </div>
              <h2 className="hidden font-heading text-2xl font-bold print:block">{form.title}</h2>
              <p className="text-sm text-muted-foreground" aria-live="polite">{t("foundN", { count: shown.length })}</p>
              <ul className="grid grid-cols-[minmax(0,1fr)] gap-3">
                {(printing ? shown : shown.slice(0, limit)).map((r) => (
                  <li key={r.id} className="break-inside-avoid">
                    <SurfaceCard data-testid="form-answer" className="grid gap-3">
                      <div className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
                        <bdi className="font-mono font-bold text-foreground">{receiptNumber(r.id)}</bdi>
                        <time dateTime={r.submitted_at}>{when(r)}</time>
                        {marks && <StatusBadge status={r.status ?? "new"} />}
                      </div>
                      <dl className="grid gap-x-4 gap-y-2 sm:grid-cols-2">
                        {form.fields.map((f) => {
                          const answer = answerText(r.responses[f.id]);
                          return (
                            <div key={f.id} className={cn("min-w-0", f.type === "paragraph" && "sm:col-span-2")}>
                              <dt className="text-xs font-bold text-muted-foreground">{f.label}</dt>
                              <dd dir="auto" className="whitespace-pre-line break-words text-start">
                                {f.type === "phone" && answer ? <a href={`tel:${answer}`} className="inline-flex min-h-9 items-center gap-1 font-bold text-primary-readable underline underline-offset-4"><Phone aria-hidden className="size-4" /> <bdi>{answer}</bdi></a> : answer || "—"}
                              </dd>
                            </div>
                          );
                        })}
                      </dl>
                      {marks && (
                        <div className="flex flex-wrap items-center gap-2 border-t border-border pt-3 print:hidden">
                          <Select aria-label={t("changeStatus")} className="w-auto" value={r.status ?? "new"} onChange={(e) => void mark(r, e.target.value as ResponseStatus)}>
                            {RESPONSE_STATUSES.map((s) => <option key={s} value={s}>{t(`statuses.${s}`)}</option>)}
                          </Select>
                          <Button type="button" variant="ghost" className="ms-auto min-h-11 text-danger" onClick={() => setRemoving(r)}><Trash2 aria-hidden /> {t("delete")}</Button>
                        </div>
                      )}
                    </SurfaceCard>
                  </li>
                ))}
              </ul>
              {shown.length > limit && <Button type="button" variant="outline" className="min-h-11 print:hidden" onClick={() => setLimit(limit + PAGE)}>{t("more")}</Button>}
            </>
          )}
        </>
      )}
      {removing && <ConfirmDialog title={t("deleteAnswerTitle")} confirm={t("delete")} onConfirm={() => remove(removing)} onClose={() => setRemoving(null)} />}
    </section>
  );
}

const TONE: Record<ResponseStatus, string> = { new: "bg-primary/10 text-primary-readable", seen: "bg-muted text-foreground", accepted: "bg-success/15 text-success", waiting: "bg-muted text-foreground", declined: "bg-danger/10 text-danger" };
function StatusBadge({ status }: { status: ResponseStatus }) {
  const t = useTranslations("Forms");
  return <span className={cn("rounded-full px-3 py-1 text-xs font-bold", TONE[status])}>{t(`statuses.${status}`)}</span>;
}

/** How often each option was chosen; for the other questions, how many answered. */
function Summary({ form, responses, marks }: { form: ChurchForm; responses: ChurchFormResponse[]; marks: boolean }) {
  const t = useTranslations("Forms");
  const locale = useLocale();
  const n = (v: number) => v.toLocaleString(locale);
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      {marks && (
        <SurfaceCard>
          <h3 className="mb-2 font-bold">{t("status")}</h3>
          <Bars total={responses.length} rows={RESPONSE_STATUSES.map((s) => [t(`statuses.${s}`), responses.filter((r) => (r.status ?? "new") === s).length])} />
        </SurfaceCard>
      )}
      {form.fields.map((f) => {
        const answers = responses.map((r) => r.responses[f.id]).filter((a) => a !== undefined && a !== "");
        const options = f.type === "rating" ? ["5", "4", "3", "2", "1"] : (f.options ?? []);
        const average = f.type === "rating" && answers.length ? answers.reduce<number>((s, a) => s + Number(a), 0) / answers.length : null;
        const sum = f.type === "number" ? answers.reduce<number>((s, a) => s + Number(a), 0) : null;
        return (
          <SurfaceCard key={f.id}>
            <h3 className="font-bold">{f.label}</h3>
            <p className="mb-2 text-sm text-muted-foreground">
              {t("answersN", { count: answers.length })}
              {average !== null && ` · ${t("average", { n: average.toLocaleString(locale, { maximumFractionDigits: 1 }) })}`}
              {sum !== null && ` · ${t("sum", { n: n(sum) })}`}
            </p>
            {COUNTED.includes(f.type) && <Bars total={answers.length} rows={options.map((o) => [f.type === "rating" ? t("starsN", { n: Number(o) }) : o, answers.filter((a) => (Array.isArray(a) ? a.includes(o) : String(a) === o)).length])} />}
          </SurfaceCard>
        );
      })}
    </div>
  );
}
function Bars({ rows, total }: { rows: [string, number][]; total: number }) {
  const locale = useLocale();
  return (
    <ul className="grid gap-2">
      {rows.map(([label, count]) => (
        <li key={label}>
          <div className="flex justify-between gap-3 text-sm"><span className="min-w-0 break-words">{label}</span><bdi className="font-bold">{count.toLocaleString(locale)}</bdi></div>
          <div aria-hidden className="h-2 overflow-hidden rounded-full bg-muted"><div className="h-full rounded-full bg-primary" style={{ width: `${total ? (count / total) * 100 : 0}%` }} /></div>
        </li>
      ))}
    </ul>
  );
}
