"use client";

import { useEffect, useState } from "react";
import { useTranslations } from "next-intl";
import { NotebookPen, Printer } from "lucide-react";
import LessonSheet from "@/components/lessons/LessonSheet";
import PageHeader from "@/components/shell/PageHeader";
import { PageShell, SurfaceCard } from "@/components/shell/PageShell";
import { EmptyState } from "@/components/shell/States";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Link, useRouter } from "@/i18n/navigation";
import kv from "@/lib/kv-store";
import { unpackLesson, type Lesson, type Plan } from "@/lib/lessons";

/** A lesson somebody shared. It is all in the link, so nothing is asked of the server and nobody can change the original. */
export default function SharedLessonPage() {
  const t = useTranslations("Lessons");
  const router = useRouter();
  const [lesson, setLesson] = useState<{ title: string; plan: Plan } | null>();
  useEffect(() => {
    let live = true;
    const read = () => void unpackLesson(window.location.hash.slice(1)).then((l) => live && setLesson(l));
    read();
    window.addEventListener("hashchange", read);
    return () => {
      live = false;
      window.removeEventListener("hashchange", read);
    };
  }, []);
  const keep = async () => {
    if (!lesson) return;
    const mine = (await kv.getItem<Lesson[]>("lessons_v1").catch(() => null)) ?? [];
    await kv.setItem("lessons_v1", [{ ...lesson, id: crypto.randomUUID(), at: Date.now(), account: null }, ...mine]);
    router.push("/preparation");
  };
  return (
    <>
      <PageHeader title={t("sharedLesson")} width="md" />
      <PageShell width="md" className="grid grid-cols-[minmax(0,1fr)] gap-4">
        {lesson === undefined ? (
          <Skeleton className="h-64 w-full rounded-2xl" />
        ) : lesson === null ? (
          <EmptyState icon={<NotebookPen />} title={t("brokenLink")} hint={t("brokenLinkHint")} action={<Button asChild className="min-h-11"><Link href="/preparation">{t("pageTitle")}</Link></Button>} />
        ) : (
          <>
            <div className="flex flex-wrap gap-2 print:hidden">
              <Button type="button" className="min-h-11" onClick={() => window.print()}><Printer aria-hidden /> {t("print")}</Button>
              <Button type="button" variant="outline" className="min-h-11" onClick={() => void keep()}><NotebookPen aria-hidden /> {t("keepCopy")}</Button>
            </div>
            <SurfaceCard className="print:border-0 print:p-0 print:shadow-none"><LessonSheet title={lesson.title} plan={lesson.plan} /></SurfaceCard>
          </>
        )}
      </PageShell>
    </>
  );
}
