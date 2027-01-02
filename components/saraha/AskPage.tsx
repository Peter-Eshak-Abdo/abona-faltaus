"use client";

import { useEffect, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { CheckCircle2, CloudOff, EyeOff, MessageCircleReply, Send, Trash2 } from "lucide-react";
import CareCard from "@/components/community/CareCard";
import PageSkeleton from "@/components/loading/PageSkeleton";
import { getSaraha, SarahaError } from "@/components/saraha/api";
import Field from "@/components/shell/Field";
import PageHeader from "@/components/shell/PageHeader";
import { PageShell, SectionHeading, SurfaceCard } from "@/components/shell/PageShell";
import { SwitchRow } from "@/components/settings/rows";
import UnavailableCard from "@/components/UnavailableCard";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { dateLocale } from "@/lib/date-locale";
import { serverMessage } from "@/lib/error-message";
import { sendOrQueue } from "@/lib/offline/background-sync";
import { deviceNumber, lookStyle, MAX_SENT, readDescription, sentKey, type PublicAnswer, type SarahaLink, type SentMessage } from "@/lib/saraha";
import { toast } from "@/lib/toast";
import { useDraft } from "@/lib/use-draft";
import { useStoredState } from "@/lib/use-stored-state";

const MAX = 2000;
const NONE: SentMessage[] = [];
const list = (raw: string): SentMessage[] => {
  const value: unknown = JSON.parse(raw);
  return Array.isArray(value) ? value.filter((m): m is SentMessage => typeof m?.id === "string" && typeof m.text === "string" && typeof m.at === "number") : [];
};

/** The page behind a box's link: whoever opens it writes, and finds the answers here again. */
export default function AskPage({ slug }: { slug: string }) {
  const t = useTranslations("Saraha");
  const tr = useTranslations("Resilience");
  const locale = useLocale();
  const [link, setLink] = useState<SarahaLink | null>(null);
  const [answers, setAnswers] = useState<PublicAnswer[]>([]);
  const [state, setState] = useState<"loading" | "ready" | "missing" | "offline">("loading");
  const [attempt, setAttempt] = useState(0);
  const [text, setText, clearText] = useDraft(`saraha_${slug}`, "");
  const [signed, setSigned] = useState(false);
  const [name, setName] = useState("");
  const [trap, setTrap] = useState("");
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState<"sent" | "queued" | null>(null);
  const [care, setCare] = useState(false);
  const [sent, setSent] = useStoredState<SentMessage[]>(sentKey(slug), NONE, { parse: list });
  const [replies, setReplies] = useState<Record<string, string>>({});
  const ids = sent.map((m) => m.id).join(",");

  useEffect(() => {
    let live = true;
    getSaraha<{ link: SarahaLink; answers?: PublicAnswer[] }>(`slug=${encodeURIComponent(slug)}`).then(
      (d) => {
        if (!live) return;
        setLink(d.link);
        setAnswers(d.answers ?? []);
        setState("ready");
      },
      (err) => live && setState(err instanceof SarahaError && err.status === 404 ? "missing" : "offline"),
    );
    return () => {
      live = false;
    };
  }, [slug, attempt]);
  useEffect(() => {
    if (!ids) return;
    let live = true;
    getSaraha<{ replies: { id: string; reply_text: string }[] }>(`replies=${ids}`).then(
      (d) => live && setReplies(Object.fromEntries(d.replies.map((r) => [r.id, r.reply_text]))),
      () => undefined, // the messages are listed without their answers; the next visit asks again
    );
    return () => {
      live = false;
    };
  }, [ids]);

  if (state === "loading") return <PageSkeleton variant="form" width="sm" title={t("openingTheQuestionsBox")} />;
  if (!link) return <UnavailableCard what="question" reason={state === "missing" ? "missing" : "offline"} onRetry={() => { setState("loading"); setAttempt((n) => n + 1); }} />;
  const box = readDescription(link.description);

  const send = async (e?: React.FormEvent) => {
    e?.preventDefault();
    const content = text.trim();
    if (busy) return;
    if (content.length < 2) return void toast.error(t("pleaseWriteYourQuestionFirst"));
    setBusy(true);
    try {
      const result = await sendOrQueue({ kind: "saraha", url: "/api/saraha", body: { action: "send_message", linkId: link.id, content, website: trap, device: deviceNumber(), ...(signed && name.trim() && { name }) } });
      const keep = (id: string, how: "sent" | "queued") => {
        setSent((old) => [{ id, text: content, at: Date.now() }, ...old].slice(0, MAX_SENT));
        setDone(how);
        clearText();
      };
      if (result.status === "queued") return keep(result.id, "queued");
      const data = (await result.response.json()) as { id?: string; error?: string; code?: string; crisis?: boolean };
      if (result.status === "sent") {
        if (data.id) keep(data.id, "sent");
        else setDone("sent");
        setCare(data.crisis === true);
      } else toast.error(data.code === "blocked" ? t("blockedWords") : serverMessage(data.error, t("theQuestionCouldNotBeSent")));
    } catch {
      toast.error(tr("keptDraft"), { duration: 15_000, action: { label: tr("retry"), onClick: () => void send() } });
    } finally {
      setBusy(false);
    }
  };
  const day = (when: string | number) => new Date(when).toLocaleDateString(dateLocale(locale), { day: "numeric", month: "long", year: "numeric" });

  return (
    <div className="min-h-dvh" style={lookStyle(box.look)}>
      <PageHeader title={link.title} subtitle={t("boxOf")} width="sm" />
      <PageShell width="sm" className="grid grid-cols-[minmax(0,1fr)] gap-4">
        {care && <CareCard onClose={() => setCare(false)} />}
        <SurfaceCard>
          {done ? (
            <div role="status" className="grid justify-items-center gap-3 py-4 text-center" data-testid="saraha-sent">
              {done === "sent" ? <CheckCircle2 aria-hidden className="size-12 text-primary" /> : <CloudOff aria-hidden className="size-12 text-primary" />}
              <h2 className="font-heading text-xl font-bold">{t(done === "sent" ? "yourQuestionHasReachedTheServant" : "keptForLater")}</h2>
              <p className="max-w-sm whitespace-pre-line leading-relaxed">{done === "sent" ? box.thanks || t("prayForOurServiceGodBless") : t("keptForLaterHint")}</p>
              <p className="max-w-sm text-sm leading-relaxed text-muted-foreground">{t("answerComesHere")}</p>
              <Button type="button" variant="outline" className="min-h-11" onClick={() => setDone(null)}>{t("sendAnotherQuestion")}</Button>
            </div>
          ) : (
            <form onSubmit={(e) => void send(e)} noValidate className="grid grid-cols-[minmax(0,1fr)] gap-4">
              {box.text && <p dir="auto" className="whitespace-pre-line text-start leading-relaxed">{box.text}</p>}
              <p className="flex items-start gap-2 rounded-xl border border-border p-3 text-sm leading-relaxed"><EyeOff aria-hidden className="mt-1 size-4 shrink-0 text-primary" /> {t("howPrivate")}</p>
              {/* Nobody sees this field; programs that fill every field are ignored. */}
              <input type="text" name="website" tabIndex={-1} autoComplete="off" aria-hidden="true" value={trap} onChange={(e) => setTrap(e.target.value)} className="absolute -start-[9999px] h-px w-px opacity-0" />
              <Field label={t("writeYourQuestionHere")} hint={t("charsOf", { count: text.length.toLocaleString(locale), max: MAX.toLocaleString(locale) })}>
                {(c) => <Textarea {...c} dir="auto" className="min-h-40 leading-relaxed" maxLength={MAX} value={text} onChange={(e) => setText(e.target.value)} placeholder={t("writeWhateverIsOnYourHeart")} />}
              </Field>
              <div>
                <SwitchRow label={t("signIt")} hint={t("signItHint")} checked={signed} onChange={setSigned} />
                {signed && <Input aria-label={t("yourName")} placeholder={t("yourName")} dir="auto" maxLength={60} autoComplete="name" value={name} onChange={(e) => setName(e.target.value)} />}
              </div>
              <Button type="submit" className="min-h-12" disabled={busy || text.trim().length < 2}><Send aria-hidden className="rtl:-scale-x-100" /> {busy ? t("sending") : t(signed && name.trim() ? "sendSigned" : "sendAnonymously")}</Button>
            </form>
          )}
        </SurfaceCard>

        {sent.length > 0 && (
          <SurfaceCard>
            <SectionHeading icon={<MessageCircleReply />} hint={t("yourMessagesHint")}>{t("yourMessages")}</SectionHeading>
            <ul className="grid gap-3" data-testid="saraha-mine">
              {sent.map((m) => (
                <li key={m.id} className="grid gap-2 rounded-xl border border-border p-3">
                  <p dir="auto" className="whitespace-pre-line break-words text-start leading-relaxed">{m.text}</p>
                  {replies[m.id] ? <Reply text={replies[m.id]} /> : <p className="text-sm text-muted-foreground">{t("noAnswerYet")} · {day(m.at)}</p>}
                </li>
              ))}
            </ul>
            <Button type="button" variant="ghost" className="mt-2 min-h-11" onClick={() => setSent([])}><Trash2 aria-hidden /> {t("forgetMessages")}</Button>
          </SurfaceCard>
        )}

        {answers.length > 0 && (
          <SurfaceCard>
            <SectionHeading hint={t("publicAnswersHint")}>{t("publicAnswers")}</SectionHeading>
            <ul className="grid gap-3" data-testid="saraha-public">
              {answers.map((a) => (
                <li key={a.id} className="grid gap-2 rounded-xl border border-border p-3">
                  <p dir="auto" className="whitespace-pre-line break-words text-start font-bold leading-relaxed">{a.content}</p>
                  <Reply text={a.reply_text} />
                </li>
              ))}
            </ul>
          </SurfaceCard>
        )}
      </PageShell>
    </div>
  );
}

function Reply({ text }: { text: string }) {
  const t = useTranslations("Saraha");
  return (
    <div className="border-s-4 border-primary ps-3">
      <p className="text-xs font-bold text-primary-readable">{t("answerOfServant")}</p>
      <p dir="auto" className="whitespace-pre-line break-words text-start leading-relaxed">{text}</p>
    </div>
  );
}
