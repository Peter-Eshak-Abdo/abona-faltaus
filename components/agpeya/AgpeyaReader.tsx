"use client";

import { useEffect, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { Check, ChevronDown, CheckCircle2, Clock, Copy, Flame, Info, Pause, Play, Share2, Volume2, VolumeX } from "lucide-react";
import PageHeader from "@/components/shell/PageHeader";
import { PageShell, SurfaceCard } from "@/components/shell/PageShell";
import ReadingComfortToolbar from "@/components/a11y/ReadingComfortToolbar";
import LoadFailed from "@/components/LoadFailed";
import LangPills from "@/components/reader/LangPills";
import ParallelRows from "@/components/reader/ParallelRows";
import { cleanLangs, defaultLangs, plainText, type TextLang } from "@/components/reader/parallel";
import { Button } from "@/components/ui/button";
import { Slider } from "@/components/ui/slider";
import { AGPEYA_HOURS, type AgpeyaHourText, type AgpeyaSection, partOf } from "@/lib/agpeya-data";
import { prayerAt } from "@/lib/agpeya-hours";
import { speak, stop as stopTts } from "@/lib/audio/tts-player";
import { useTts } from "@/lib/audio/use-tts";
import { copyWithToast, shareOrCopy } from "@/lib/share";
import { toast } from "@/lib/toast";
import { useIsClient, useStoredState } from "@/lib/use-stored-state";
import { cn } from "@/lib/utils";
import { useHour } from "./useHour";

const PARTS = ["all", "intro", "psalms", "gospel", "litanies", "conclusion"] as const;
type Part = (typeof PARTS)[number];
const NONE: Record<string, boolean> = {};
const NO_LANGS: TextLang[] = [];
const iconButton = "grid size-11 shrink-0 place-items-center rounded-full text-muted-foreground transition-colors hover:bg-muted hover:text-foreground aria-pressed:text-primary-readable";

export default function AgpeyaReader({ start }: { start: AgpeyaHourText }) {
  const t = useTranslations("Agpeya");
  const tx = useTranslations("AgpeyaUi");
  const locale = useLocale();
  const home: "ar" | "en" = locale === "en" ? "en" : "ar";
  // The hour of the visitor's own clock, unless they chose another. Until the clock is known (the prerendered page) the
  // prayers that open every hour are shown, and the place of the hour's name stays empty: never the wrong hour.
  const clockKnown = useIsClient();
  const [chosen, setChosen] = useState<string | null>(null);
  const [hourNow] = useState(() => prayerAt(new Date().getHours()));
  const hourId = chosen ?? (clockKnown ? hourNow : "baker");
  const meta = AGPEYA_HOURS.find((h) => h.id === hourId) ?? AGPEYA_HOURS[0];
  const { hour, failed, retry } = useHour(clockKnown ? hourId : null);
  const text = hour ?? start;

  const [savedLangs, setLangs] = useStoredState<TextLang[]>("agpeya_langs", NO_LANGS);
  const langs = cleanLangs(savedLangs, defaultLangs(locale));
  const [columns, setColumns] = useStoredState("agpeya_columns", true);
  const [done, setDone] = useStoredState<Record<string, boolean>>("agpeya_completed_sections", NONE);
  const [folded, setFolded] = useState<Record<string, boolean>>({});
  const [part, setPart] = useState<Part>("all");
  const [prayerMode, setPrayerMode] = useState(false);
  const [scrolling, setScrolling] = useState(false);
  const [speed, setSpeed] = useState(30);

  useEffect(() => {
    if (!scrolling) return;
    const timer = setInterval(() => window.scrollBy({ top: 1 }), Math.max(10, 80 - speed));
    return () => clearInterval(timer);
  }, [scrolling, speed]);

  // One list, so that a prayer said more than once (Our Father) has its own place and its own mark each time.
  let index = 0;
  const groups = text.groups.map((g) => ({
    ...g,
    items: g.ids.map((id) => ({ key: `${hourId}_${index++}`, section: text.sections[id] })).filter((x) => part === "all" || partOf(x.section) === part),
  }));
  const total = index;
  const progress = (id: string, count: number) => Math.min(100, Math.round((Object.keys(done).filter((k) => done[k] && k.startsWith(`${id}_`)).length / count) * 100));
  const count = hour ? total : 30;

  const tts = useTts();
  const reading = (key: string) => tts.key === key && tts.status !== "idle" && tts.status !== "error";
  const spoken: TextLang = langs.includes(home) || !langs.some((l) => l === "ar" || l === "en") ? home : langs.includes("ar") ? "ar" : "en";
  const sectionText = (s: AgpeyaSection, lang: TextLang) => `${s.title[lang === "en" ? "en" : "ar"]}\n${plainText(s.rows, lang)}`;
  const aloud = (key: string, words: () => string) => (reading(key) ? stopTts() : speak(words(), { key }));
  const wholeHour = () => groups.flatMap((g) => g.items.map((x) => sectionText(x.section, spoken))).join("\n\n");
  const shownText = (s: AgpeyaSection) => langs.map((l) => sectionText(s, l)).join("\n\n");

  const jump = (key: string) => document.getElementById(`part-${key}`)?.scrollIntoView({ block: "start" });
  const name = (h: { nameAr: string; nameEn: string }) => (home === "ar" ? h.nameAr : h.nameEn);

  return (
    <div>
      <PageHeader
        title={t("title")}
        subtitle={
          <span lang="cop" dir="ltr" className={cn(!clockKnown && "invisible")}>
            {meta.nameCoptic}
          </span>
        }
        actions={
          <>
            <Button
              variant={prayerMode ? "default" : "ghost"}
              aria-label={t("prayerMode")}
              aria-pressed={prayerMode}
              title={t("prayerMode")}
              onClick={() => {
                setPrayerMode(!prayerMode);
                toast(prayerMode ? t("prayerModeOff") : t("prayerModeOn"));
              }}
              className="size-11 rounded-full px-0 md:w-auto md:px-4"
            >
              <Flame aria-hidden className="size-5" />
              <span className="hidden md:inline">{t("prayerMode")}</span>
            </Button>
            <ReadingComfortToolbar />
          </>
        }
      />

      <PageShell width={langs.length > 2 && columns ? "xl" : "lg"} className="space-y-3">
        {!prayerMode && (
          <section aria-label={t("hoursList")} className="space-y-2">
            <p className="flex items-center justify-between px-1 text-xs font-bold text-muted-foreground">
              <span className="flex items-center gap-2">
                <Clock aria-hidden size={13} /> {t("hoursList")}
              </span>
              <span className="text-primary-readable">{t("progress", { percent: progress(hourId, count) })}</span>
            </p>
            <div className="flex gap-2 overflow-x-auto pb-2 scrollbar-thin">
              {AGPEYA_HOURS.map((h) => {
                const selected = clockKnown && hourId === h.id;
                return (
                  <button
                    key={h.id}
                    type="button"
                    aria-pressed={selected}
                    onClick={() => {
                      setChosen(h.id);
                      setPart("all");
                      window.scrollTo({ top: 0 });
                    }}
                    className="flex min-w-36 shrink-0 flex-col items-start rounded-2xl border border-border bg-card p-3 text-start text-foreground transition-colors hover:border-primary/30 hover:bg-muted aria-pressed:border-transparent aria-pressed:bg-primary aria-pressed:text-primary-foreground"
                  >
                    <span className="flex w-full items-center justify-between gap-3 text-xs font-black">
                      {name(h)} <span className="font-mono font-normal">{h.time}</span>
                    </span>
                    <span lang="cop" dir="ltr" className="font-coptic mt-1 line-clamp-1 text-xs">
                      {h.nameCoptic}
                    </span>
                  </button>
                );
              })}
            </div>
          </section>
        )}

        <div className="space-y-3 rounded-2xl bg-primary p-4 text-primary-foreground shadow-sm sm:p-6">
          <div className={cn(!clockKnown && "invisible")}>
            <p className="text-sm font-bold">{tx("hourN", { n: meta.order })} · {meta.time ?? tx("noHour")}</p>
            <h2 data-place={name(meta)} className="font-heading text-2xl font-bold leading-snug sm:text-3xl">{name(meta)}</h2>
            <p className="mt-1 min-h-[3.25rem] text-base leading-relaxed sm:min-h-0">{home === "ar" ? meta.themeAr : meta.themeEn}</p>
          </div>
          <div className="flex flex-wrap gap-2">
            {PARTS.map((p) => (
              <button
                key={p}
                type="button"
                aria-pressed={part === p}
                onClick={() => setPart(p)}
                className="min-h-10 rounded-full border border-primary-foreground/40 px-4 text-sm font-bold transition-colors hover:bg-primary-foreground/15 aria-pressed:border-transparent aria-pressed:bg-card aria-pressed:text-card-foreground"
              >
                {t(`sections.${p}`)}
              </button>
            ))}
          </div>
        </div>

        <SurfaceCard className="space-y-3 p-3 sm:p-3">
          <LangPills value={langs} onChange={setLangs} columns={columns} onColumns={setColumns} />
          {langs.includes("copAr") && <p className="text-sm text-muted-foreground">{tx("aloudCopAr")}</p>}
          <div className="flex flex-wrap items-center gap-2">
            <Button variant={scrolling ? "default" : "outline"} aria-pressed={scrolling} onClick={() => setScrolling(!scrolling)} className="min-h-11 rounded-full px-4">
              {scrolling ? <Pause aria-hidden className="size-4" /> : <Play aria-hidden className="size-4" />}
              {scrolling ? tx("stopAutoScroll") : tx("autoScroll")}
            </Button>
            {scrolling && <Slider aria-label={tx("scrollSpeed")} value={[speed]} onValueChange={(v) => setSpeed(v[0])} min={10} max={70} step={5} className="w-32" />}
            <Button variant="outline" aria-label={reading("agpeya:text") ? tx("stopAudio") : tx("readAloud")} onClick={() => aloud("agpeya:text", wholeHour)} className="min-h-11 min-w-11 rounded-full px-4">
              {reading("agpeya:text") ? <VolumeX aria-hidden className="size-4" /> : <Volume2 aria-hidden className="size-4" />}
              <span className="hidden sm:inline">{reading("agpeya:text") ? tx("stopAudio") : tx("readAloud")}</span>
            </Button>
            <Button
              variant="outline"
              aria-label={tx("markHourAsPrayed")}
              disabled={!hour}
              onClick={() => {
                setDone((d) => ({ ...d, ...Object.fromEntries(Array.from({ length: total }, (_, i) => [`${hourId}_${i}`, true])) }));
                toast.success(tx("theWholeHourIsMarkedAs"));
              }}
              className="min-h-11 min-w-11 rounded-full px-4"
            >
              <CheckCircle2 aria-hidden className="size-4" />
              <span className="hidden sm:inline">{tx("markHourAsPrayed")}</span>
            </Button>
            <select
              aria-label={tx("jump")}
              value=""
              onChange={(e) => jump(e.target.value)}
              className="min-h-11 min-w-0 flex-1 basis-48 rounded-full border border-border bg-card px-4 text-base text-card-foreground"
            >
              <option value="">{tx("jump")}</option>
              {groups.flatMap((g) => g.items.map((x) => <option key={x.key} value={x.key}>{x.section.title[home]}</option>))}
            </select>
          </div>
        </SurfaceCard>

        {groups.map((g, gi) =>
          g.items.length === 0 ? null : (
            <section key={`${text.id}-${gi}`} className="space-y-3">
              {g.title && (
                <div className="rounded-2xl border border-primary/30 bg-primary/10 p-4">
                  <h2 className="font-heading text-xl font-bold text-foreground">{g.title[home]}</h2>
                  {g.theme && <p className="text-base text-muted-foreground">{g.theme[home]}</p>}
                  {g.prayer && <p className="mt-2 text-base leading-relaxed text-foreground">{g.prayer[home]}</p>}
                </div>
              )}
              {g.items.map(({ key, section: s }) => {
                const marked = Boolean(done[key]);
                const open = !folded[key];
                // Where the source has no Coptic at all, a reader of Coptic alone still gets the prayer.
                const shown = s.rows.some((r) => r.cop) || langs.some((l) => l === "ar" || l === "en") ? langs : [...langs, home];
                return (
                  <SurfaceCard key={key} id={`part-${key}`} data-section={s.id} className="scroll-mt-20 [contain-intrinsic-size:auto_20rem] [content-visibility:auto]">
                    <div className="mb-2 flex items-center gap-1">
                      <h3 className="font-heading min-w-0 flex-1 text-lg font-bold leading-snug text-foreground">
                        <button type="button" aria-expanded={open} onClick={() => setFolded((f) => ({ ...f, [key]: open }))} className="flex min-h-11 w-full items-center gap-2 text-start">
                          <ChevronDown aria-hidden className={cn("size-5 shrink-0 transition-transform", !open && "-rotate-90 rtl:rotate-90")} />
                          <span>
                            {s.title[home]}
                            {langs.length > 1 && <span className="block text-sm font-normal text-muted-foreground">{s.title[home === "ar" ? "en" : "ar"]}</span>}
                          </span>
                        </button>
                      </h3>
                      {!prayerMode && (
                        <>
                          <button type="button" className={iconButton} aria-label={`${reading(key) ? tx("stopAudio") : tx("listen")}: ${s.title[home]}`} aria-pressed={reading(key)} onClick={() => aloud(key, () => sectionText(s, spoken))}>
                            {reading(key) ? <VolumeX aria-hidden className="size-5" /> : <Volume2 aria-hidden className="size-5" />}
                          </button>
                          <button type="button" className={cn(iconButton, "hidden sm:grid")} aria-label={`${tx("copy")}: ${s.title[home]}`} onClick={() => void copyWithToast(shownText(s), t("copied"))}>
                            <Copy aria-hidden className="size-5" />
                          </button>
                          <button
                            type="button"
                            className={cn(iconButton, "hidden sm:grid")}
                            aria-label={`${tx("shareGospel")}: ${s.title[home]}`}
                            onClick={async () => {
                              if ((await shareOrCopy({ title: s.title[home], text: `${shownText(s)}\n\n${t("shareFooter")}` })) === "copied") toast.success(t("copied"));
                            }}
                          >
                            <Share2 aria-hidden className="size-5" />
                          </button>
                        </>
                      )}
                      <button type="button" className={iconButton} aria-pressed={marked} aria-label={`${marked ? tx("unmark") : tx("markAsRead")}: ${s.title[home]}`} onClick={() => setDone((d) => ({ ...d, [key]: !marked }))}>
                        {marked ? <CheckCircle2 aria-hidden className="size-5" /> : <Check aria-hidden className="size-5" />}
                      </button>
                    </div>
                    {open && (
                      <>
                        {shown !== langs && <p className="mb-2 text-sm text-muted-foreground">{tx("alsoIn")}</p>}
                        {s.translated && langs.includes("en") && <p className="mb-2 text-sm text-muted-foreground">{tx("translated")}</p>}
                        <ParallelRows rows={s.rows} langs={shown} columns={columns} />
                      </>
                    )}
                  </SurfaceCard>
                );
              })}
            </section>
          ),
        )}
        {failed && <LoadFailed onRetry={retry} component="Agpeya" />}
        {clockKnown && !hour && !failed && <div aria-busy="true" className="h-64 animate-pulse rounded-2xl bg-muted" />}

        <details className="rounded-2xl border border-border bg-card p-4 text-card-foreground">
          <summary className="flex min-h-11 cursor-pointer items-center gap-2 font-bold">
            <Info aria-hidden className="size-5" /> {tx("sources")}
          </summary>
          <p className="mt-2 text-base leading-relaxed text-muted-foreground">{tx("sourcesText")}</p>
        </details>
      </PageShell>
    </div>
  );
}
