"use client";

import { useState } from "react";
import { Share2 } from "lucide-react";
import { useSearchParams } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import OfflineAudioButton from "@/components/al7an/OfflineAudioButton";
import PageHeader from "@/components/shell/PageHeader";
import PillTabs from "@/components/shell/PillTabs";
import { Input } from "@/components/ui/input";
import { useRouter } from "@/i18n/navigation";
import { normalizeArabicSearch } from "@/lib/arabic-search";
import type { Hymn } from "@/lib/hymns";
import { shareOrCopy } from "@/lib/share";
import { toast } from "@/lib/toast";
import { cn } from "@/lib/utils";
import HymnView from "./HymnView";
import { clock } from "./PlayerBar";

const plain = (text: string) => normalizeArabicSearch(text).toLowerCase();

/** The hymn of the address (?hymn=…), so that it can be shared, and opened from a slide of the Mass. */
export function HymnsFromAddress({ hymns }: { hymns: Hymn[] }) {
  const query = useSearchParams();
  return <HymnsPage hymns={hymns} open={hymns.find((h) => h.id === query.get("hymn")) ?? null} fromSlide={query.has("back")} />;
}

/** The library: a list, and beside it (on a phone, in its place) the chosen hymn. */
export default function HymnsPage({ hymns, open, fromSlide = false }: { hymns: Hymn[]; open: Hymn | null; fromSlide?: boolean }) {
  const t = useTranslations("Al7an");
  const tp = useTranslations("HymnPlayer");
  const locale = useLocale();
  const router = useRouter();
  const seasons = [...new Set(hymns.map((h) => h.season))];
  const [query, setQuery] = useState("");
  const [season, setSeason] = useState(open?.season ?? seasons[0]);
  const nameOf = (h: Hymn) => (locale === "ar" ? h.name.ar : h.name.en);
  const q = plain(query.trim());
  const shown = q ? hymns.filter((h) => plain([h.name.ar, h.name.en, ...h.rows.flatMap((r) => [r.ar, r.copAr, r.en, r.cop])].join(" ")).includes(q)) : hymns.filter((h) => h.season === season);

  const choose = (h: Hymn) => {
    const to = { pathname: "/al7an", query: { hymn: h.id } } as const;
    if (open) router.replace(to, { scroll: false });
    else router.push(to, { scroll: false });
  };
  const share = async (h: Hymn) => {
    const url = new URL(window.location.href);
    url.searchParams.delete("back");
    if ((await shareOrCopy({ title: nameOf(h), text: `${nameOf(h)} · ${t(`seasons.${h.season}`)}`, url: url.href })) === "copied") toast.success(t("shareSuccess"));
  };

  return (
    <div className="flex h-[calc(100dvh-env(safe-area-inset-bottom))] flex-col">
      {/* From a slide Back returns to it; from the list it closes the hymn. */}
      <PageHeader title={t("title")} width="xl" backHref={open && !fromSlide ? "/al7an" : "/"} backToParent={Boolean(open) && !fromSlide} />
      <div className="mx-auto flex min-h-0 w-full max-w-7xl flex-1 lg:gap-4 lg:p-4">
        <div className={cn("min-h-0 w-full flex-col lg:flex lg:w-1/3", open ? "hidden" : "flex")}>
          <div className="grid shrink-0 gap-2 p-3 lg:px-0 lg:pt-0">
            <Input type="search" aria-label={t("searchPlaceholder")} placeholder={t("searchPlaceholder")} value={query} onChange={(e) => setQuery(e.target.value)} />
            {!q && <PillTabs size="sm" label={t("seasonsLabel")} value={season} onChange={setSeason} options={seasons.map((s) => ({ value: s, label: t(`seasons.${s}`) }))} />}
          </div>
          <ul className="grid min-h-0 flex-1 content-start gap-2 overflow-y-auto px-3 pb-8 lg:px-1 lg:pb-1">
            {shown.map((h) => (
              <li key={h.id}>
                <button
                  type="button"
                  data-testid="hymn-item"
                  aria-pressed={open?.id === h.id}
                  onClick={() => choose(h)}
                  className="flex min-h-14 w-full items-center justify-between gap-2 rounded-xl border border-border bg-card px-3 py-2 text-start text-card-foreground transition-colors hover:bg-muted aria-pressed:border-primary aria-pressed:bg-primary/10"
                >
                  <span className="min-w-0">
                    <span className="block font-bold">{nameOf(h)}</span>
                    <span className="block text-xs text-muted-foreground">{t(`seasons.${h.season}`)}</span>
                  </span>
                  <span className="rounded bg-primary/10 px-2 py-1 text-xs tabular-nums text-primary-readable">{clock(h.seconds)}</span>
                </button>
              </li>
            ))}
            {shown.length === 0 && <li className="mt-4 text-center text-sm text-muted-foreground">{t("noHymnsFound")}</li>}
          </ul>
        </div>

        {open ? (
          <section aria-labelledby="hymn-name" data-place={open.name.ar} className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden bg-card text-card-foreground lg:rounded-2xl lg:border lg:border-border">
            <div className="flex items-center gap-2 px-3 py-2">
              <div className="min-w-0 flex-1">
                <h2 id="hymn-name" className="font-heading truncate text-lg font-bold sm:text-2xl">{nameOf(open)}</h2>
                <p className="text-xs text-muted-foreground">{t(`seasons.${open.season}`)}</p>
              </div>
              <OfflineAudioButton src={open.src} title={nameOf(open)} />
              <button type="button" onClick={() => void share(open)} aria-label={tp("shareHymn")} className="grid size-11 shrink-0 place-items-center rounded-full hover:bg-muted">
                <Share2 aria-hidden className="size-5" />
              </button>
            </div>
            <HymnView key={open.id} hymn={open} />
          </section>
        ) : (
          <p className="hidden flex-1 place-items-center rounded-2xl border border-dashed border-border bg-card/60 p-6 text-center text-muted-foreground lg:grid">{t("pick")}</p>
        )}
      </div>
    </div>
  );
}
