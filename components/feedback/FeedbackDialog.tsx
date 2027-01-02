"use client";

import { useState } from "react";
import Image from "next/image";
import { Camera, CheckCircle2, ImagePlus, Loader2, Mail, Send, Trash2 } from "lucide-react";
import { useTranslations } from "next-intl";
import Field from "@/components/shell/Field";
import Modal from "@/components/shell/Modal";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { canCapture, capturePage, pictureOf } from "@/lib/feedback-picture";
import { sendOrQueue } from "@/lib/offline/background-sync";
import { CONTEXT_KEYS, FEEDBACK_KINDS, FEEDBACK_LIMITS, type FeedbackContext, type FeedbackKind, feedbackMailto } from "@/lib/site-feedback";
import { useDraft } from "@/lib/use-draft";
import { cn } from "@/lib/utils";

const EMPTY: { category: FeedbackKind | null; message: string; contact: string } = { category: null, message: "", contact: "" };
type State = "writing" | "sending" | "sent" | "queued" | "tooMany" | "mail";

export default function FeedbackDialog({ context, onClose }: { context: FeedbackContext; onClose: () => void }) {
  const t = useTranslations("Feedback");
  const tShell = useTranslations("Shell");
  const [draft, setDraft, clear] = useDraft("site-feedback", EMPTY, { warn: false });
  const [withContext, setWithContext] = useState(true);
  const [shot, setShot] = useState<string | null>(null);
  const [shotError, setShotError] = useState(false);
  const [hidden, setHidden] = useState(false);
  const [website, setWebsite] = useState("");
  const [state, setState] = useState<State>("writing");
  const [tried, setTried] = useState(false);
  const [opened] = useState(() => Date.now());
  const [details] = useState(() => CONTEXT_KEYS.filter((k) => context[k]));
  // Words were selected on the page: the note is most likely about them.
  const category = draft.category ?? (context.selection ? "text" : null);
  const short = draft.message.trim().length < 3;
  const body = () => ({ category: category ?? "other", message: draft.message.trim(), contact: draft.contact.trim(), context: withContext ? context : {}, screenshot: shot });

  const take = async (picture: Promise<string | null>, asked = true) => {
    const url = await picture;
    setHidden(false);
    if (url) setShot(url);
    setShotError(!url && asked);
  };
  const send = async () => {
    setTried(true);
    if (!category || short) return;
    setState("sending");
    const result = await sendOrQueue({ kind: "feedback", url: "/api/site-feedback", body: { ...body(), website, elapsed: Date.now() - opened } });
    if (result.status === "refused") return setState(result.response.status === 429 ? "tooMany" : "mail");
    clear();
    setState(result.status);
  };
  const done = state === "sent" || state === "queued";

  return (
    <div data-testid="feedback-dialog" className={cn("relative z-[70]", hidden && "invisible")}>
      <Modal
        title={t("open")}
        onClose={onClose}
        footer={
          done ? (
            <Button type="button" className="min-h-11 w-full" onClick={onClose}>{tShell("close")}</Button>
          ) : state === "mail" ? (
            <Button asChild className="min-h-11 w-full"><a href={feedbackMailto(body())}><Mail aria-hidden /> {t("byMail")}</a></Button>
          ) : (
            <Button type="button" data-testid="feedback-send" className="min-h-11 w-full" disabled={state === "sending"} onClick={() => void send()}>
              {state === "sending" ? <Loader2 aria-hidden className="animate-spin" /> : <Send aria-hidden className="rtl:-scale-x-100" />} {t(state === "sending" ? "sending" : "send")}
            </Button>
          )
        }
      >
        <div aria-live="polite">
          {done ? (
            <div className="grid justify-items-center gap-2 py-6 text-center">
              <CheckCircle2 aria-hidden className="size-12 text-success" />
              <p className="text-lg font-bold">{t(state)}</p>
              <p className="text-muted-foreground">{t("thanks")}</p>
            </div>
          ) : (
            <div className="grid gap-4">
              <fieldset>
                <legend className="mb-2 text-sm font-bold">{t("about")}</legend>
                <div className="flex flex-wrap gap-2">
                  {FEEDBACK_KINDS.map((k) => (
                    <button
                      key={k}
                      type="button"
                      aria-pressed={category === k}
                      onClick={() => setDraft((d) => ({ ...d, category: k }))}
                      className="min-h-11 rounded-full border border-border bg-card px-4 text-sm font-bold hover:bg-muted aria-pressed:border-primary aria-pressed:bg-primary aria-pressed:text-primary-foreground"
                    >
                      {t(`kinds.${k}`)}
                    </button>
                  ))}
                </div>
                {tried && !category && <p role="alert" className="mt-1 text-sm font-bold text-danger">{t("chooseKind")}</p>}
              </fieldset>
              {context.selection && withContext && (
                <blockquote dir="auto" className="line-clamp-3 border-s-4 border-primary ps-3 text-sm text-muted-foreground">{context.selection}</blockquote>
              )}
              <Field label={t("message")} required error={tried && short && t("writeMore")}>
                {(control) => <Textarea {...control} rows={4} maxLength={FEEDBACK_LIMITS.message} dir="auto" placeholder={t("messageHint")} className="text-base" value={draft.message} onChange={(e) => setDraft((d) => ({ ...d, category, message: e.target.value }))} />}
              </Field>
              <Field label={t("contact")} hint={t("contactHint")}>
                {(control) => <Input {...control} maxLength={FEEDBACK_LIMITS.contact} dir="auto" className="h-11 text-base" value={draft.contact} onChange={(e) => setDraft((d) => ({ ...d, contact: e.target.value }))} />}
              </Field>
              {/* Only a robot fills this. */}
              <input tabIndex={-1} autoComplete="off" aria-hidden name="website" value={website} onChange={(e) => setWebsite(e.target.value)} className="hidden" />

              <div className="flex flex-wrap items-center gap-2">
                {shot ? (
                  <>
                    <Image src={shot} alt={t("picture")} width={120} height={80} unoptimized className="h-20 w-auto rounded-lg border border-border object-contain" />
                    <Button type="button" variant="ghost" className="min-h-11" onClick={() => setShot(null)}><Trash2 aria-hidden /> {t("removePicture")}</Button>
                  </>
                ) : (
                  <>
                    {canCapture() && (
                      <Button
                        type="button"
                        variant="outline"
                        className="min-h-11"
                        onClick={() => {
                          setHidden(true);
                          void take(capturePage(), false);
                        }}
                      >
                        <Camera aria-hidden /> {t("capture")}
                      </Button>
                    )}
                    <label className="inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-lg border border-border px-4 text-sm font-semibold hover:bg-muted focus-within:ring-2 focus-within:ring-ring">
                      <ImagePlus aria-hidden className="size-4" /> {t("addPicture")}
                      <input
                        type="file"
                        accept="image/*"
                        className="sr-only"
                        onChange={(e) => {
                          const file = e.target.files?.[0];
                          e.target.value = "";
                          if (file) void take(pictureOf(file));
                        }}
                      />
                    </label>
                  </>
                )}
                {shotError && <p role="alert" className="w-full text-sm font-bold text-danger">{t("pictureFailed")}</p>}
              </div>

              <div className="rounded-xl border border-border p-3 text-sm">
                <label className="flex min-h-11 cursor-pointer items-center gap-3 font-bold">
                  <input type="checkbox" className="size-5 accent-primary" checked={withContext} onChange={(e) => setWithContext(e.target.checked)} />
                  {t("withContext")}
                </label>
                {withContext && (
                  <details>
                    <summary className="min-h-8 cursor-pointer text-muted-foreground">{t("whatIsSent")}</summary>
                    <dl className="mt-1 space-y-1 text-xs">
                      {details.map((k) => (
                        <div key={k} className="flex gap-2">
                          <dt className="w-24 shrink-0 text-muted-foreground">{t(`context.${k}`)}</dt>
                          <dd dir="auto" className="line-clamp-2 min-w-0 break-words">{context[k]}</dd>
                        </div>
                      ))}
                    </dl>
                  </details>
                )}
              </div>
              {state === "tooMany" && <p role="alert" className="text-sm font-bold text-danger">{t("tooMany")}</p>}
              {state === "mail" && <p role="alert" className="text-sm font-bold">{t("mailBody")}</p>}
            </div>
          )}
        </div>
      </Modal>
    </div>
  );
}
