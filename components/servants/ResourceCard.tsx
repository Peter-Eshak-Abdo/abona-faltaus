"use client";

import { useTranslations } from "next-intl";
import { Copy, ExternalLink, Film, Image as ImageIcon, TriangleAlert, Video } from "lucide-react";
import { Button } from "@/components/ui/button";
import { stageOf, topicById, type Age, type Kind, type Resource, type Two } from "@/lib/servant-library";
import { copyText } from "@/lib/share";
import { toast } from "@/lib/toast";

export const KIND_ICON = { pictures: ImageIcon, talks: Video, silent: Film } satisfies Record<Kind, unknown>;

/** One checked source. A film also tells its theme and has what to ask after it, for the age that was chosen. */
export default function ResourceCard({ item, age, say }: { item: Resource; age: Age | null; say: (x: Two) => string }) {
  const t = useTranslations("Library");
  const Icon = KIND_ICON[item.kind];
  const stages = item.ask ? (age ? [stageOf(age)] : (["kids", "teens", "adults"] as const)) : [];
  const themes = item.kind === "silent" ? item.topics.flatMap((id) => topicById(id) ?? []) : [];
  const copyQuestions = async () => {
    const text = [say(item.title), item.url, ...stages.flatMap((s) => [`\n${t(`stages.${s}`)}`, ...item.ask![s].map((x) => `- ${say(x)}`)])].join("\n");
    if (await copyText(text)) toast.success(t("copiedQuestions"));
    else toast.error(t("copyFailed"));
  };
  return (
    <li data-testid="resource" data-id={item.id} data-kind={item.kind} className="flex min-w-0 flex-col gap-3 rounded-2xl border border-border bg-card p-4 text-card-foreground shadow-sm">
      <div className="flex items-start gap-3">
        <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-primary/10 text-primary-readable"><Icon aria-hidden className="size-5" /></span>
        <div className="min-w-0">
          <h3 className="break-words font-bold leading-snug">{say(item.title)}</h3>
          <p className="break-words text-sm text-muted-foreground" dir="auto">{item.by}</p>
        </div>
      </div>
      <p className="text-sm leading-relaxed">{say(item.about)}</p>
      <ul className="flex flex-wrap gap-1.5 text-xs font-bold text-muted-foreground">
        {item.church && <li className="rounded-full bg-primary/10 px-2 py-1 text-primary-readable">{t("church")}</li>}
        {item.minutes && <li className="rounded-full bg-muted px-2 py-1">{t("minutes", { n: item.minutes })}</li>}
        {item.speech && <li className="rounded-full bg-muted px-2 py-1">{say(item.speech)}</li>}
        {themes.map((x) => <li key={x.id} className="rounded-full bg-muted px-2 py-1">{say(x.name)}</li>)}
      </ul>
      {item.care && <p className="flex gap-2 rounded-xl border border-border bg-muted/60 p-3 text-sm leading-relaxed"><TriangleAlert aria-hidden className="mt-0.5 size-4 shrink-0 text-primary-readable" /> {say(item.care)}</p>}
      {stages.length > 0 && (
        <details className="rounded-xl bg-muted/50 px-3 text-sm" data-testid="questions">
          <summary className="flex min-h-11 cursor-pointer items-center font-bold">{t("questions")}</summary>
          {stages.map((s) => (
            <div key={s} className="pb-3">
              {stages.length > 1 && <h4 className="font-bold text-muted-foreground">{t(`stages.${s}`)}</h4>}
              <ul className="list-disc space-y-1 ps-5 leading-relaxed">{item.ask![s].map((x) => <li key={x.en}>{say(x)}</li>)}</ul>
            </div>
          ))}
          <Button type="button" variant="outline" size="sm" className="mb-3 min-h-11" onClick={() => void copyQuestions()}><Copy aria-hidden /> {t("copyQuestions")}</Button>
        </details>
      )}
      <Button asChild variant="outline" className="mt-auto min-h-11"><a href={item.url} target="_blank" rel="noopener noreferrer"><ExternalLink aria-hidden /> {t(item.kind === "pictures" ? "openPictures" : item.kind === "silent" ? "watch" : "open")}<span className="sr-only"> {say(item.title)} {t("newTab")}</span></a></Button>
    </li>
  );
}
