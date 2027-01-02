"use client";

import { useMemo, useState } from "react";
import dynamic from "next/dynamic";
import { useLocale, useTranslations } from "next-intl";
import { BookOpen, FileText, Lightbulb, Presentation, Printer, Quote, Share2, Sparkles } from "lucide-react";
import { Link } from "@/i18n/navigation";
import QuoteLibrary from "@/components/daily-verse/QuoteLibrary";
import AiDialog from "@/components/lessons/AiDialog";
import LessonSheet from "@/components/lessons/LessonSheet";
import VersePicker from "@/components/lessons/VersePicker";
import Field from "@/components/shell/Field";
import Modal from "@/components/shell/Modal";
import { SectionHeading, SurfaceCard } from "@/components/shell/PageShell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
import { isEmpty, lessonText, packLesson, PARTS, type Lesson, type Part, type Plan } from "@/lib/lessons";
import { seasonOf } from "@/lib/lesson-season";
import { shareOrCopy } from "@/lib/share";
import { toast } from "@/lib/toast";

const Slides = dynamic(() => import("@/components/slides/PresentationBuilderClient"), { loading: () => <Skeleton className="h-96 w-full rounded-2xl" /> });
const ROWS: Record<Part, string> = { goal: "min-h-20", verse: "min-h-24", intro: "min-h-28", body: "min-h-64", application: "min-h-28", aid: "min-h-20", memory: "min-h-20" };
const join = (old: string | undefined, more: string) => (old?.trim() ? `${old.trim()}\n${more}` : more);

