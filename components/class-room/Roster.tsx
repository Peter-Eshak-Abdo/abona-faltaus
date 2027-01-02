"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { Cake, FileUp, Pencil, Plus, Search, Trash2, Users } from "lucide-react";
import { newId, Reach, useDay, type TabProps } from "@/components/class-room/parts";
import ConfirmDialog from "@/components/shell/ConfirmDialog";
import Field from "@/components/shell/Field";
import Modal from "@/components/shell/Modal";
import { SurfaceCard } from "@/components/shell/PageShell";
import { EmptyState } from "@/components/shell/States";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { normalizeArabicSearch } from "@/lib/arabic-search";
import { attendance, birthdays, drop, meetings, pointTotals, put, roster, type Member } from "@/lib/class-room";
import { egyptIsoDate } from "@/lib/egypt-date";
import { egyptianPhone } from "@/lib/phone";
import { toast } from "@/lib/toast";

/** Who is in the class. */
export default function Roster({ data, onChange }: TabProps) {
  const t = useTranslations("ClassRoom");
  const day = useDay();
  const [query, setQuery] = useState("");
  const [editing, setEditing] = useState<Member | "new" | null>(null);
  const [pasting, setPasting] = useState(false);
  const [removing, setRemoving] = useState<Member | null>(null);
  const members = roster(data);
  const days = meetings(data);
  const points = pointTotals(data);
  const words = normalizeArabicSearch(query).split(/\s+/).filter(Boolean);
  const shown = members.filter((m) => words.every((w) => normalizeArabicSearch([m.name, m.phone, m.parent, m.parentPhone, m.address, m.notes].join(" ")).includes(w)));
  const soon = birthdays(data, egyptIsoDate(), 14);

  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-3">
      {soon.length > 0 && (
        <SurfaceCard className="flex items-start gap-3">
          <Cake aria-hidden className="mt-1 size-5 shrink-0 text-primary" />
          <div>
            <h3 className="font-bold">{t("birthdaysSoon")}</h3>
            <ul className="text-sm leading-relaxed">{soon.map((b) => <li key={b.member.id}>{t("birthdayLine", { name: b.member.name, when: b.inDays === 0 ? t("today") : day(b.date, true), age: b.age })}</li>)}</ul>
          </div>
        </SurfaceCard>
      )}
      <div className="flex flex-wrap gap-2 print:hidden">
        <label className="relative min-w-0 flex-1 basis-52">
          <span className="sr-only">{t("searchMembers")}</span>
          <Search aria-hidden className="pointer-events-none absolute start-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input type="search" className="ps-9" placeholder={t("searchMembers")} value={query} onChange={(e) => setQuery(e.target.value)} />
        </label>
        <Button type="button" className="min-h-11" onClick={() => setEditing("new")}><Plus aria-hidden /> {t("addMember")}</Button>
        <Button type="button" variant="outline" className="min-h-11" onClick={() => setPasting(true)}><FileUp aria-hidden /> {t("addMany")}</Button>
      </div>
      {members.length === 0 ? (
        <EmptyState icon={<Users />} title={t("noMembers")} hint={t("noMembersHint")} />
      ) : shown.length === 0 ? (
        <EmptyState icon={<Search />} title={t("noMatch")} />
      ) : (
        <ul className="grid gap-3 md:grid-cols-2">
          {shown.map((m) => {
            const a = attendance(data, m.id, days);
            return (
              <li key={m.id}>
                <SurfaceCard data-testid="member" className="grid h-full content-start gap-1">
                  <div className="flex items-start gap-1">
                    <div className="min-w-0 flex-1">
                      <h3 className="break-words font-bold">{m.name}</h3>
                      <p className="text-sm text-muted-foreground">
                        {a.percent === null ? t("noAttendanceYet") : t("attendancePercent", { n: a.percent })} · {t("pointsN", { count: points.get(m.id) ?? 0 })}
                      </p>
                    </div>
                    <Button type="button" variant="ghost" className="size-11 shrink-0 px-0" aria-label={t("editName", { name: m.name })} onClick={() => setEditing(m)}><Pencil aria-hidden /></Button>
                    <Button type="button" variant="ghost" className="size-11 shrink-0 px-0 text-danger" aria-label={t("removeName", { name: m.name })} onClick={() => setRemoving(m)}><Trash2 aria-hidden /></Button>
                  </div>
                  <Reach member={m} />
                  {(m.birthday || m.address) && <p className="text-sm text-muted-foreground">{[m.birthday && day(m.birthday), m.address].filter(Boolean).join(" · ")}</p>}
                  {m.notes && <p dir="auto" className="whitespace-pre-line text-start text-sm leading-relaxed">{m.notes}</p>}
                </SurfaceCard>
              </li>
            );
          })}
        </ul>
      )}
      {editing && <MemberDialog member={editing === "new" ? undefined : editing} onClose={() => setEditing(null)} onSave={(m) => { onChange(put(data, "members", m)); setEditing(null); toast.success(t("memberSaved", { name: m.name })); }} />}
      {pasting && (
        <PasteDialog
          onClose={() => setPasting(false)}
          onAdd={(names) => {
            const known = new Set(members.map((m) => normalizeArabicSearch(m.name)));
            const fresh = names.filter((n) => !known.has(normalizeArabicSearch(n.name)));
            onChange(fresh.reduce((d, m) => put(d, "members", { id: newId(), ...m }), data));
            setPasting(false);
            toast.success(t("addedN", { count: fresh.length }));
          }}
        />
      )}
      {removing && <ConfirmDialog title={t("removeTitle", { name: removing.name })} confirm={t("remove")} onClose={() => setRemoving(null)} onConfirm={() => { onChange(drop(data, "members", removing.id)); setRemoving(null); }}>{t("removeHint")}</ConfirmDialog>}
    </div>
  );
}

