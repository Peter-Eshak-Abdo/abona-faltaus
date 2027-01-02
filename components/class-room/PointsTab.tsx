"use client";

import { useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { Award, Minus, Plus, Undo2 } from "lucide-react";
import { newId, useDay, type TabProps } from "@/components/class-room/parts";
import { SectionHeading, SurfaceCard } from "@/components/shell/PageShell";
import PillTabs from "@/components/shell/PillTabs";
import { EmptyState } from "@/components/shell/States";
import { Button } from "@/components/ui/button";
import { alive, drop, pointTotals, put, roster } from "@/lib/class-room";
import { egyptIsoDate } from "@/lib/egypt-date";

const REASONS = ["memory", "answer", "mass", "behaviour", "other"] as const;
const AMOUNTS = ["1", "5", "10"] as const;

/** Encouragement: a reason, an amount, and a tap on the member. */
export default function PointsTab({ data, onChange }: TabProps) {
  const t = useTranslations("ClassRoom");
  const locale = useLocale();
  const day = useDay();
  const [reason, setReason] = useState<(typeof REASONS)[number]>("memory");
  const [amount, setAmount] = useState<(typeof AMOUNTS)[number]>("5");
  const totals = pointTotals(data);
  const members = roster(data).sort((a, b) => (totals.get(b.id) ?? 0) - (totals.get(a.id) ?? 0));
  if (!members.length) return <EmptyState icon={<Award />} title={t("noMembers")} hint={t("noMembersHint")} />;
  const names = new Map(members.map((m) => [m.id, m.name]));
  const last = alive(data.points).filter((p) => names.has(p.member)).sort((a, b) => b.at - a.at).slice(0, 15);
  const give = (member: string, by: number) => onChange(put(data, "points", { id: newId(), member, date: egyptIsoDate(), amount: by, reason: t(`reasons.${reason}`) }));
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-4">
      <SurfaceCard className="grid gap-3">
        <div><p className="mb-1 text-sm font-bold">{t("reason")}</p><PillTabs size="sm" label={t("reason")} value={reason} onChange={setReason} options={REASONS.map((r) => ({ value: r, label: t(`reasons.${r}`) }))} /></div>
        <div><p className="mb-1 text-sm font-bold">{t("howMany")}</p><PillTabs size="sm" label={t("howMany")} value={amount} onChange={setAmount} options={AMOUNTS.map((a) => ({ value: a, label: Number(a).toLocaleString(locale) }))} /></div>
      </SurfaceCard>
      <ol className="grid gap-2 md:grid-cols-2">
        {members.map((m) => (
          <li key={m.id} data-testid="points-row" className="flex items-center gap-2 rounded-2xl border border-border bg-card p-2 ps-4">
            <span className="min-w-0 flex-1 break-words font-bold">{m.name}</span>
            <bdi className="min-w-10 text-center text-lg font-bold text-primary-readable">{(totals.get(m.id) ?? 0).toLocaleString(locale)}</bdi>
            <Button type="button" variant="ghost" className="size-11 px-0" aria-label={t("takePoints", { n: Number(amount), name: m.name })} onClick={() => give(m.id, -Number(amount))}><Minus aria-hidden /></Button>
            <Button type="button" className="size-11 px-0" aria-label={t("givePoints", { n: Number(amount), name: m.name })} onClick={() => give(m.id, Number(amount))}><Plus aria-hidden /></Button>
          </li>
        ))}
      </ol>
      {last.length > 0 && (
        <section aria-labelledby="last-points">
          <SectionHeading id="last-points">{t("lastPoints")}</SectionHeading>
          <ul className="grid gap-1 text-sm">
            {last.map((p) => (
              <li key={p.id} className="flex items-center gap-2">
                <bdi dir="ltr" className="w-10 font-bold">{p.amount > 0 ? "+" : "−"}{Math.abs(p.amount).toLocaleString(locale)}</bdi>
                <span className="min-w-0 flex-1 break-words">{names.get(p.member)} · {p.reason} · {day(p.date, true)}</span>
                <Button type="button" variant="ghost" className="size-11 px-0" aria-label={t("undoPoints", { name: names.get(p.member) ?? "" })} onClick={() => onChange(drop(data, "points", p.id))}><Undo2 aria-hidden /></Button>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
