"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { HeartHandshake, MessageCircle, Phone, Trash2, House } from "lucide-react";
import { newId, Reach, useDay, type TabProps } from "@/components/class-room/parts";
import Field, { Select } from "@/components/shell/Field";
import Modal from "@/components/shell/Modal";
import { SectionHeading, SurfaceCard } from "@/components/shell/PageShell";
import { EmptyState } from "@/components/shell/States";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { alive, drop, followUps, put, roster, VISIT_KINDS, type Visit } from "@/lib/class-room";
import { egyptIsoDate } from "@/lib/egypt-date";
import { toast } from "@/lib/toast";

const ICON = { call: Phone, message: MessageCircle, visit: House };

/** الافتقاد: whoever was absent last time and was not yet asked after, and what was done before. */
export default function FollowUp({ data, onChange }: TabProps) {
  const t = useTranslations("ClassRoom");
  const day = useDay();
  const [logging, setLogging] = useState<{ member: string; kind: Visit["kind"] } | null>(null);
  const queue = followUps(data);
  const members = roster(data);
  const names = new Map(members.map((m) => [m.id, m.name]));
  const log = alive(data.visits).filter((v) => names.has(v.member)).sort((a, b) => b.date.localeCompare(a.date) || b.at - a.at);
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-5">
      <section aria-labelledby="queue">
        <SectionHeading id="queue" icon={<HeartHandshake />} hint={t("queueHint")}>{t("queue", { count: queue.length })}</SectionHeading>
        {queue.length === 0 ? (
          <EmptyState icon={<HeartHandshake />} title={t("queueEmpty")} hint={t("queueEmptyHint")} />
        ) : (
          <ul className="grid gap-3 md:grid-cols-2">
            {queue.map(({ member, streak, last }) => (
              <li key={member.id}>
                <SurfaceCard data-testid="follow-up" className="grid gap-2">
                  <div className="flex items-start gap-2">
                    <h3 className="min-w-0 flex-1 break-words font-bold">{member.name}</h3>
                    <span className="rounded-full bg-danger/10 px-3 py-1 text-xs font-bold text-danger">{t("absentTimes", { count: streak })}</span>
                  </div>
                  <p className="text-sm text-muted-foreground">{last ? t("lastCame", { date: day(last, true) }) : t("neverCame")}</p>
                  <Reach member={member} />
                  <div className="flex flex-wrap gap-2">
                    {VISIT_KINDS.map((kind) => {
                      const Icon = ICON[kind];
                      return <Button key={kind} type="button" variant="outline" className="min-h-11" onClick={() => setLogging({ member: member.id, kind })}><Icon aria-hidden /> {t(`did.${kind}`)}</Button>;
                    })}
                  </div>
                </SurfaceCard>
              </li>
            ))}
          </ul>
        )}
      </section>
      <section aria-labelledby="visit-log">
        <SectionHeading id="visit-log" action={members.length > 0 && <Button type="button" variant="outline" className="min-h-11" onClick={() => setLogging({ member: "", kind: "call" })}>{t("logVisit")}</Button>}>{t("visitLog")}</SectionHeading>
        {log.length === 0 ? (
          <p className="text-sm text-muted-foreground">{t("noVisits")}</p>
        ) : (
          <ul className="grid gap-2">
            {log.slice(0, 100).map((v) => {
              const Icon = ICON[v.kind];
              return (
                <li key={v.id} className="flex items-start gap-3 rounded-xl border border-border bg-card p-3">
                  <Icon aria-hidden className="mt-1 size-4 shrink-0 text-primary" />
                  <div className="min-w-0 flex-1">
                    <p><b className="break-words">{names.get(v.member)}</b> <span className="text-sm text-muted-foreground">{t(`kinds.${v.kind}`)} · {day(v.date, true)}</span></p>
                    {v.note && <p dir="auto" className="whitespace-pre-line text-start text-sm leading-relaxed">{v.note}</p>}
                  </div>
                  <Button type="button" variant="ghost" className="-my-1 size-11 px-0" aria-label={t("removeVisit", { name: names.get(v.member) ?? "" })} onClick={() => { onChange(drop(data, "visits", v.id)); toast(t("removed"), { action: { label: t("undo"), onClick: () => onChange(data) } }); }}><Trash2 aria-hidden /></Button>
                </li>
              );
            })}
          </ul>
        )}
      </section>
      {logging && (
        <LogDialog
          start={logging}
          members={members.map((m) => [m.id, m.name])}
          onClose={() => setLogging(null)}
          onSave={(v) => {
            onChange(put(data, "visits", { id: newId(), ...v }));
            setLogging(null);
            toast.success(t("visitSaved"));
          }}
        />
      )}
    </div>
  );
}

function LogDialog({ start, members, onSave, onClose }: { start: { member: string; kind: Visit["kind"] }; members: [string, string][]; onSave: (v: Omit<Visit, "id" | "at">) => void; onClose: () => void }) {
  const t = useTranslations("ClassRoom");
  const today = egyptIsoDate();
  const [v, setV] = useState({ member: start.member || (members[0]?.[0] ?? ""), kind: start.kind, date: today, note: "" });
  return (
    <Modal title={t("logVisit")} onClose={onClose}>
      <form className="grid gap-3 sm:grid-cols-2" onSubmit={(e) => { e.preventDefault(); onSave({ ...v, note: v.note.trim() || undefined }); }}>
        <Field label={t("name")} className="sm:col-span-2">{(c) => <Select {...c} value={v.member} onChange={(e) => setV({ ...v, member: e.target.value })}>{members.map(([id, name]) => <option key={id} value={id}>{name}</option>)}</Select>}</Field>
        <Field label={t("how")}>{(c) => <Select {...c} value={v.kind} onChange={(e) => setV({ ...v, kind: e.target.value as Visit["kind"] })}>{VISIT_KINDS.map((k) => <option key={k} value={k}>{t(`kinds.${k}`)}</option>)}</Select>}</Field>
        <Field label={t("when")}>{(c) => <Input {...c} type="date" required max={today} value={v.date} onChange={(e) => setV({ ...v, date: e.target.value })} />}</Field>
        <Field label={t("whatHappened")} hint={t("notesHint")} className="sm:col-span-2">{(c) => <Textarea {...c} dir="auto" maxLength={500} value={v.note} onChange={(e) => setV({ ...v, note: e.target.value })} />}</Field>
        <Button type="submit" className="min-h-12 sm:col-span-2" disabled={!v.member || !v.date}>{t("save")}</Button>
      </form>
    </Modal>
  );
}
