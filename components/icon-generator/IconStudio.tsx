"use client";

import { useEffect, useState, type ReactNode } from "react";
import Image from "next/image";
import { useLocale, useTranslations } from "next-intl";
import { Check, Heart, Images, Palette, RotateCcw, Sparkles } from "lucide-react";
import { toast } from "@/lib/toast";
import CopticLoader from "@/components/loading/CopticLoader";
import IconActions from "@/components/icon-generator/IconActions";
import IconDetails, { Meditation } from "@/components/icon-generator/IconDetails";
import IconFrame, { RATIO_CLASS, RATIO_WIDTH } from "@/components/icon-generator/IconFrame";
import IconPrinciples from "@/components/icon-generator/IconPrinciples";
import OfflineAiNotice from "@/components/OfflineAiNotice";
import PageHeader from "@/components/shell/PageHeader";
import { PageShell, SectionHeading, SurfaceCard } from "@/components/shell/PageShell";
import PillTabs from "@/components/shell/PillTabs";
import { EmptyState } from "@/components/shell/States";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
import { COPTIC_SAINTS_REGISTRY, lookupSaintIcon } from "@/lib/coptic-saints-database";
import { transliterateCopticToArabized } from "@/lib/coptic-transliterate";
import { errorMessage, serverMessage } from "@/lib/error-message";
import { AI_TIMEOUT_MS, fetchWithTimeout } from "@/lib/fetch-timeout";
import { loadGallery, saveGallery, trimGallery, type GeneratedIcon } from "@/lib/icon-gallery";
import { labelFor } from "@/lib/labels";
import { ICON_STYLES, QUICK_SUGGESTIONS, type AspectRatioType, type IconStyleType } from "@/lib/orthodox-prompts";
import { imageToDataUrl } from "@/lib/share";
import { useOnlineStatus } from "@/lib/use-stored-state";
import { cn } from "@/lib/utils";

const STAGES = ["checkingTheSynaxariumAndIconRules", "findingTheCopticLetteringAndColours", "applyingTheIsaacFanousStyle", "addingLightAndWritingTheMeditation"] as const;
const REFINEMENTS = ["refineGold", "refineAngels", "refineMonastery", "refineCalm"] as const;
const CHIP = "min-h-11 shrink-0 rounded-full border border-border bg-card px-4 text-sm font-bold transition-colors hover:bg-muted aria-pressed:border-primary aria-pressed:bg-primary/10 aria-pressed:text-primary-readable";

/** The text sent to the server: the subject, then the details. Style and shape travel as their own fields. */
const composePrompt = (subject: string, details: string) => [subject.trim(), details.trim()].filter(Boolean).join("، ");

