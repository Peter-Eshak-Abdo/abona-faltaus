"use client";

import { useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { FileSpreadsheet, Printer, Users } from "lucide-react";
import { useDay, type TabProps } from "@/components/class-room/parts";
import { SurfaceCard } from "@/components/shell/PageShell";
import PillTabs from "@/components/shell/PillTabs";
import { EmptyState } from "@/components/shell/States";
import { Button } from "@/components/ui/button";
import { alive, attendance, dayTotals, markOf, meetings, pointTotals, roster } from "@/lib/class-room";
import { csvFile } from "@/lib/csv";
import { downloadFile } from "@/lib/share";
import { toast } from "@/lib/toast";

const SPANS = ["8", "26", "all"] as const;

/** The register as a table: on the screen, on paper, and for Excel. */
export default function Reports({ name, data }: TabProps) {
  const t = useTranslations("ClassRoom");
  const locale = useLocale();
  const day = useDay();
  const [span, setSpan] = useState<(typeof SPANS)[number]>("8");
  const members = roster(data);
  const days = meetings(data).slice(0, span === "all" ? undefined : Number(span));
  if (!members.length || !days.length) return <EmptyState icon={<Users />} title={t("noReport")} hint={t("noReportHint")} />;
  const points = pointTotals(data);
  const visits = (id: string) => alive(data.visits).filter((v) => v.member === id).length;
  const n = (v: number) => v.toLocaleString(locale);
  const oldest = [...days].reverse();
  const average = days.map((d) => dayTotals(data, d).percent).filter((p) => p !== null);
  const save = () => {
    downloadFile(
      csvFile(`${name} - ${t("report")}`, [
        [t("name"), t("phone"), t("parentPhone"), t("birthday"), t("percentTitle"), t("cameTitle"), t("visitsTitle"), t("pointsTitle"), ...oldest],
        ...members.map((m) => {
          const a = attendance(data, m.id, days);
          return [m.name, m.phone ?? "", m.parentPhone ?? "", m.birthday ?? "", a.percent === null ? "" : `${a.percent}%`, `${a.came} / ${a.of}`.replace("/", t("outOf")), visits(m.id), points.get(m.id) ?? 0, ...oldest.map((d) => { const v = markOf(data, d, m.id); return v ? t(`marks.${v}`) : ""; })];
        }),
      ]),
    );
    toast.success(t("fileSaved"));
  };
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-3">
      <div className="flex flex-wrap items-center gap-2 print:hidden">
        <PillTabs size="sm" label={t("span")} value={span} onChange={setSpan} options={SPANS.map((s) => ({ value: s, label: t(`spans.${s}`) }))} />
        <span className="flex-1" />
        <Button type="button" variant="outline" className="min-h-11" onClick={save}><FileSpreadsheet aria-hidden /> {t("saveExcel")}</Button>
        <Button type="button" variant="outline" className="min-h-11" onClick={() => window.print()}><Printer aria-hidden /> {t("print")}</Button>
      </div>
      <h2 className="hidden font-heading text-2xl font-bold print:block">{t("reportOf", { name })}</h2>
      <p className="text-sm text-muted-foreground">{t("reportSummary", { members: members.length, meetings: days.length, percent: average.length ? Math.round(average.reduce((a, b) => a + b, 0) / average.length) : 0 })}</p>
      <SurfaceCard className="overflow-x-auto p-0 print:overflow-visible">
        <table className="w-full min-w-[34rem] border-collapse text-sm" data-testid="report">
          <caption className="sr-only">{t("reportOf", { name })}</caption>
          <thead>
            <tr className="border-b border-border text-muted-foreground">
              <th scope="col" className="sticky start-0 bg-card p-3 text-start print:static">{t("name")}</th>
              <th scope="col" className="p-3">{t("percentTitle")}</th>
              <th scope="col" className="p-3">{t("streakTitle")}</th>
              <th scope="col" className="p-3">{t("visitsTitle")}</th>
              <th scope="col" className="p-3">{t("pointsTitle")}</th>
              {days.slice(0, 8).map((d) => <th key={d} scope="col" className="whitespace-nowrap p-2 text-xs">{day(d, true)}</th>)}
            </tr>
          </thead>
          <tbody>
            {members.map((m) => {
              const a = attendance(data, m.id, days);
              return (
                <tr key={m.id} className="border-b border-border last:border-0">
                  <th scope="row" className="sticky start-0 max-w-40 bg-card p-3 text-start font-bold print:static">{m.name}</th>
                  <td className="p-3 text-center font-bold">{a.percent === null ? "—" : t("percent", { n: a.percent })}</td>
                  <td className={`p-3 text-center ${a.streak >= 2 ? "font-bold text-danger" : ""}`}>{n(a.streak)}</td>
                  <td className="p-3 text-center">{n(visits(m.id))}</td>
                  <td className="p-3 text-center">{n(points.get(m.id) ?? 0)}</td>
                  {days.slice(0, 8).map((d) => { const v = markOf(data, d, m.id); return <td key={d} className={`p-2 text-center text-xs ${v === "a" ? "font-bold text-danger" : ""}`}>{v ? t(`marks.${v}`) : "—"}</td>; })}
                </tr>
              );
            })}
          </tbody>
        </table>
      </SurfaceCard>
    </div>
  );
}
