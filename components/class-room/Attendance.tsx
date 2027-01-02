"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { CheckCheck, ChevronLeft, ChevronRight, Users } from "lucide-react";
import { useDay, type TabProps } from "@/components/class-room/parts";
import { SurfaceCard } from "@/components/shell/PageShell";
import { EmptyState } from "@/components/shell/States";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { dayTotals, mark, markOf, markRest, MARKS, meetings, roster, type Mark } from "@/lib/class-room";
import { egyptIsoDate } from "@/lib/egypt-date";

const shift = (date: string, days: number) => new Date(Date.parse(`${date}T12:00:00Z`) + days * 86_400_000).toISOString().slice(0, 10);
const TONE: Record<Mark, string> = {
  p: "aria-pressed:bg-success aria-pressed:text-background",
  l: "aria-pressed:bg-primary aria-pressed:text-primary-foreground",
  e: "aria-pressed:bg-foreground aria-pressed:text-background",
  a: "aria-pressed:bg-danger aria-pressed:text-background",
};

/** One meeting: a tap for each member. The same tap again takes the mark away. */
export default function Attendance({ data, onChange }: TabProps) {
  const t = useTranslations("ClassRoom");
  const day = useDay();
  const today = egyptIsoDate();
  // The meeting of today if it has begun, else the day of the week the class last met on.
  const [date, setDate] = useState(() => {
    const last = meetings(data)[0];
    if (!last || last >= today) return today;
    let next = last;
    while (shift(next, 7) <= today) next = shift(next, 7);
    return next;
  });
  const members = roster(data);
  if (!members.length) return <EmptyState icon={<Users />} title={t("noMembers")} hint={t("noMembersHint")} />;
  const totals = dayTotals(data, date);
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-3">
      <SurfaceCard className="grid gap-3">
        <div className="flex items-center gap-1">
          <Button type="button" variant="ghost" className="size-11 shrink-0 px-0" aria-label={t("weekBefore")} onClick={() => setDate(shift(date, -7))}><ChevronLeft aria-hidden className="rtl:-scale-x-100" /></Button>
          <label className="min-w-0 flex-1 text-center">
            <span className="block font-bold" aria-live="polite">{day(date)}</span>
            <span className="sr-only">{t("meetingDate")}</span>
            <Input type="date" max={today} value={date} onChange={(e) => e.target.value && setDate(e.target.value)} className="mx-auto mt-1 w-auto" />
          </label>
          <Button type="button" variant="ghost" className="size-11 shrink-0 px-0" aria-label={t("weekAfter")} disabled={shift(date, 7) > today} onClick={() => setDate(shift(date, 7))}><ChevronRight aria-hidden className="rtl:-scale-x-100" /></Button>
        </div>
        <p role="status" data-testid="day-totals" className="text-center text-sm text-muted-foreground">
          {t("dayTotals", { marked: totals.marked, all: members.length, came: totals.p + totals.l, absent: totals.a, excused: totals.e })}
          {totals.percent !== null && <b className="ms-2 text-foreground">{t("percent", { n: totals.percent })}</b>}
        </p>
        <div className="flex flex-wrap justify-center gap-2">
          <Button type="button" variant="outline" className="min-h-11" disabled={totals.marked === members.length} onClick={() => onChange(markRest(data, date, "p"))}><CheckCheck aria-hidden /> {t("restPresent")}</Button>
          <Button type="button" variant="outline" className="min-h-11" disabled={totals.marked === members.length} onClick={() => onChange(markRest(data, date, "a"))}>{t("restAbsent")}</Button>
        </div>
      </SurfaceCard>
      <ul className="grid gap-2 md:grid-cols-2">
        {members.map((m) => {
          const now = markOf(data, date, m.id);
          return (
            <li key={m.id} data-testid="attendance-row" className="rounded-2xl border border-border bg-card p-3">
              <p id={`m-${m.id}`} className="mb-2 break-words font-bold">{m.name}</p>
              <div role="group" aria-labelledby={`m-${m.id}`} className="grid grid-cols-4 gap-1">
                {MARKS.map((v) => (
                  <button key={v} type="button" aria-pressed={now === v} onClick={() => onChange(mark(data, date, m.id, now === v ? "" : v))} className={`min-h-11 rounded-xl border border-border text-sm font-bold hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${TONE[v]}`}>{t(`marks.${v}`)}</button>
                ))}
              </div>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
