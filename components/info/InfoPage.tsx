import type { ReactNode } from "react";
import { getLocale, getTranslations } from "next-intl/server";
import PageHeader from "@/components/shell/PageHeader";
import { PageShell, SurfaceCard } from "@/components/shell/PageShell";
import Ornament from "@/components/shell/Ornament";
import { dateLocale } from "@/lib/date-locale";

export interface InfoSection {
  id: string;
  title: string;
  body: ReactNode;
}

/** A long text with a table of contents: beside it on a laptop, folded above it on a phone. */
export default async function InfoPage({ title, intro, updated, sections }: { title: string; intro: string; updated?: string; sections: InfoSection[] }) {
  const t = await getTranslations("Info");
  const locale = await getLocale();
  const toc = (
    <ol className="space-y-1">
      {sections.map((s) => (
        <li key={s.id}>
          <a href={`#${s.id}`} className="flex min-h-11 items-center rounded-xl px-3 py-1 text-sm font-bold leading-relaxed transition-colors hover:bg-muted lg:min-h-9">
            {s.title}
          </a>
        </li>
      ))}
    </ol>
  );
  return (
    <>
      <PageHeader title={title} />
      <PageShell>
        <div className="mx-auto mb-6 max-w-2xl space-y-3 text-center">
          <Ornament />
          <p className="text-lg leading-loose">{intro}</p>
          {updated && (
            <p className="text-sm text-muted-foreground">
              {t("updated")} <time dateTime={updated}>{new Date(`${updated}T12:00:00Z`).toLocaleDateString(dateLocale(locale), { dateStyle: "long", timeZone: "UTC" })}</time>
            </p>
          )}
        </div>
        <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-4 lg:grid-cols-[16rem_minmax(0,1fr)] lg:gap-8">
          <details className="rounded-2xl border border-border bg-card shadow-sm lg:hidden">
            <summary className="min-h-12 cursor-pointer px-4 py-3 font-bold">{t("contents")}</summary>
            <nav aria-label={t("contents")} className="px-2 pb-2">
              {toc}
            </nav>
          </details>
          <nav aria-label={t("contents")} className="sticky top-20 hidden max-h-[calc(100dvh-6rem)] overflow-y-auto lg:block">
            <p className="mb-1 px-3 text-sm font-bold text-primary-readable">{t("contents")}</p>
            {toc}
          </nav>
          <div className="space-y-4">
            {sections.map((s) => (
              <SurfaceCard key={s.id} id={s.id} className="scroll-mt-20 space-y-3 leading-loose">
                <h2 className="font-heading text-xl font-bold leading-snug text-primary-readable">{s.title}</h2>
                {s.body}
              </SurfaceCard>
            ))}
          </div>
        </div>
      </PageShell>
    </>
  );
}

export function BulletList({ items }: { items: ReactNode[] }) {
  return (
    <ul className="list-disc space-y-2 ps-6 marker:text-primary">
      {items.map((item, i) => (
        <li key={i}>{item}</li>
      ))}
    </ul>
  );
}
