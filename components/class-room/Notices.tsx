"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { Bell, Megaphone, Share2, Trash2 } from "lucide-react";
import { newId, useDay, type TabProps } from "@/components/class-room/parts";
import Field from "@/components/shell/Field";
import { SectionHeading, SurfaceCard } from "@/components/shell/PageShell";
import PillTabs from "@/components/shell/PillTabs";
import { EmptyState } from "@/components/shell/States";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { alive, drop, put, type Notice } from "@/lib/class-room";
import { egyptIsoDate } from "@/lib/egypt-date";
import { shareOrCopy } from "@/lib/share";
import { toast } from "@/lib/toast";

/** What the parents should know, and what the servants must not forget. */
export default function Notices({ name, data, onChange }: TabProps) {
  const t = useTranslations("ClassRoom");
  const day = useDay();
  const today = egyptIsoDate();
  const [draft, setDraft] = useState({ text: "", kind: "notice" as Notice["kind"], date: today });
  const list = alive(data.notices).sort((a, b) => Number(a.done ?? false) - Number(b.done ?? false) || b.date.localeCompare(a.date));
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-4">
      <SurfaceCard>
        <form
          className="grid gap-3"
          onSubmit={(e) => {
            e.preventDefault();
            if (!draft.text.trim() || !draft.date) return;
            onChange(put(data, "notices", { id: newId(), ...draft, text: draft.text.trim() }));
            setDraft({ ...draft, text: "" });
          }}
        >
          <PillTabs size="sm" label={t("noticeKind")} value={draft.kind} onChange={(kind) => setDraft({ ...draft, kind })} options={[{ value: "notice", label: t("notice"), icon: <Megaphone /> }, { value: "reminder", label: t("reminder"), icon: <Bell /> }]} />
          <Field label={t(draft.kind === "notice" ? "noticeText" : "reminderText")}>{(c) => <Textarea {...c} dir="auto" maxLength={500} value={draft.text} onChange={(e) => setDraft({ ...draft, text: e.target.value })} />}</Field>
          <div className="flex flex-wrap items-end gap-2">
            <Field label={t("when")}>{(c) => <Input {...c} type="date" required value={draft.date} onChange={(e) => setDraft({ ...draft, date: e.target.value })} />}</Field>
            <Button type="submit" className="min-h-11" disabled={!draft.text.trim()}>{t("add")}</Button>
          </div>
        </form>
      </SurfaceCard>
      <section aria-labelledby="notices">
        <SectionHeading id="notices">{t("noticesList")}</SectionHeading>
        {list.length === 0 ? (
          <EmptyState icon={<Megaphone />} title={t("noNotices")} hint={t("noNoticesHint")} />
        ) : (
          <ul className="grid gap-2">
            {list.map((n) => (
              <li key={n.id} data-testid="notice" className="flex items-start gap-2 rounded-2xl border border-border bg-card p-3">
                {n.kind === "reminder" ? <input type="checkbox" className="m-3 size-5 shrink-0 accent-primary" checked={n.done === true} aria-label={t("markDone", { text: n.text.slice(0, 60) })} onChange={(e) => onChange(put(data, "notices", { ...n, done: e.target.checked || undefined }))} /> : <Megaphone aria-hidden className="m-3 size-5 shrink-0 text-primary" />}
                <div className="min-w-0 flex-1">
                  <p dir="auto" className={`whitespace-pre-line break-words text-start leading-relaxed ${n.done ? "text-muted-foreground line-through" : ""}`}>{n.text}</p>
                  <p className={`text-sm ${n.kind === "reminder" && !n.done && n.date <= today ? "font-bold text-danger" : "text-muted-foreground"}`}>{day(n.date)}</p>
                </div>
                {n.kind === "notice" && <Button type="button" variant="ghost" className="size-11 shrink-0 px-0" aria-label={t("shareNotice")} onClick={() => void shareOrCopy({ title: name, text: `${name}\n${day(n.date)}\n\n${n.text}` }).then((r) => r === "copied" && toast.success(t("noticeCopied")))}><Share2 aria-hidden /></Button>}
                <Button type="button" variant="ghost" className="size-11 shrink-0 px-0" aria-label={t("removeNotice")} onClick={() => { onChange(drop(data, "notices", n.id)); toast(t("removed"), { action: { label: t("undo"), onClick: () => onChange(data) } }); }}><Trash2 aria-hidden /></Button>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