/** One lesson with its parts. Every change goes to `onSave` at once: there is no button to forget. */
export default function LessonEditor({ lesson, folders, onSave }: { lesson: Lesson; folders: string[]; onSave: (next: Pick<Lesson, "id" | "title" | "plan">) => void }) {
  const t = useTranslations("Lessons");
  const locale = useLocale();
  const [now, setNow] = useState({ title: lesson.title, plan: lesson.plan });
  const [tags, setTags] = useState((lesson.plan.tags ?? []).join("، "));
  const [dialog, setDialog] = useState<"verse" | "memory" | "quote" | "ai" | "slides" | null>(null);
  const [withNotes, setWithNotes] = useState(false);
  const [busy, setBusy] = useState<"docx" | "pptx" | null>(null);
  const save = (next: Partial<typeof now>) => {
    const all = { ...now, ...next };
    setNow(all);
    onSave({ id: lesson.id, ...all });
  };
  const set = (next: Plan) => save({ plan: { ...now.plan, ...next } });
  const labels = useMemo(() => ({ ...(Object.fromEntries(PARTS.map((p) => [p, t(`parts.${p}`)])) as Record<Part, string>), quote: t("parts.quote") }), [t]);
  const text = () => lessonText(now, labels);
  const empty = isEmpty(now);

  const share = async () => {
    const link = `${window.location.origin}${locale === "ar" ? "" : `/${locale}`}/preparation/view#${await packLesson(now)}`;
    if ((await shareOrCopy({ title: now.title || t("untitled"), text: now.title || t("untitled"), url: link })) === "copied") toast.success(t("linkCopied"));
  };
  const file = async (kind: "docx" | "pptx") => {
    setBusy(kind);
    try {
      const { exportToPowerPoint, exportToWord } = await import("@/lib/prep-export");
      await (kind === "docx" ? exportToWord : exportToPowerPoint)(now.title || t("untitled"), text());
      toast.success(t("fileSaved"));
    } catch {
      toast.error(t("fileFailed"));
    } finally {
      setBusy(null);
    }
  };

  if (dialog === "slides")
    return (
      <div className="grid grid-cols-[minmax(0,1fr)] gap-3">
        <Button type="button" variant="outline" className="min-h-11 justify-self-start" onClick={() => setDialog(null)}>{t("backToLesson")}</Button>
        <Slides initialTitle={now.title} initialContent={text()} isEmbedded />
      </div>
    );
  return (
    <>
      <div className="grid grid-cols-[minmax(0,1fr)] gap-4 print:hidden" data-testid="lesson-editor">
        <SurfaceCard className="flex flex-wrap gap-2">
          <Button type="button" className="min-h-11" disabled={empty} onClick={() => window.print()}><Printer aria-hidden /> {t("print")}</Button>
          <Button type="button" variant="outline" className="min-h-11" disabled={empty} onClick={() => void share()}><Share2 aria-hidden /> {t("share")}</Button>
          <Button type="button" variant="outline" className="min-h-11" disabled={empty || !!busy} onClick={() => void file("docx")}><FileText aria-hidden /> Word</Button>
          <Button type="button" variant="outline" className="min-h-11" disabled={empty || !!busy} onClick={() => void file("pptx")}><Presentation aria-hidden /> PowerPoint</Button>
          <Button type="button" variant="outline" className="min-h-11" onClick={() => setDialog("slides")}><Presentation aria-hidden /> {t("slides")}</Button>
          <Button type="button" variant="outline" className="min-h-11" onClick={() => setDialog("ai")}><Sparkles aria-hidden /> {t("ai")}</Button>
          <p className="w-full text-sm leading-relaxed text-muted-foreground">{t("shareHint")}</p>
        </SurfaceCard>
        <SurfaceCard className="grid gap-4 sm:grid-cols-2">
          <Field label={t("title")} className="sm:col-span-2">{(c) => <Input {...c} dir="auto" maxLength={200} className="h-12 text-lg font-bold" placeholder={t("titleExample")} value={now.title} onChange={(e) => save({ title: e.target.value })} />}</Field>
          <Field label={t("audience")}>{(c) => <Input {...c} dir="auto" maxLength={80} placeholder={t("audienceExample")} value={now.plan.audience ?? ""} onChange={(e) => set({ audience: e.target.value })} />}</Field>
          <Field label={t("date")}>{(c) => <Input {...c} type="date" value={now.plan.date ?? ""} onChange={(e) => set({ date: e.target.value || undefined, ...(e.target.value && { season: seasonOf(e.target.value, locale) }) })} />}</Field>
          <Field label={t("season")} hint={t("seasonHint")}>{(c) => <Input {...c} dir="auto" maxLength={80} value={now.plan.season ?? ""} onChange={(e) => set({ season: e.target.value })} />}</Field>
          <Field label={t("folder")} hint={t("folderHint")}>
            {(c) => (
              <>
                <Input {...c} dir="auto" maxLength={60} list={`${c.id}-folders`} value={now.plan.folder ?? ""} onChange={(e) => set({ folder: e.target.value })} />
                <datalist id={`${c.id}-folders`}>{folders.map((f) => <option key={f} value={f} />)}</datalist>
              </>
            )}
          </Field>
          <Field label={t("tags")} hint={t("tagsHint")} className="sm:col-span-2">{(c) => <Input {...c} dir="auto" maxLength={300} value={tags} onChange={(e) => { setTags(e.target.value); set({ tags: [...new Set(e.target.value.split(/[,،]/).map((x) => x.trim().slice(0, 30)).filter(Boolean))].slice(0, 12) }); }} />}</Field>
        </SurfaceCard>
        <SurfaceCard className="grid grid-cols-[minmax(0,1fr)] gap-5">
          <SectionHeading hint={t("partsHint")}>{t("plan")}</SectionHeading>
          {PARTS.map((p) => (
            <div key={p} className="grid gap-2">
              <Field label={labels[p]} hint={t(`hints.${p}`)}>{(c) => <Textarea {...c} dir="auto" maxLength={20_000} className={`${ROWS[p]} leading-loose`} value={now.plan[p] ?? ""} onChange={(e) => set({ [p]: e.target.value })} />}</Field>
              {(p === "verse" || p === "memory") && <Button type="button" variant="outline" className="min-h-11 justify-self-start" onClick={() => setDialog(p)}><BookOpen aria-hidden /> {t("fromBible")}</Button>}
              {p === "aid" && <Button asChild variant="outline" className="min-h-11 justify-self-start"><Link href={`/servants/library${now.title.trim() ? `?q=${encodeURIComponent(now.title.trim().slice(0, 120))}` : ""}`}><Lightbulb aria-hidden /> {t("findAids")}</Link></Button>}
              {p === "verse" && (
                <>
                  <Field label={labels.quote} hint={t("hints.quote")} className="mt-3">{(c) => <Textarea {...c} dir="auto" maxLength={2000} className="min-h-20 leading-loose" value={now.plan.quote ?? ""} onChange={(e) => set({ quote: e.target.value })} />}</Field>
                  <Button type="button" variant="outline" className="min-h-11 justify-self-start" onClick={() => setDialog("quote")}><Quote aria-hidden /> {t("fromFathers")}</Button>
                </>
              )}
            </div>
          ))}
        </SurfaceCard>
        <SurfaceCard className="grid gap-2">
          <Field label={t("ownNotes")} hint={t("ownNotesHint")}>{(c) => <Textarea {...c} dir="auto" maxLength={20_000} className="min-h-28 leading-loose" value={now.plan.notes ?? ""} onChange={(e) => set({ notes: e.target.value })} />}</Field>
          <label className="flex min-h-11 cursor-pointer items-center gap-2 text-sm"><input type="checkbox" className="size-5 accent-primary" checked={withNotes} onChange={(e) => setWithNotes(e.target.checked)} /> {t("printNotes")}</label>
        </SurfaceCard>
      </div>
      <div className="hidden print:block"><LessonSheet title={now.title} plan={now.plan} notes={withNotes} /></div>
      {(dialog === "verse" || dialog === "memory") && <VersePicker onClose={() => setDialog(null)} onPick={(v) => { set({ [dialog]: join(now.plan[dialog], v) }); setDialog(null); }} />}
      {dialog === "quote" && <Modal title={t("pickQuote")} onClose={() => setDialog(null)}><QuoteLibrary onPick={(q) => { set({ quote: join(now.plan.quote, `«${q.quote}» (${q.author})`) }); setDialog(null); }} /></Modal>}
      {dialog === "ai" && (
        <AiDialog
          title={now.title}
          plan={now.plan}
          text={text()}
          onClose={() => setDialog(null)}
          onDone={(body, title) => {
            const before = now;
            save({ title: now.title || title, plan: { ...now.plan, body } });
            setDialog(null);
            toast.success(t("aiDone"), { duration: 15_000, action: { label: t("undo"), onClick: () => save(before) } });
          }}
        />
      )}
    </>
  );
}
