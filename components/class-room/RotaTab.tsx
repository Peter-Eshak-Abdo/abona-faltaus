"use client";

import { useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { CalendarDays, Copy, FileSpreadsheet, Plus, Printer, RefreshCw, X } from "lucide-react";
import { newId, useDay, type TabProps } from "@/components/class-room/parts";
import Field, { Select } from "@/components/shell/Field";
import { SectionHeading, SurfaceCard } from "@/components/shell/PageShell";
import { EmptyState } from "@/components/shell/States";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { setRota, type Rota } from "@/lib/class-room";
import { generateClassSchedule, type ScheduledMeeting, type Servant } from "@/lib/class-coordinator-scheduler";
import { csvFile } from "@/lib/csv";
import { dateLocale } from "@/lib/date-locale";
import { egyptIsoDate } from "@/lib/egypt-date";
import { copyWithToast, downloadFile } from "@/lib/share";
import { toast } from "@/lib/toast";

/** Whose turn it is: a fair order of the servants, which the coordinator may change by hand. */
export default function RotaTab({ name, data, onChange }: TabProps) {
  const t = useTranslations("ClassRoom");
  const locale = useLocale();
  const day = useDay();
  const rota: Rota = data.rota ?? { at: 0, servants: [], schedule: [], settings: { slots: [t("slotDefault")], day: 5, weeks: 8, spacing: 2 } };
  const [start, setStart] = useState(egyptIsoDate());
  const [newServant, setNewServant] = useState("");
  const set = (next: Partial<Rota>) => onChange(setRota(data, { ...rota, ...next }));
  const settings = (next: Partial<Rota["settings"]>) => set({ settings: { ...rota.settings, ...next } });
  const names = (ids: string[]) => ids.map((id) => rota.servants.find((s) => s.id === id)?.name).filter(Boolean).join("، ") || t("nobody");
  const weekday = (d: number) => new Date(Date.UTC(2023, 0, 1 + d, 12)).toLocaleDateString(dateLocale(locale), { timeZone: "UTC", weekday: "long" });
  const slots = rota.settings.slots.filter((s) => s.trim());

  const create = () => {
    const schedule = generateClassSchedule(rota.servants, { startDate: start, numberOfWeeks: rota.settings.weeks, meetingDayOfWeek: rota.settings.day, minWeeksBetweenLessons: rota.settings.spacing, slots: slots.map((title, i) => ({ slotIndex: i + 1, defaultTitle: title, servantsNeeded: 1 })) });
    set({ schedule });
  };
  const setSlot = (m: ScheduledMeeting, index: number, next: Partial<ScheduledMeeting["slots"][number]>) => set({ schedule: rota.schedule.map((x) => (x.weekIndex === m.weekIndex ? { ...x, slots: x.slots.map((s) => (s.slotIndex === index ? { ...s, ...next } : s)) } : x)) });
  const addServant = (e: React.FormEvent) => {
    e.preventDefault();
    const fresh = newServant.split(/[\n,،]/).map((s) => s.trim().slice(0, 80)).filter((s) => s && !rota.servants.some((x) => x.name === s)).slice(0, 60);
    if (fresh.length) set({ servants: [...rota.servants, ...fresh.map((n): Servant => ({ id: newId(), name: n, restrictedSlots: [], unavailableDates: [] }))] });
    setNewServant("");
  };
  const setServant = (id: string, next: Partial<Servant>) => set({ servants: rota.servants.map((s) => (s.id === id ? { ...s, ...next } : s)) });
  const text = () => [`*${t("rotaOf", { name })}*`, ...rota.schedule.map((m) => [`*${day(m.dateStr)}*`, ...m.slots.map((s) => `• ${s.slotTitle}: ${names(s.assignedServantIds)}${s.lessonTitle ? ` (${s.lessonTitle})` : ""}`)].join("\n"))].join("\n\n");

  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-4">
      <SurfaceCard className="grid gap-3 print:hidden">
        <SectionHeading hint={t("rotaHint")}>{t("rotaServants", { count: rota.servants.length })}</SectionHeading>
        <form onSubmit={addServant} className="flex flex-wrap items-end gap-2">
          <Field label={t("servantName")} className="flex-1 basis-52">{(c) => <Input {...c} dir="auto" value={newServant} onChange={(e) => setNewServant(e.target.value)} />}</Field>
          <Button type="submit" variant="outline" className="min-h-11" disabled={!newServant.trim()}><Plus aria-hidden /> {t("add")}</Button>
        </form>
        <ul className="grid gap-2 md:grid-cols-2">
          {rota.servants.map((s) => (
            <li key={s.id} className="rounded-xl border border-border px-3 py-1">
              <div className="flex items-center gap-2">
                <span className="min-w-0 flex-1 break-words font-bold">{s.name}</span>
                <Button type="button" variant="ghost" className="size-11 px-0" aria-label={t("removeName", { name: s.name })} onClick={() => set({ servants: rota.servants.filter((x) => x.id !== s.id) })}><X aria-hidden /></Button>
              </div>
              <div className="flex flex-wrap items-center gap-1 pb-2 text-sm">
                <span className="text-muted-foreground">{t("awayOn")}</span>
                {s.unavailableDates.map((d) => <button key={d} type="button" className="min-h-9 rounded-full bg-muted px-3" aria-label={t("removeAway", { date: day(d) })} onClick={() => setServant(s.id, { unavailableDates: s.unavailableDates.filter((x) => x !== d) })}>{day(d, true)} ×</button>)}
                <Input type="date" aria-label={t("awayOnName", { name: s.name })} className="h-9 w-auto" value="" onChange={(e) => e.target.value && !s.unavailableDates.includes(e.target.value) && setServant(s.id, { unavailableDates: [...s.unavailableDates, e.target.value].sort() })} />
              </div>
            </li>
          ))}
        </ul>
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <Field label={t("weekday")}>{(c) => <Select {...c} value={rota.settings.day} onChange={(e) => settings({ day: Number(e.target.value) })}>{[0, 1, 2, 3, 4, 5, 6].map((d) => <option key={d} value={d}>{weekday(d)}</option>)}</Select>}</Field>
          <Field label={t("startsOn")}>{(c) => <Input {...c} type="date" value={start} onChange={(e) => e.target.value && setStart(e.target.value)} />}</Field>
          <Field label={t("weeks")}>{(c) => <Select {...c} value={rota.settings.weeks} onChange={(e) => settings({ weeks: Number(e.target.value) })}>{[4, 8, 12, 16, 26].map((w) => <option key={w} value={w}>{w.toLocaleString(locale)}</option>)}</Select>}</Field>
          <Field label={t("spacing")}>{(c) => <Select {...c} value={rota.settings.spacing} onChange={(e) => settings({ spacing: Number(e.target.value) })}>{[1, 2, 3, 4].map((w) => <option key={w} value={w}>{w.toLocaleString(locale)}</option>)}</Select>}</Field>
        </div>
        <Field label={t("slots")} hint={t("slotsHint")}>{(c) => <Textarea {...c} dir="auto" rows={2} value={rota.settings.slots.join("\n")} onChange={(e) => settings({ slots: e.target.value.split("\n").slice(0, 6) })} />}</Field>
        <Button type="button" className="min-h-12 justify-self-start" disabled={!rota.servants.length || !slots.length} onClick={create}><RefreshCw aria-hidden /> {t(rota.schedule.length ? "shuffle" : "makeRota")}</Button>
      </SurfaceCard>
      {rota.schedule.length === 0 ? (
        <EmptyState icon={<CalendarDays />} title={t("noRota")} hint={t("noRotaHint")} />
      ) : (
        <section aria-labelledby="rota" className="grid grid-cols-[minmax(0,1fr)] gap-3">
          <h2 id="rota" className="font-heading text-lg font-bold">{t("rotaOf", { name })}</h2>
          <div className="flex flex-wrap gap-2 print:hidden">
            <Button type="button" variant="outline" className="min-h-11" onClick={() => void copyWithToast(text(), t("rotaCopied"))}><Copy aria-hidden /> {t("copyForWhatsApp")}</Button>
            <Button type="button" variant="outline" className="min-h-11" onClick={() => { downloadFile(csvFile(t("rotaOf", { name }), [[t("when"), t("part"), t("servantName"), t("topic")], ...rota.schedule.flatMap((m) => m.slots.map((s) => [m.dateStr, s.slotTitle, names(s.assignedServantIds), s.lessonTitle]))])); toast.success(t("fileSaved")); }}><FileSpreadsheet aria-hidden /> {t("saveExcel")}</Button>
            <Button type="button" variant="outline" className="min-h-11" onClick={() => window.print()}><Printer aria-hidden /> {t("print")}</Button>
          </div>
          <ol className="grid gap-2 md:grid-cols-2">
            {rota.schedule.map((m) => (
              <li key={m.weekIndex} data-testid="rota-week" className="grid break-inside-avoid gap-2 rounded-2xl border border-border bg-card p-3">
                <h3 className="font-bold">{day(m.dateStr)}</h3>
                {m.slots.map((s) => (
                  <div key={s.slotIndex} className="grid gap-1">
                    <p className="text-sm text-muted-foreground">{s.slotTitle}<b className="hidden text-foreground print:inline">: {names(s.assignedServantIds)}{s.lessonTitle && ` (${s.lessonTitle})`}</b></p>
                    <div className="grid grid-cols-2 gap-2 print:hidden">
                      <Select aria-label={t("servantFor", { part: s.slotTitle, date: day(m.dateStr) })} value={s.assignedServantIds[0] ?? ""} onChange={(e) => setSlot(m, s.slotIndex, { assignedServantIds: e.target.value ? [e.target.value] : [] })}>
                        <option value="">{t("nobody")}</option>
                        {rota.servants.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}
                      </Select>
                      <Input dir="auto" aria-label={t("topicFor", { part: s.slotTitle, date: day(m.dateStr) })} placeholder={t("topic")} maxLength={120} value={s.lessonTitle} onChange={(e) => setSlot(m, s.slotIndex, { lessonTitle: e.target.value })} />
                    </div>
                  </div>
                ))}
              </li>
            ))}
          </ol>
        </section>
      )}
    </div>
  );
}
