"use client";

import { useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import { BookOpen, Layers, NotebookPen, Palette, Search, Sparkles, X } from "lucide-react";
import { Link } from "@/i18n/navigation";
import GeminiGuide from "@/components/servants/GeminiGuide";
import PromptCard from "@/components/servants/PromptCard";
import ResourceCard, { KIND_ICON } from "@/components/servants/ResourceCard";
import Field, { Select } from "@/components/shell/Field";
import PageHeader from "@/components/shell/PageHeader";
import { PageShell, SectionHeading, SurfaceCard } from "@/components/shell/PageShell";
import PillTabs from "@/components/shell/PillTabs";
import { EmptyState } from "@/components/shell/States";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { AI_TIMEOUT_MS, fetchWithTimeout } from "@/lib/fetch-timeout";
import { AGES, findResources, GENDERS, TOPICS, verseOf, type Age, type Gender, type Kind, type Two } from "@/lib/servant-library";
import { buildPrompts, offlinePlan, readPlan, SIZES, topicOf, type ServantPlan, type Size } from "@/lib/servant-prompts";
import { toast } from "@/lib/toast";
import { useLessons } from "@/lib/use-lessons";

const VIEWS = ["all", "pictures", "talks", "silent", "ai"] as const;
type View = (typeof VIEWS)[number];
const VIEW_ICON = { all: Layers, ...KIND_ICON, ai: Palette };
const FIRST = 6;
const SUGGESTED = ["kindness", "repentance", "forgiveness", "acceptance", "nativity", "resurrection", "martyrs", "hope"];
const pick = <T extends string>(list: readonly T[], value: string | null): T | null => list.find((x) => x === value) ?? null;

/** Illustrations and sources for a servant's lesson: what to show, what to ask, and what to draw. */
export default function LibraryPage() {
  const t = useTranslations("Library");
  const locale = useLocale();
  const say = (x: Two) => (locale === "ar" ? x.ar : x.en);
  const params = useSearchParams();
  const [query, setQuery] = useState(() => (params.get("q") ?? "").slice(0, 120));
  const [age, setAge] = useState<Age | null>(() => pick(AGES, params.get("age")));
  const [gender, setGender] = useState<Gender>(() => pick(GENDERS, params.get("gender")) ?? "both");
  const [size, setSize] = useState<Size | null>(null);
  const [view, setView] = useState<View>(() => pick(VIEWS, params.get("kind")) ?? "all");
  const [more, setMore] = useState(false);
  const [plan, setPlan] = useState<{ value: ServantPlan; own: boolean; for: string; age: Age } | null>(null);
  const [busy, setBusy] = useState(false);
  const { lessons, save } = useLessons();
  const planBox = useRef<HTMLDivElement>(null);

  const text = query.trim();
  const topic = topicOf(text);
  const group: Age = age ?? "primary";
  const kind: Kind | null = view === "all" || view === "ai" ? null : view;
  const found = view === "ai" ? [] : findResources({ query: text, age, gender, kind });
  const shown = view === "all" && !more ? found.slice(0, FIRST) : found;
  const prompts = (view === "all" && text.length > 1) || view === "ai" ? buildPrompts({ topic: topic ?? (text.length > 1 ? null : TOPICS.find((x) => x.id === "kindness")!), text, age: group, gender, size }) : [];
  const verse = topic && verseOf(topic);

  const help = async (e: React.FormEvent) => {
    e.preventDefault();
    if (text.length < 2 || busy) return;
    setBusy(true);
    let value: ServantPlan | null = null;
    if (navigator.onLine)
      try {
        const res = await fetchWithTimeout("/api/servants/assistant", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ text, topic: topic?.id, age: group, gender }) }, AI_TIMEOUT_MS);
        if (res.ok) value = readPlan(((await res.json()) as { plan?: unknown }).plan);
      } catch {
        // no answer: the page's own plan below
      }
    const film = findResources({ query: text, age: group, gender, kind: "silent" })[0];
    setPlan({ value: value ?? offlinePlan(text, topic, group, film), own: !value, for: topic ? say(topic.name) : text, age: group });
    setBusy(false);
    requestAnimationFrame(() => planBox.current?.focus());
  };
  const keep = () => {
    if (!plan || !lessons) return;
    const sources = findResources({ query: plan.for, age: plan.age, gender }).slice(0, 5).map((r) => `- ${say(r.title)}: ${r.url}`);
    const about = topicOf(plan.for);
    save({
      id: crypto.randomUUID(),
      title: plan.for,
      plan: {
        audience: `${t(`ages.${plan.age}`)} · ${t(`genders.${gender}`)}`,
        ...(about && { verse: `${verseOf(about).ar}\n(${verseOf(about).ref})` }),
        intro: plan.value.idea,
        body: [...plan.value.steps.map((s, i) => `${i + 1}. ${s}`), "", `${t("questions")}:`, ...plan.value.questions.map((q) => `- ${q}`)].join("\n"),
        application: plan.value.activity,
        aid: sources.join("\n"),
        tags: [t("tag")],
      },
    });
    toast.success(t("kept"));
  };

  return (
    <>
      <PageHeader title={t("title")} subtitle={t("intro")} width="xl" />
      <PageShell width="xl" className="grid grid-cols-[minmax(0,1fr)] gap-5">
        <SurfaceCard>
          <form onSubmit={help} className="grid grid-cols-[minmax(0,1fr)] gap-4">
            <Field label={t("topic")}>
              {(c) => (
                <div className="relative">
                  <Search aria-hidden className="pointer-events-none absolute start-3 top-1/2 size-5 -translate-y-1/2 text-muted-foreground" />
                  <Input {...c} dir="auto" enterKeyHint="search" autoComplete="off" maxLength={120} className="h-12 pe-12 ps-10 text-base" placeholder={t("topicExample")} value={query} onChange={(e) => { setQuery(e.target.value); setMore(false); }} />
                  {query && <button type="button" aria-label={t("clear")} onClick={() => setQuery("")} className="absolute end-0 top-0 grid size-12 place-items-center rounded-xl text-muted-foreground hover:text-foreground"><X aria-hidden className="size-5" /></button>}
                </div>
              )}
            </Field>
            <div role="group" aria-label={t("suggested")} className="scrollbar-none -mx-1 flex gap-2 overflow-x-auto px-1 py-0.5">
              {SUGGESTED.map((id) => TOPICS.find((x) => x.id === id)!).map((x) => (
                <button key={x.id} type="button" aria-pressed={topic?.id === x.id} onClick={() => { setQuery(say(x.name)); setMore(false); }} className="min-h-11 shrink-0 rounded-full border border-border bg-background px-4 text-sm font-bold aria-pressed:border-primary aria-pressed:bg-primary aria-pressed:text-primary-foreground">{say(x.name)}</button>
              ))}
            </div>
            <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
              <Field label={t("age")}>{(c) => <Select {...c} value={age ?? ""} onChange={(e) => setAge(pick(AGES, e.target.value))}><option value="">{t("allAges")}</option>{AGES.map((a) => <option key={a} value={a}>{t(`ages.${a}`)}</option>)}</Select>}</Field>
              <Field label={t("gender")}>{(c) => <Select {...c} value={gender} onChange={(e) => setGender(pick(GENDERS, e.target.value) ?? "both")}>{GENDERS.map((g) => <option key={g} value={g}>{t(`genders.${g}`)}</option>)}</Select>}</Field>
              <Field label={t("size")}>{(c) => <Select {...c} value={size ?? ""} onChange={(e) => setSize(pick(SIZES, e.target.value))}><option value="">{t("sizeAuto")}</option>{SIZES.map((s) => <option key={s} value={s}>{t(`sizes.${s.replace(":", "x")}` as "sizes.A4")}</option>)}</Select>}</Field>
              <Button type="submit" className="min-h-11 self-end" disabled={text.length < 2 || busy}><Sparkles aria-hidden /> {busy ? t("thinking") : t("assistant")}</Button>
            </div>
          </form>
        </SurfaceCard>

        {plan && (
          <div data-testid="plan" data-own={plan.own} ref={planBox} tabIndex={-1} className="scroll-mt-20 rounded-2xl outline-none">
            <SurfaceCard className="grid grid-cols-[minmax(0,1fr)] gap-3 border-primary/40">
            <SectionHeading icon={<Sparkles />} hint={t(plan.own ? "ownPlan" : "aiPlan")}>{t("planFor", { topic: plan.for })}</SectionHeading>
            <div dir="auto" className="grid gap-3 leading-relaxed">
              <p>{plan.value.idea}</p>
              <ol className="list-decimal space-y-1 ps-6">{plan.value.steps.map((s) => <li key={s}>{s}</li>)}</ol>
              <h3 className="font-bold">{t("questions")}</h3>
              <ul className="list-disc space-y-1 ps-6">{plan.value.questions.map((s) => <li key={s}>{s}</li>)}</ul>
              {plan.value.activity && <p><strong>{t("activity")}</strong> {plan.value.activity}</p>}
            </div>
            <div className="flex flex-wrap gap-2">
              <Button type="button" className="min-h-11" disabled={!lessons} onClick={keep}><NotebookPen aria-hidden /> {t("keep")}</Button>
              <Button asChild variant="outline" className="min-h-11"><Link href="/preparation">{t("notebook")}</Link></Button>
            </div>
            </SurfaceCard>
          </div>
        )}

        {verse && (
          <figure className="flex gap-3 rounded-2xl bg-primary/5 p-4" data-testid="topic-verse">
            <BookOpen aria-hidden className="mt-1 size-5 shrink-0 text-primary-readable" />
            <div><blockquote className="leading-loose">{locale === "ar" ? verse.ar : verse.en}</blockquote><figcaption className="text-sm font-bold text-primary-readable">{locale === "ar" ? verse.ref : verse.refEn}</figcaption></div>
          </figure>
        )}

        <PillTabs label={t("kinds")} value={view} onChange={(v) => { setView(v); setMore(false); }} options={VIEWS.map((v) => { const Icon = VIEW_ICON[v]; return { value: v, label: t(`views.${v}`), icon: <Icon aria-hidden /> }; })} />

        {view !== "ai" && (
          <section aria-label={t("results")} className="grid grid-cols-[minmax(0,1fr)] gap-4">
            <p role="status" className="text-sm text-muted-foreground">{t("count", { n: found.length })}</p>
            {found.length === 0 ? (
              <EmptyState icon={<Search />} title={t("nothing")} hint={t("nothingHint")} />
            ) : (
              <ul className="grid grid-cols-[minmax(0,1fr)] gap-4 sm:grid-cols-2 xl:grid-cols-3">{shown.map((r) => <ResourceCard key={r.id} item={r} age={age} say={say} />)}</ul>
            )}
            {shown.length < found.length && <Button type="button" variant="outline" className="min-h-11 justify-self-center" onClick={() => setMore(true)}>{t("showAll", { n: found.length })}</Button>}
            {kind === "silent" && <p className="text-sm leading-relaxed text-muted-foreground">{t("silentNote")}</p>}
          </section>
        )}

        {view === "ai" && <GeminiGuide />}
        {prompts.length > 0 ? (
          <section className="grid grid-cols-[minmax(0,1fr)] gap-4">
            <SectionHeading icon={<Palette />} hint={t("promptsHint")}>{t("prompts", { topic: topic ? say(topic.name) : text || say(TOPICS.find((x) => x.id === "kindness")!.name) })}</SectionHeading>
            <ul className="grid grid-cols-[minmax(0,1fr)] gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">{prompts.map((p) => <PromptCard key={`${p.style}:${p.en}`} prompt={p} say={say} />)}</ul>
          </section>
        ) : (
          <SurfaceCard className="flex flex-wrap items-center gap-3"><Palette aria-hidden className="size-6 text-primary-readable" /><p className="min-w-0 flex-1 basis-60 leading-relaxed">{t("aiTeaser")}</p><Button type="button" variant="outline" className="min-h-11" onClick={() => { setView("ai"); window.scrollTo({ top: 0 }); }}>{t("views.ai")}</Button></SurfaceCard>
        )}
        <p className="text-sm leading-relaxed text-muted-foreground">{t("disclaimer")}</p>
      </PageShell>
    </>
  );
}
