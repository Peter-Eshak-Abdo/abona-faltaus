"use client";

import { useState } from "react";
import { CheckCircle2, Loader2, Mail, Send, X } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { errorLang } from "@/lib/errors/error-catalog";
import { buildReport, reportMailto, reportRows, type IssueContext } from "@/lib/errors/report";
import { REPORT_TEXT } from "@/lib/errors/report-texts";
import { sendOrQueue } from "@/lib/offline/background-sync";
import { useModalA11y } from "@/lib/use-modal-a11y";

type Status = "idle" | "sending" | "sent" | "queued" | "mail" | "tooMany";

/** The report window. Needs no provider: it is also used by the global error pages. */
export default function ReportIssueDialog({ context, locale, onClose }: { context: IssueContext; locale: string; onClose: () => void }) {
  const lang = errorLang(locale);
  const t = REPORT_TEXT[lang];
  const dialogRef = useModalA11y(onClose, t.title);
  const [note, setNote] = useState("");
  const [status, setStatus] = useState<Status>("idle");
  const [preview] = useState(() => reportRows(buildReport(context)).filter(([k]) => k !== "What the visitor wrote"));
  const [mailto, setMailto] = useState("");
  const finished = status === "sent" || status === "queued";

  async function send() {
    setStatus("sending");
    const report = buildReport(context, note);
    const result = await sendOrQueue({ kind: "report", url: "/api/report-issue", body: report });
    if (result.status === "sent") {
      setStatus("sent");
      toast.success(t.sent);
    } else if (result.status === "queued") {
      setStatus("queued");
      toast.success(t.queued);
    } else if (result.response.status === 429) {
      setStatus("tooMany");
    } else {
      const link = reportMailto(report);
      setMailto(link);
      setStatus("mail");
      window.location.href = link;
    }
  }

  return (
    <div
      ref={dialogRef}
      data-testid="report-dialog"
      lang={lang}
      dir={lang === "ar" ? "rtl" : "ltr"}
      className="fixed inset-0 z-[70] flex items-end justify-center bg-black/60 sm:items-center sm:p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="flex max-h-[90dvh] w-full max-w-lg flex-col rounded-t-3xl border border-border bg-popover text-start text-popover-foreground shadow-sm sm:rounded-2xl">
        <div className="flex items-center gap-2 border-b border-border py-2 pe-2 ps-4">
          <h2 className="font-heading min-w-0 flex-1 text-lg font-bold">{t.title}</h2>
          <button type="button" onClick={onClose} aria-label={t.close} className="grid size-11 shrink-0 place-items-center rounded-full hover:bg-muted">
            <X aria-hidden className="size-5" />
          </button>
        </div>
        <div className="min-h-0 flex-1 space-y-3 overflow-y-auto p-4" aria-live="polite">
          {finished ? (
            <div className="grid justify-items-center gap-2 py-6 text-center">
              <CheckCircle2 aria-hidden className="size-12 text-success" />
              <p className="text-lg font-bold">{status === "sent" ? t.sent : t.queued}</p>
              <p className="text-sm text-muted-foreground">{t.sentBody}</p>
            </div>
          ) : (
            <>
              <label className="block space-y-2 text-sm font-semibold">
                <span>{t.intro}</span>
                <textarea
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  maxLength={1000}
                  rows={3}
                  placeholder={t.placeholder}
                  className="w-full rounded-xl border border-border bg-background p-3 text-base font-normal text-foreground"
                />
              </label>
              <details className="rounded-xl border border-border p-3 text-sm">
                <summary className="min-h-6 cursor-pointer font-semibold">{t.details}</summary>
                <dl dir="ltr" className="mt-2 space-y-1 text-start text-xs">
                  {preview.map(([k, v]) => (
                    <div key={k} className="flex gap-2">
                      <dt className="w-24 shrink-0 text-muted-foreground">{k}</dt>
                      <dd className="min-w-0 break-words">{v}</dd>
                    </div>
                  ))}
                </dl>
              </details>
              <p className="text-xs text-muted-foreground">{t.privacy}</p>
              {status === "tooMany" && <p role="alert" className="text-sm font-semibold text-danger">{t.tooMany}</p>}
              {status === "mail" && <p role="alert" className="text-sm">{t.mailBody}</p>}
            </>
          )}
        </div>
        <div className="border-t border-border p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
          {finished ? (
            <Button type="button" className="w-full" onClick={onClose}>
              {t.close}
            </Button>
          ) : status === "mail" ? (
            <Button asChild className="w-full">
              <a href={mailto}>
                <Mail aria-hidden className="size-4" />
                {t.mail}
              </a>
            </Button>
          ) : (
            <Button type="button" className="w-full" disabled={status === "sending"} onClick={() => void send()}>
              {status === "sending" ? <Loader2 aria-hidden className="size-4 animate-spin" /> : <Send aria-hidden className="size-4 rtl:-scale-x-100" />}
              {status === "sending" ? t.sending : t.send}
            </Button>
          )}
        </div>
      </div>
    </div>
  );
}
