"use client";

import { useEffect, useEffectEvent, useState } from "react";
import { Download, Hand, Trash2, Undo2, UploadCloud } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import PillTabs from "@/components/shell/PillTabs";
import { SurfaceCard } from "@/components/shell/PageShell";
import { fetchWithTimeout } from "@/lib/fetch-timeout";
import { type Hymn, marksFromTaps, positionAt, type Timing, wordPlaces, wordsOf } from "@/lib/hymns";
import { toast } from "@/lib/toast";
import { useStoredState } from "@/lib/use-stored-state";
import { cn } from "@/lib/utils";
import PlayerBar, { clock } from "./PlayerBar";
import { keepTiming, useTiming } from "./store";
import { useHymnAudio } from "./useHymnAudio";

type Tap = { at: number; index: number };
interface Draft {
  level: Timing["level"];
  taps: Tap[];
  /** Where the next tap goes: a phrase that is sung twice is tapped twice. */
  next: number;
}
const EMPTY: Draft = { level: "word", taps: [], next: 0 };

/** Timing by ear: the recording plays, and a tap (or the space bar) says "this word starts now". */
export default function TimingTool({ hymns }: { hymns: Hymn[] }) {
  const t = useTranslations("HymnTiming");
  const locale = useLocale();
  const [id, setId] = useState(hymns[0].id);
  const hymn = hymns.find((h) => h.id === id) ?? hymns[0];
  return (
    <div className="space-y-4">
      <label className="block space-y-1 font-bold">
        <span>{t("hymn")}</span>
        <select value={id} onChange={(e) => setId(e.target.value)} className="min-h-11 w-full rounded-xl border border-border bg-card px-3 text-base">
          {hymns.map((h) => (
            <option key={h.id} value={h.id}>{locale === "ar" ? h.name.ar : h.name.en} ({clock(h.seconds)})</option>
          ))}
        </select>
      </label>
      <Tapper key={hymn.id} hymn={hymn} />
    </div>
  );
}