function MemberDialog({ member, onSave, onClose }: { member?: Member; onSave: (m: Omit<Member, "at">) => void; onClose: () => void }) {
  const t = useTranslations("ClassRoom");
  const [m, setM] = useState<Omit<Member, "at">>(member ?? { id: newId(), name: "" });
  const [tried, setTried] = useState(false);
  const wrong = (phone?: string) => (tried && phone?.trim() && !egyptianPhone(phone) ? t("wrongPhone") : undefined);
  const set = (key: keyof Member) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => setM({ ...m, [key]: e.target.value });
  const save = (e: React.FormEvent) => {
    e.preventDefault();
    setTried(true);
    if (!m.name.trim() || [m.phone, m.parentPhone].some((p) => p?.trim() && !egyptianPhone(p))) return;
    onSave({ ...m, name: m.name.trim(), phone: m.phone?.trim() && egyptianPhone(m.phone)!, parentPhone: m.parentPhone?.trim() && egyptianPhone(m.parentPhone)! });
  };
  return (
    <Modal title={member ? member.name : t("addMember")} onClose={onClose}>
      <form onSubmit={save} noValidate className="grid gap-3 sm:grid-cols-2">
        <Field label={t("name")} required className="sm:col-span-2" error={tried && !m.name.trim() ? t("nameNeeded") : undefined}>{(c) => <Input {...c} dir="auto" maxLength={80} value={m.name} onChange={set("name")} />}</Field>
        <Field label={t("phone")} error={wrong(m.phone)}>{(c) => <Input {...c} type="tel" dir="ltr" className="text-start" maxLength={20} value={m.phone ?? ""} onChange={set("phone")} />}</Field>
        <Field label={t("birthday")}>{(c) => <Input {...c} type="date" max={egyptIsoDate()} value={m.birthday ?? ""} onChange={set("birthday")} />}</Field>
        <Field label={t("parent")}>{(c) => <Input {...c} dir="auto" maxLength={80} value={m.parent ?? ""} onChange={set("parent")} />}</Field>
        <Field label={t("parentPhone")} error={wrong(m.parentPhone)}>{(c) => <Input {...c} type="tel" dir="ltr" className="text-start" maxLength={20} value={m.parentPhone ?? ""} onChange={set("parentPhone")} />}</Field>
        <Field label={t("address")} className="sm:col-span-2">{(c) => <Input {...c} dir="auto" maxLength={200} value={m.address ?? ""} onChange={set("address")} />}</Field>
        <Field label={t("notes")} hint={t("notesHint")} className="sm:col-span-2">{(c) => <Textarea {...c} dir="auto" maxLength={1000} value={m.notes ?? ""} onChange={set("notes")} />}</Field>
        <Button type="submit" className="min-h-12 sm:col-span-2">{t("save")}</Button>
      </form>
    </Modal>
  );
}

/** A list from WhatsApp or Excel: one name on a line, a number after it if there is one. */
function PasteDialog({ onAdd, onClose }: { onAdd: (list: { name: string; phone?: string }[]) => void; onClose: () => void }) {
  const t = useTranslations("ClassRoom");
  const [text, setText] = useState("");
  const list = text.split("\n").slice(0, 300).flatMap((line) => {
    const number = /[+\d٠-٩][\d٠-٩\s()-]{8,}$/.exec(line.trim())?.[0];
    const phone = number ? egyptianPhone(number) : null;
    const name = (phone ? line.slice(0, line.lastIndexOf(number!)) : line).replace(/^\s*[\d٠-٩]{1,3}\s*[-.)]\s*/, "").replace(/[\t,;:–-]+\s*$/, "").trim().slice(0, 80);
    return name ? [{ name, ...(phone && { phone }) }] : [];
  });
  return (
    <Modal title={t("addMany")} onClose={onClose}>
      <div className="grid gap-3">
        <Field label={t("pasteNames")} hint={t("pasteHint")}>{(c) => <Textarea {...c} dir="auto" className="min-h-48" value={text} onChange={(e) => setText(e.target.value)} />}</Field>
        <Button type="button" className="min-h-12" disabled={!list.length} onClick={() => onAdd(list)}>{t("addN", { count: list.length })}</Button>
      </div>
    </Modal>
  );
}
