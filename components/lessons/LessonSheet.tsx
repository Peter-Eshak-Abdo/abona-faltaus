"use client";

import { useTranslations } from "next-intl";
import { useDay } from "@/components/class-room/parts";
import { PARTS, type Plan } from "@/lib/lessons";

function Part({ heading, text }: { heading: string; text: string }) {
  return (
    <section className="break-inside-avoid-page">
      <h2 className="font-heading text-lg font-bold text-primary-readable">{heading}</h2>
      <p dir="auto" className="whitespace-pre-line break-words text-start leading-loose">{text}</p>
    </section>
  );
}

/** A lesson as it is read: on paper, and behind a shared link. */
export default function LessonSheet({ title, plan, notes = false }: { title: string; plan: Plan; notes?: boolean }) {
  const t = useTranslations("Lessons");
  const day = useDay();
  const about = [plan.audience, plan.date && day(plan.date), plan.season].filter(Boolean).join(" · ");
  return (
    <article className="grid grid-cols-[minmax(0,1fr)] gap-5" data-testid="lesson-sheet">
      <header>
        <p className="font-heading break-words text-2xl font-bold" role="heading" aria-level={2}>{title || t("untitled")}</p>
        {about && <p className="text-muted-foreground">{about}</p>}
      </header>
      {PARTS.map((p) => (
        <div key={p} className="grid gap-5 empty:hidden">
          {plan[p]?.trim() && <Part heading={t(`parts.${p}`)} text={plan[p]} />}
          {p === "verse" && plan.quote?.trim() && <Part heading={t("parts.quote")} text={plan.quote} />}
        </div>
      ))}
      {notes && plan.notes?.trim() && <Part heading={t("ownNotes")} text={plan.notes} />}
    </article>
  );
}