function Tapper({ hymn }: { hymn: Hymn }) {
  const t = useTranslations("HymnTiming");
  const player = useHymnAudio(hymn.src);
  const live = useTiming(hymn.id);
  // Kept on the device at every tap: twenty minutes of work must survive a closed tab.
  const [draft, setDraft] = useStoredState<Draft>(`hymn_timing_${hymn.id}`, EMPTY);
  const [busy, setBusy] = useState(false);
  const places = wordPlaces(hymn.rows);
  const count = draft.level === "word" ? places.length : hymn.rows.length;
  const end = Math.round((player.duration || hymn.seconds) * 1000);
  const timing: Timing | null = draft.taps.length ? { level: draft.level, exact: true, marks: marksFromTaps(draft.taps, end) } : null;
  const whole = Boolean(timing) && new Set(draft.taps.map((x) => x.index)).size === count;
  const now = player.time * 1000;
  const shown = player.playing && timing ? positionAt(hymn.rows, timing, now) : null;
  const firstOf = (row: number) => (draft.level === "row" ? row : places.findIndex((p) => p.row === row));

  const tap = () => {
    const el = player.audio.ref.current;
    if (!el || !player.playing || draft.next >= count) return;
    const at = Math.round(el.currentTime * 1000);
    // After going back in the recording, the old taps from here on are replaced.
    setDraft((d) => ({ ...d, taps: [...d.taps.filter((x) => x.at < at - 30), { at, index: d.next }], next: Math.min(count, d.next + 1) }));
  };
  const undo = () => {
    const last = draft.taps.at(-1);
    if (!last) return;
    setDraft((d) => ({ ...d, taps: d.taps.slice(0, -1), next: last.index }));
    player.seek(last.at / 1000 - 2);
  };
  const nudge = (i: number, by: number) => setDraft((d) => ({ ...d, taps: d.taps.map((x, k) => (k === i ? { ...x, at: Math.max((d.taps[i - 1]?.at ?? -1) + 1, Math.min((d.taps[i + 1]?.at ?? end) - 1, x.at + by)) } : x)) }));

  const onKey = useEffectEvent((e: KeyboardEvent) => {
    if (e.repeat || (e.target as HTMLElement | null)?.closest("select, textarea, input:not([type=range])")) return;
    if (e.code === "Space") tap();
    else if (e.code === "Backspace") undo();
    else return;
    e.preventDefault();
  });
  useEffect(() => {
    const listen = (e: KeyboardEvent) => onKey(e);
    window.addEventListener("keydown", listen, true);
    return () => window.removeEventListener("keydown", listen, true);
  }, []);

  const publish = async (value: Timing | null) => {
    setBusy(true);
    try {
      const res = await fetchWithTimeout("/api/hymn-timings", { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id: hymn.id, timing: value }) });
      if (!res.ok) throw new Error(((await res.json().catch(() => null)) as { code?: string } | null)?.code ?? "failed");
      if (value) keepTiming(hymn.id, value);
      toast.success(t(value ? "published" : "removed"));
    } catch (err) {
      toast.error(t(err instanceof Error && err.message === "not_ready" ? "notReady" : "failed"));
    } finally {
      setBusy(false);
    }
  };
  const download = () => {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([JSON.stringify({ [hymn.id]: timing })], { type: "application/json" }));
    a.download = `${hymn.id}.json`;
    a.click();
    URL.revokeObjectURL(a.href);
  };

  return (
    <>
      <audio {...player.audio} />
      <SurfaceCard className="space-y-3">
        <PillTabs
          label={t("level")}
          value={draft.level}
          onChange={(level) => setDraft(() => ({ ...EMPTY, level }))}
          options={[{ value: "word", label: t("byWord") }, { value: "row", label: t("byPhrase") }]}
        />
        <p className="text-sm text-muted-foreground">{t("how")}</p>
        {player.failure && <p role="alert" className="text-sm font-bold text-danger">{t("noSound")}</p>}
        <PlayerBar player={player} seconds={hymn.seconds} />
        <button
          type="button"
          // pointerdown: a click comes only when the finger leaves, too late for a beat.
          onPointerDown={(e) => {
            e.preventDefault();
            tap();
          }}
          disabled={!player.playing || draft.next >= count}
          className="flex min-h-28 w-full touch-manipulation select-none flex-col items-center justify-center gap-1 rounded-2xl bg-primary p-3 text-primary-foreground active:scale-[0.99] disabled:opacity-50"
        >
          <span className="flex items-center gap-2 font-bold"><Hand aria-hidden className="size-5" /> {t("tap")}</span>
          <span lang="cop" dir="ltr" className="font-coptic text-2xl">{draft.next >= count ? "✓" : draft.level === "row" ? hymn.rows[draft.next].cop : wordsOf(hymn.rows[places[draft.next].row].cop)[places[draft.next].word]}</span>
          <span className="text-sm tabular-nums">{draft.next} / {count}</span>
        </button>
        <div className="flex flex-wrap gap-2">
          <Button type="button" variant="outline" className="min-h-11" onClick={undo} disabled={!draft.taps.length}><Undo2 aria-hidden /> {t("undo")}</Button>
          <Button type="button" variant="outline" className="min-h-11" onClick={() => setDraft(() => ({ ...EMPTY, level: draft.level }))} disabled={!draft.taps.length}><Trash2 aria-hidden /> {t("clear")}</Button>
          <Button type="button" variant="outline" className="min-h-11" onClick={download} disabled={!timing}><Download aria-hidden /> {t("download")}</Button>
          <Button type="button" className="min-h-11" onClick={() => void publish(timing)} disabled={!whole || busy}><UploadCloud aria-hidden /> {t("publish")}</Button>
          {live?.exact && <Button type="button" variant="ghost" className="min-h-11" onClick={() => void publish(null)} disabled={busy}>{t("takeBack")}</Button>}
        </div>
        {!whole && draft.taps.length > 0 && <p className="text-sm text-muted-foreground">{t("notWhole")}</p>}
      </SurfaceCard>

      <ol className="space-y-2">
        {hymn.rows.map((r, row) => {
          const from = firstOf(row);
          const taps = draft.taps.map((x, i) => ({ ...x, i })).filter((x) => (draft.level === "row" ? x.index === row : places[x.index]?.row === row));
          return (
            <li key={row} className={cn("rounded-xl border border-border bg-card p-3", shown?.row === row && "border-primary bg-primary/10")}>
              <div className="flex flex-wrap items-center gap-2">
                <p lang="cop" dir="ltr" className="min-w-0 flex-1 font-coptic text-lg">
                  {wordsOf(r.cop).map((w, i) => (
                    <span key={i} className="hymn-word" data-lit={(shown?.row === row && shown.word === i) || undefined}>{w} </span>
                  ))}
                </p>
                <Button type="button" variant={draft.next === from ? "default" : "ghost"} className="min-h-11" aria-pressed={draft.next === from} onClick={() => setDraft((d) => ({ ...d, next: from }))}>{t("nextHere")}</Button>
              </div>
              <div className="mt-1 flex flex-wrap gap-1" dir="ltr">
                {taps.map((x) => (
                  <span key={x.i} className="flex items-center rounded-full bg-muted text-xs tabular-nums">
                    <button type="button" className="size-9 font-bold" aria-label={t("earlier")} onClick={() => nudge(x.i, -100)}>−</button>
                    <button type="button" className="min-h-9 px-1" aria-label={t("hear", { time: (x.at / 1000).toFixed(1) })} onClick={() => player.seek(x.at / 1000, true)}>{(x.at / 1000).toFixed(1)}</button>
                    <button type="button" className="size-9 font-bold" aria-label={t("later")} onClick={() => nudge(x.i, 100)}>+</button>
                  </span>
                ))}
              </div>
            </li>
          );
        })}
      </ol>
    </>
  );
}
