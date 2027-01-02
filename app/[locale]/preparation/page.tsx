"use client";

import { useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { CloudCheck, CloudOff, CloudUpload, Copy, Folder, NotebookPen, Plus, Search, Smartphone, Trash2 } from "lucide-react";
import LessonEditor from "@/components/lessons/LessonEditor";
import { Select } from "@/components/shell/Field";
import PageHeader from "@/components/shell/PageHeader";
import PageHelp from "@/components/shell/PageHelp";
import { PageShell, SurfaceCard } from "@/components/shell/PageShell";
import SignInCard from "@/components/shell/SignInCard";
import { EmptyState } from "@/components/shell/States";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { normalizeArabicSearch } from "@/lib/arabic-search";
import { dateLocale } from "@/lib/date-locale";
import { findLessons, type Lesson } from "@/lib/lessons";
import { toast } from "@/lib/toast";
import { useLessons } from "@/lib/use-lessons";

const SYNC_ICON = { local: Smartphone, saved: CloudCheck, waiting: CloudUpload, offline: CloudOff, later: Smartphone };

/** نوتة التحضير: the lessons of a servant, and the one that is open. */
export default function PreparationPage() {
  const t = useTranslations("Lessons");
  const locale = useLocale();
  const { user, lessons, sync, save, remove } = useLessons();
  const [open, setOpen] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [folder, setFolder] = useState("");
  const [tag, setTag] = useState("");
  const list = lessons ?? [];
  const current = list.find((l) => l.id === open);
  const folders = [...new Set(list.flatMap((l) => l.plan.folder?.trim() || []))].sort((a, b) => a.localeCompare(b, "ar"));
  const tags = [...new Set(list.flatMap((l) => l.plan.tags ?? []))].sort((a, b) => a.localeCompare(b, "ar"));
  const shown = findLessons(list, normalizeArabicSearch, { query, folder, tag });
  const SyncIcon = SYNC_ICON[sync];
  const create = (from?: Lesson) => {
    const id = crypto.randomUUID();
    save({ id, title: from ? t("copyOf", { title: from.title || t("untitled") }) : "", plan: from?.plan ?? (folder ? { folder } : {}) });
    setOpen(id);
    window.scrollTo({ top: 0 });
  };
  const discard = (l: Lesson) => {
    remove(l);
    toast(t("deleted"), { duration: 10_000, action: { label: t("undo"), onClick: () => save({ id: crypto.randomUUID(), title: l.title, plan: l.plan }) } });
  };

  return (
    <>
      <PageHeader
        title={t("pageTitle")}
        subtitle={t("intro")}
        width="lg"
        actions={lessons && <Button type="button" onClick={() => create()} aria-label={t("newLesson")} className="size-11 rounded-full px-0 sm:w-auto sm:px-4"><Plus aria-hidden /> <span className="hidden sm:inline">{t("newLesson")}</span></Button>}
      />
      <PageShell width="lg" className="grid grid-cols-[minmax(0,1fr)] gap-4">
        <div className="print:hidden"><PageHelp id="preparation" steps={["help1", "help2", "help3", "help4"].map((k) => t(k))} /></div>
        {lessons && <p role="status" data-testid="sync" data-state={sync} className="flex items-center gap-1 text-sm text-muted-foreground print:hidden"><SyncIcon aria-hidden className="size-4" /> {t(`sync.${sync}`)}</p>}
        {!lessons ? (
          <Skeleton className="h-64 w-full rounded-2xl" />
        ) : current ? (
          <>
            <Button type="button" variant="outline" className="min-h-11 justify-self-start print:hidden" onClick={() => setOpen(null)}>{t("allLessons")}</Button>
            <LessonEditor key={current.id} lesson={current} folders={folders} onSave={save} />
          </>
        ) : list.length === 0 ? (
          <EmptyState icon={<NotebookPen />} title={t("noLessons")} hint={t("noLessonsHint")} action={<Button type="button" className="min-h-11" onClick={() => create()}>{t("firstLesson")}</Button>} />
        ) : (
          <>
            <div className="flex flex-wrap gap-2">
              <label className="relative min-w-0 flex-1 basis-56">
                <span className="sr-only">{t("search")}</span>
                <Search aria-hidden className="pointer-events-none absolute start-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
                <Input type="search" className="ps-9" placeholder={t("search")} value={query} onChange={(e) => setQuery(e.target.value)} />
              </label>
              {folders.length > 0 && <Select aria-label={t("folder")} className="w-auto" value={folder} onChange={(e) => setFolder(e.target.value)}><option value="">{t("allFolders")}</option>{folders.map((f) => <option key={f}>{f}</option>)}</Select>}
              {tags.length > 0 && <Select aria-label={t("tags")} className="w-auto" value={tag} onChange={(e) => setTag(e.target.value)}><option value="">{t("allTags")}</option>{tags.map((f) => <option key={f}>{f}</option>)}</Select>}
            </div>
            {shown.length === 0 ? (
              <EmptyState icon={<Search />} title={t("noMatch")} />
            ) : (
              <ul className="grid gap-3 md:grid-cols-2">
                {shown.map((l) => (
                  <li key={l.id}>
                    <SurfaceCard data-testid="lesson" className="flex h-full items-start gap-1">
                      <button type="button" className="min-h-11 min-w-0 flex-1 rounded-lg text-start focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring" onClick={() => { setOpen(l.id); window.scrollTo({ top: 0 }); }}>
                        <span className="block break-words font-bold">{l.title || t("untitled")}</span>
                        <span className="block text-sm text-muted-foreground">{[l.plan.audience, new Date(l.at).toLocaleDateString(dateLocale(locale), { day: "numeric", month: "long", year: "numeric" })].filter(Boolean).join(" · ")}</span>
                        {(l.plan.folder || l.plan.tags?.length) && (
                          <span className="mt-1 flex flex-wrap gap-1 text-xs">
                            {l.plan.folder && <span className="inline-flex items-center gap-1 rounded-full bg-primary/10 px-2 py-0.5 font-bold text-primary-readable"><Folder aria-hidden className="size-3" /> {l.plan.folder}</span>}
                            {l.plan.tags?.map((x) => <span key={x} className="rounded-full bg-muted px-2 py-0.5">{x}</span>)}
                          </span>
                        )}
                      </button>
                      <Button type="button" variant="ghost" className="size-11 shrink-0 px-0" aria-label={t("copyName", { title: l.title || t("untitled") })} title={t("copy")} onClick={() => create(l)}><Copy aria-hidden /></Button>
                      <Button type="button" variant="ghost" className="size-11 shrink-0 px-0 text-danger" aria-label={t("deleteName", { title: l.title || t("untitled") })} title={t("delete")} onClick={() => discard(l)}><Trash2 aria-hidden /></Button>
                    </SurfaceCard>
                  </li>
                ))}
              </ul>
            )}
          </>
        )}
        {lessons && !current && user === null && <SignInCard next="/preparation">{t("whyAccount")}</SignInCard>}
      </PageShell>
    </>
  );
}
