"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { Award, CalendarDays, ClipboardCheck, CloudOff, CloudUpload, HeartHandshake, Megaphone, Plus, Settings2, Smartphone, Table2, Users, CloudCheck } from "lucide-react";
import Attendance from "@/components/class-room/Attendance";
import FollowUp from "@/components/class-room/FollowUp";
import Notices from "@/components/class-room/Notices";
import PointsTab from "@/components/class-room/PointsTab";
import Reports from "@/components/class-room/Reports";
import RoomSettings from "@/components/class-room/RoomSettings";
import Roster from "@/components/class-room/Roster";
import RotaTab from "@/components/class-room/RotaTab";
import Field, { Select } from "@/components/shell/Field";
import Modal from "@/components/shell/Modal";
import PageHeader from "@/components/shell/PageHeader";
import PageHelp from "@/components/shell/PageHelp";
import { PageShell, SectionHeading, SurfaceCard } from "@/components/shell/PageShell";
import PillTabs from "@/components/shell/PillTabs";
import SignInCard from "@/components/shell/SignInCard";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { followUps, roster } from "@/lib/class-room";
import { useClassRooms, type SyncState } from "@/lib/use-class-rooms";
import { useStoredState } from "@/lib/use-stored-state";

const TABS = [
  ["attendance", ClipboardCheck, Attendance],
  ["followUp", HeartHandshake, FollowUp],
  ["roster", Users, Roster],
  ["points", Award, PointsTab],
  ["notices", Megaphone, Notices],
  ["reports", Table2, Reports],
  ["rota", CalendarDays, RotaTab],
] as const;
type Tab = (typeof TABS)[number][0];
const SYNC_ICON = { local: Smartphone, saved: CloudCheck, waiting: CloudUpload, offline: CloudOff, later: Smartphone } satisfies Record<SyncState, unknown>;

export default function ClassCoordinatorPage() {
  const t = useTranslations("ClassRoom");
  const { user, rooms, sync, change, add, remove } = useClassRooms();
  const [picked, setPicked] = useStoredState<string>("class_open", "");
  const [tab, setTab] = useState<Tab>("attendance");
  const [dialog, setDialog] = useState<"new" | "settings" | null>(null);
  const room = rooms?.find((r) => r.id === picked) ?? rooms?.[0];
  const SyncIcon = SYNC_ICON[sync];
  // An empty class has nothing but its list to begin with.
  const shown: Tab = room && !roster(room.data).length && ["attendance", "followUp", "points", "reports"].includes(tab) ? "roster" : tab;
  const Body = TABS.find(([id]) => id === shown)![2];
  const waiting = room ? followUps(room.data).length : 0;

  return (
    <>
      <PageHeader title={t("title")} subtitle={t("intro")} width="xl">
        {room && <PillTabs size="sm" label={t("sections")} value={shown} onChange={setTab} options={TABS.map(([id, Icon]) => ({ value: id, icon: <Icon aria-hidden />, label: id === "followUp" && waiting ? t("followUpN", { count: waiting }) : t(`tabs.${id}`) }))} />}
      </PageHeader>
      <PageShell width="xl" className="grid grid-cols-[minmax(0,1fr)] gap-4">
        <PageHelp id="class-coordinator" steps={["help1", "help2", "help3", "help4", "help5"].map((k) => t(k))} />
        {!rooms ? (
          <Skeleton className="h-64 w-full rounded-2xl" />
        ) : !room ? (
          <div className="grid items-start gap-4 md:grid-cols-2">
            <SurfaceCard>
              <SectionHeading icon={<Users />} hint={t("firstClassHint")}>{t("firstClass")}</SectionHeading>
              <NewClass onAdd={(name) => { setPicked(add(name)); setTab("roster"); }} />
            </SurfaceCard>
            {user === null && <SignInCard next="/class-coordinator">{t("whyAccount")}</SignInCard>}
          </div>
        ) : (
          <>
            <div className="flex flex-wrap items-center gap-2 print:hidden">
              {rooms.length > 1 ? (
                <Select aria-label={t("chooseClass")} className="w-auto max-w-full font-bold" value={room.id} onChange={(e) => setPicked(e.target.value)}>{rooms.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}</Select>
              ) : (
                <h2 className="font-heading min-w-0 break-words text-xl font-bold">{room.name}</h2>
              )}
              <Button type="button" variant="ghost" className="size-11 px-0" aria-label={t("classSettings")} title={t("classSettings")} onClick={() => setDialog("settings")}><Settings2 aria-hidden /></Button>
              <Button type="button" variant="ghost" className="size-11 px-0" aria-label={t("newClass")} title={t("newClass")} onClick={() => setDialog("new")}><Plus aria-hidden /></Button>
              <span role="status" data-testid="sync" data-state={sync} className="flex items-center gap-1 text-sm text-muted-foreground sm:ms-auto"><SyncIcon aria-hidden className="size-4" /> {t(`sync.${sync}`)}</span>
            </div>
            <Body key={`${room.id}-${shown}`} name={room.name} data={room.data} onChange={(data) => change(room.id, { data })} />
            {user === null && <SignInCard next="/class-coordinator">{t("whyAccount")}</SignInCard>}
          </>
        )}
      </PageShell>
      {dialog === "new" && <Modal title={t("newClass")} onClose={() => setDialog(null)}><NewClass onAdd={(name) => { setPicked(add(name)); setTab("roster"); setDialog(null); }} /></Modal>}
      {dialog === "settings" && room && <RoomSettings room={room} signedIn={!!user} onClose={() => setDialog(null)} onChange={(next) => change(room.id, next)} onRemove={() => remove(room.id)} />}
    </>
  );
}

function NewClass({ onAdd }: { onAdd: (name: string) => void }) {
  const t = useTranslations("ClassRoom");
  const [name, setName] = useState("");
  return (
    <form className="grid gap-3" onSubmit={(e) => { e.preventDefault(); if (name.trim()) onAdd(name.trim()); }}>
      <Field label={t("className")}>{(c) => <Input {...c} dir="auto" maxLength={80} placeholder={t("classExample")} value={name} onChange={(e) => setName(e.target.value)} />}</Field>
      <Button type="submit" className="min-h-12 justify-self-start" disabled={!name.trim()}>{t("createClass")}</Button>
    </form>
  );
}