export default function IconStudio({ tabs }: { tabs: ReactNode }) {
  const tx = useTranslations("Icons");
  const locale = useLocale();
  const online = useOnlineStatus();
  const [subject, setSubject] = useState("");
  const [details, setDetails] = useState("");
  const [style, setStyle] = useState<IconStyleType>("coptic");
  const [ratio, setRatio] = useState<AspectRatioType>("1:1");
  const [stage, setStage] = useState(0);
  const [painting, setPainting] = useState(false);
  const [currentId, setCurrentId] = useState<string | null>(null);
  const [gallery, setGallery] = useState<GeneratedIcon[] | null>(null);
  const [onlyFavourites, setOnlyFavourites] = useState(false);
  const [openId, setOpenId] = useState<string | null>(null);
  const [quota, setQuota] = useState<{ limit: number; remaining: number } | null>(null);

  const prompt = composePrompt(subject, details);
  const inscription = lookupSaintIcon(subject)?.copticTitleInscription;
  const current = gallery?.find((i) => i.id === currentId);
  const opened = gallery?.find((i) => i.id === openId);
  const hasFavourites = !!gallery?.some((i) => i.isFavorite);
  const shown = gallery?.filter((i) => !onlyFavourites || !hasFavourites || i.isFavorite) ?? [];
  const spent = quota?.remaining === 0;

  useEffect(() => {
    let cancelled = false;
    loadGallery().then(
      (icons) => !cancelled && setGallery(icons),
      () => !cancelled && setGallery([]), // private mode: the studio still works, without a saved gallery
    );
    if (navigator.onLine)
      fetchWithTimeout("/api/generate-icon")
        .then((r) => (r.ok ? r.json() : null))
        .then((q) => !cancelled && q && setQuota(q))
        .catch(() => {}); // only a hint: the server enforces the limit
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (!painting) return;
    const timer = setInterval(() => setStage((s) => Math.min(s + 1, STAGES.length - 1)), 5000);
    return () => clearInterval(timer);
  }, [painting]);

  const change = (next: GeneratedIcon[]) => {
    setGallery(next);
    saveGallery(next).catch(() => toast.error(tx("couldNotSave")));
  };

  const create = async (request = { prompt, style, aspectRatio: ratio }) => {
    if (!request.prompt || painting) return;
    setPainting(true);
    setStage(0);
    setRatio(request.aspectRatio);
    document.getElementById("icon-result")?.scrollIntoView({ block: "start" });
    try {
      const res = await fetchWithTimeout("/api/generate-icon", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(request) }, AI_TIMEOUT_MS);
      const data = await res.json();
      if (data.code === "daily_limit") setQuota((q) => q && { ...q, remaining: 0 });
      if (!res.ok || !data.success) throw new Error(data.error || tx("theIconCouldNotBeCreated"));
      if (data.quota) setQuota(data.quota);
      const icon: GeneratedIcon = {
        id: Date.now().toString(),
        // Some engines answer with a link that expires within the hour: keep the picture itself.
        imageUrl: await imageToDataUrl(data.imageUrl),
        prompt: data.prompt,
        style: data.style,
        styleTitle: data.styleTitle,
        aspectRatio: data.aspectRatio,
        theologicalInsight: data.theologicalInsight,
        copticInscription: data.copticInscription,
        createdAt: data.createdAt || new Date().toISOString(),
      };
      change(trimGallery([icon, ...(gallery ?? [])]));
      setCurrentId(icon.id);
      toast.success(tx("theIconAndItsMeditationAre"));
    } catch (err) {
      toast.error(serverMessage(errorMessage(err), tx("somethingWentWrongPleaseTryAgain")));
    } finally {
      setPainting(false);
    }
  };

  const toggleFavorite = (id: string) => change((gallery ?? []).map((i) => (i.id === id ? { ...i, isFavorite: !i.isFavorite } : i)));
  const remove = (id: string) => {
    setOpenId(null);
    change((gallery ?? []).filter((i) => i.id !== id));
  };

  const ratios: { value: AspectRatioType; label: string }[] = [
    { value: "1:1", label: tx("ratioSquare") },
    { value: "3:4", label: tx("ratioPortrait") },
    { value: "9:16", label: tx("ratioPhone") },
    { value: "16:9", label: tx("ratioWide") },
  ];

  return (
    <>
      <PageHeader width="xl" title={tx("studioTitle")} subtitle={tx("inTheStyleOfTheIsaac")}>
        {tabs}
      </PageHeader>
      <PageShell width="xl" className="space-y-6">
        <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-4 lg:grid-cols-[minmax(0,26rem)_minmax(0,1fr)] lg:gap-6">
          <SurfaceCard>
            <form
              className="space-y-5"
              onSubmit={(e) => {
                e.preventDefault();
                void create();
              }}
            >
              <div className="space-y-2">
                <label htmlFor="icon-subject" className="block font-bold">
                  {tx("subject")}
                </label>
                <Input id="icon-subject" dir="auto" maxLength={200} autoComplete="off" value={subject} onChange={(e) => setSubject(e.target.value)} placeholder={tx("subjectPlaceholder")} />
                <div role="group" aria-label={tx("quickChoiceOfSaints")} className="scrollbar-none -mx-1 flex gap-2 overflow-x-auto px-1 py-1">
                  {COPTIC_SAINTS_REGISTRY.map((saint) => (
                    <button key={saint.id} type="button" aria-pressed={subject === saint.arabicName} onClick={() => setSubject(saint.arabicName)} className={CHIP}>
                      {labelFor(saint.arabicName, locale).replace(/\s*\(.*\)/, "")}
                    </button>
                  ))}
                </div>
              </div>

              <fieldset className="space-y-2">
                <legend className="mb-2 font-bold">{tx("chooseTheIconographicStyle")}</legend>
                {Object.values(ICON_STYLES).map((s) => (
                  <label
                    key={s.id}
                    className="relative flex min-h-14 cursor-pointer items-center gap-3 rounded-2xl border border-border p-3 transition-colors hover:bg-muted has-[:checked]:border-primary has-[:checked]:bg-primary/10 has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-ring"
                  >
                    <input type="radio" name="icon-style" value={s.id} checked={style === s.id} onChange={() => setStyle(s.id)} className="peer sr-only" />
                    <span aria-hidden className="grid size-6 shrink-0 place-items-center rounded-full border-2 border-border text-transparent peer-checked:border-primary peer-checked:bg-primary peer-checked:text-primary-foreground">
                      <Check className="size-4" />
                    </span>
                    <span className="min-w-0">
                      <span className="block text-sm font-bold">{labelFor(s.title, locale)}</span>
                      <span className="block text-xs leading-relaxed text-muted-foreground">{labelFor(s.subtitle, locale)}</span>
                    </span>
                  </label>
                ))}
              </fieldset>

              <div className="space-y-2">
                <p className="font-bold">{tx("shape")}</p>
                <PillTabs
                  size="sm"
                  stretch
                  label={tx("shape")}
                  value={ratio}
                  onChange={setRatio}
                  options={ratios.map((r) => ({ ...r, icon: <span aria-hidden className={cn("block rounded-[3px] border-2 border-current", r.value === "16:9" ? "h-2.5" : "h-4", RATIO_CLASS[r.value])} /> }))}
                />
              </div>

              <div className="space-y-2">
                <label htmlFor="icon-details" className="block font-bold">
                  {tx("details")}
                </label>
                <Textarea id="icon-details" dir="auto" rows={2} maxLength={600} value={details} onChange={(e) => setDetails(e.target.value)} placeholder={tx("detailsPlaceholder")} />
                <div className="flex flex-wrap gap-2">
                  {REFINEMENTS.map((key) => {
                    const text = tx(key);
                    const on = details.includes(text);
                    return (
                      <button
                        key={key}
                        type="button"
                        aria-pressed={on}
                        onClick={() => setDetails((d) => (on ? d.split("، ").filter((p) => p !== text).join("، ") : composePrompt(d, text)))}
                        className={CHIP}
                      >
                        {text}
                      </button>
                    );
                  })}
                </div>
              </div>

              <section aria-label={tx("requestPreview")} className="space-y-2 rounded-2xl bg-muted p-3">
                <p className="text-sm font-bold text-primary-readable">{tx("requestPreview")}</p>
                <p dir="auto" className="break-words text-sm leading-relaxed">
                  {prompt || <span className="text-muted-foreground">{tx("requestEmpty")}</span>}
                </p>
                <div className="flex flex-wrap gap-2">
                  <Badge variant="outline">{labelFor(ICON_STYLES[style].title, locale)}</Badge>
                  <Badge variant="outline" dir="ltr">
                    {ratio}
                  </Badge>
                </div>
                <p className="text-sm">
                  <span className="text-muted-foreground">{tx("copticTitle")}</span>{" "}
                  {inscription ? (
                    <>
                      <bdi lang="cop" dir="ltr" className="font-coptic font-bold">
                        {inscription}
                      </bdi>
                      {locale === "ar" && <span className="text-muted-foreground"> ({transliterateCopticToArabized(inscription)})</span>}
                    </>
                  ) : (
                    tx("copticTitleLater")
                  )}
                </p>
              </section>

              <OfflineAiNotice />
              <div className="space-y-2">
                <Button type="submit" size="lg" className="w-full" disabled={painting || !prompt || !online || spent}>
                  <Sparkles aria-hidden /> {painting ? tx("painting") : tx("createTheIcon")}
                </Button>
                <p role="status" data-testid="icon-quota" className="min-h-5 text-center text-sm text-muted-foreground">
                  {quota && (spent ? tx("quotaSpent") : tx("quota", { remaining: quota.remaining, limit: quota.limit }))}
                </p>
              </div>
            </form>
          </SurfaceCard>

          <section id="icon-result" aria-label={tx("preview")} className="scroll-mt-32 space-y-4">
            {painting ? (
              <div data-skeleton="icon" className={cn("mx-auto w-full rounded-2xl border-4 border-double border-primary/60 bg-card p-2 sm:p-3", RATIO_WIDTH[ratio])}>
                <div className={cn("relative grid place-items-center overflow-hidden rounded-xl", RATIO_CLASS[ratio])}>
                  <Skeleton className="absolute inset-0 rounded-xl" />
                  <CopticLoader label={tx(STAGES[stage])} progress={[20, 45, 70, 92][stage]} phrases={ratio !== "16:9"} className="relative min-h-0" />
                </div>
              </div>
            ) : current ? (
              <>
                <IconFrame icon={current} />
                <IconActions icon={current} onToggleFavorite={toggleFavorite} />
                <Button
                  type="button"
                  variant="ghost"
                  className="mx-auto flex"
                  disabled={!online || spent}
                  onClick={() => void create({ prompt: current.prompt, style: current.style, aspectRatio: current.aspectRatio })}
                >
                  <RotateCcw aria-hidden /> {tx("again")}
                </Button>
                {current.theologicalInsight && <Meditation text={current.theologicalInsight} />}
              </>
            ) : (
              <>
                <EmptyState icon={<Palette />} title={tx("noIconYet")} hint={tx("nameASaintOrSceneChoose")} />
                <SurfaceCard>
                  <SectionHeading>{tx("wellKnownScenesAndIcons")}</SectionHeading>
                  <ul className="grid gap-1 sm:grid-cols-2">
                    {QUICK_SUGGESTIONS.map((s) => (
                      <li key={s.title}>
                        <button
                          type="button"
                          onClick={() => {
                            setSubject(s.title);
                            setDetails(s.arabicPrompt);
                            setStyle(s.style);
                          }}
                          className="min-h-11 w-full rounded-xl px-3 py-2 text-start text-sm font-bold leading-relaxed transition-colors hover:bg-muted"
                        >
                          {labelFor(s.title, locale)}
                        </button>
                      </li>
                    ))}
                  </ul>
                </SurfaceCard>
              </>
            )}
          </section>
        </div>

        <section aria-labelledby="icon-gallery">
          <SectionHeading
            id="icon-gallery"
            icon={<Images />}
            hint={tx("iconsSavedOnThisDeviceReady")}
            action={
              gallery && gallery.length > 0 ? (
                <Button
                  type="button"
                  variant="ghost"
                  onClick={() => {
                    if (window.confirm(tx("clearTheIconsSavedOnThis"))) change([]);
                  }}
                >
                  {tx("clearGallery")}
                </Button>
              ) : undefined
            }
          >
            {tx("galleryN", { count: gallery?.length ?? 0 })}
          </SectionHeading>
          {hasFavourites && (
            <button type="button" aria-pressed={onlyFavourites} onClick={() => setOnlyFavourites((v) => !v)} className={cn(CHIP, "mb-3 inline-flex items-center gap-2")}>
              <Heart aria-hidden className="size-4" /> {tx("favouritesOnly")}
            </button>
          )}
          {!gallery ? (
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              {[0, 1, 2, 3].map((i) => (
                <Skeleton key={i} className="aspect-square rounded-2xl" />
              ))}
            </div>
          ) : shown.length === 0 ? (
            <EmptyState icon={<Images />} title={tx("theGalleryIsEmpty")} hint={tx("iconsYouCreateAreSavedHere")} />
          ) : (
            <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
              {shown.map((icon) => (
                <li key={icon.id}>
                  <button
                    type="button"
                    onClick={() => setOpenId(icon.id)}
                    className="w-full overflow-hidden rounded-2xl border border-border bg-card text-start shadow-sm transition-colors hover:border-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    <span className="relative block aspect-square bg-muted">
                      <Image unoptimized fill sizes="(min-width: 1024px) 18rem, 50vw" src={icon.imageUrl} alt="" className="object-cover" />
                    </span>
                    <span dir="auto" className="m-3 line-clamp-2 text-sm font-bold leading-relaxed">
                      {icon.prompt}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>

        <IconPrinciples />
      </PageShell>
      {opened && <IconDetails icon={opened} onClose={() => setOpenId(null)} onToggleFavorite={toggleFavorite} onDelete={remove} />}
    </>
  );
}
