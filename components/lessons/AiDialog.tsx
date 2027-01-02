"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { Sparkles } from "lucide-react";
import VoiceRecorderButton from "@/components/notes/VoiceRecorderButton";
import OfflineAiNotice from "@/components/OfflineAiNotice";
import Field, { Select } from "@/components/shell/Field";
import Modal from "@/components/shell/Modal";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { errorMessage, serverMessage } from "@/lib/error-message";
import { AI_TIMEOUT_MS, fetchWithTimeout } from "@/lib/fetch-timeout";
import type { Plan } from "@/lib/lessons";
import { toast } from "@/lib/toast";
import { useOnlineStatus } from "@/lib/use-stored-state";

const LENGTHS = ["n15MinutesBrief", "n30MinutesStandard", "n45MinutesDetailed", "oneHourStudy"] as const;
const STYLES = ["storytelling", "spiritualAndContemplative", "studyAndDoctrine", "activitiesAndGames"] as const;
const INCLUDE = { includeVerses: "bibleVerses", includeFatherQuotes: "sayingsOfTheFathers", includePrayer: "prayer", includeActivity: "activity", includeSummary: "summary" } as const;

/** A first draft of the explanation. The servant reads, checks and changes it. */
export default function AiDialog({ title, plan, text, onDone, onClose }: { title: string; plan: Plan; text: string; onDone: (body: string, title: string) => void; onClose: () => void }) {
  const t = useTranslations("Lessons");
  const tx = useTranslations("Lesson");
  const online = useOnlineStatus();
  const [topic, setTopic] = useState(title);
  const [length, setLength] = useState<(typeof LENGTHS)[number]>("n30MinutesStandard");
  const [style, setStyle] = useState<(typeof STYLES)[number]>("storytelling");
  const [options, setOptions] = useState({ includeVerses: true, includeFatherQuotes: true, includePrayer: false, includeActivity: false, includeSummary: true });
  const [extra, setExtra] = useState("");
  const [sources, setSources] = useState("");
  const [busy, setBusy] = useState(false);
  const write = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!topic.trim() || busy) return;
    setBusy(true);
    try {
      const res = await fetchWithTimeout("/api/notes/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ noteText: text, requirements: { topic, audience: plan.audience || tx("prepAndSecondary"), duration: tx(length), style: tx(style), mainGoal: plan.goal ?? "" }, options, extraDetails: extra, extraSources: sources.split("\n").map((s) => s.trim()).filter(Boolean).slice(0, 10), format: "full" }),
      }, AI_TIMEOUT_MS);
      const data = (await res.json()) as { result?: string; error?: string };
      if (!res.ok || !data.result) throw new Error(data.error);
      onDone(data.result, topic.trim());
    } catch (err) {
      toast.error(serverMessage(errorMessage(err), t("aiFailed")));
    } finally {
      setBusy(false);
    }
  };
  return (
    <Modal title={tx("generateTheLessonWithAI")} onClose={onClose}>
      <form onSubmit={write} className="grid grid-cols-[minmax(0,1fr)] gap-4">
        <p className="text-sm leading-relaxed text-muted-foreground">{t("aiHint")}</p>
        <Field label={tx("lessonTopicOrTitle")} required>{(c) => <Input {...c} dir="auto" maxLength={300} value={topic} placeholder={tx("eGLoveDavidAndGoliath")} onChange={(e) => setTopic(e.target.value)} />}</Field>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label={tx("approximateLength")}>{(c) => <Select {...c} value={length} onChange={(e) => setLength(e.target.value as typeof length)}>{LENGTHS.map((k) => <option key={k} value={k}>{tx(k)}</option>)}</Select>}</Field>
          <Field label={tx("teachingStyle")}>{(c) => <Select {...c} value={style} onChange={(e) => setStyle(e.target.value as typeof style)}>{STYLES.map((k) => <option key={k} value={k}>{tx(k)}</option>)}</Select>}</Field>
        </div>
        <fieldset>
          <legend className="mb-1 text-sm font-bold">{tx("include")}</legend>
          <div className="grid grid-cols-2 gap-x-3 sm:grid-cols-3">
            {(Object.keys(INCLUDE) as (keyof typeof INCLUDE)[]).map((k) => (
              <label key={k} className="flex min-h-11 cursor-pointer items-center gap-2 text-sm"><input type="checkbox" className="size-5 shrink-0 accent-primary" checked={options[k]} onChange={(e) => setOptions({ ...options, [k]: e.target.checked })} /> {tx(INCLUDE[k])}</label>
            ))}
          </div>
        </fieldset>
        <Field label={tx("extraNotes")}>{(c) => <Textarea {...c} dir="auto" maxLength={3000} value={extra} placeholder={tx("eGMyGroupIsUnder")} onChange={(e) => setExtra(e.target.value)} />}</Field>
        <VoiceRecorderButton onTranscript={(said) => setExtra((old) => (old ? `${old} ${said}` : said))} />
        <Field label={tx("extraSourcesLinksOrText")} hint={t("oneOnALine")}>{(c) => <Textarea {...c} dir="auto" rows={2} value={sources} placeholder={tx("commentaryLinkOrReferenceText")} onChange={(e) => setSources(e.target.value)} />}</Field>
        <OfflineAiNotice />
        <Button type="submit" className="min-h-12" disabled={busy || !online || !topic.trim()}><Sparkles aria-hidden /> {busy ? tx("writingTheLesson") : tx("generate")}</Button>
      </form>
    </Modal>
  );
}
