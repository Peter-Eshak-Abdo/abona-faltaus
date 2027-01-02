"use client";

import { useRef, useState } from "react";
import { useTranslations } from "next-intl";
import { Download, Trash2, Upload, UserPlus, X } from "lucide-react";
import ConfirmDialog from "@/components/shell/ConfirmDialog";
import Field from "@/components/shell/Field";
import Modal from "@/components/shell/Modal";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cleanClass, mergeClass, type ClassData, type ClassRoom } from "@/lib/class-room";
import { fileName } from "@/lib/csv";
import { downloadFile } from "@/lib/share";
import { toast } from "@/lib/toast";

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** The class itself: its name, who shares it, a copy in a file, and its end. */
export default function RoomSettings({ room, signedIn, onChange, onRemove, onClose }: { room: ClassRoom; signedIn: boolean; onChange: (next: { name?: string; servants?: string[]; data?: ClassData }) => void; onRemove: () => Promise<boolean>; onClose: () => void }) {
  const t = useTranslations("ClassRoom");
  const [name, setName] = useState(room.name);
  const [email, setEmail] = useState("");
  const [removing, setRemoving] = useState(false);
  const file = useRef<HTMLInputElement>(null);
  const restore = async (picked: File | undefined) => {
    if (!picked) return;
    let data: ClassData | null = null;
    try {
      data = picked.size < 3_000_000 ? cleanClass((JSON.parse(await picked.text()) as { data?: unknown }).data) : null;
    } catch {
      // not a file of ours
    }
    if (!data) return void toast.error(t("wrongFile"));
    onChange({ data: mergeClass(room.data, data) });
    toast.success(t("restored"));
  };
  if (removing)
    return (
      <ConfirmDialog title={t("deleteClassTitle", { name: room.name })} confirm={t("deleteClass")} onClose={() => setRemoving(false)} onConfirm={async () => { if (await onRemove()) onClose(); else toast.error(t("notDeleted")); }}>
        {t("deleteClassHint")}
      </ConfirmDialog>
    );
  return (
    <Modal title={t("classSettings")} onClose={onClose}>
      <div className="grid grid-cols-[minmax(0,1fr)] gap-5">
        <form className="flex items-end gap-2" onSubmit={(e) => { e.preventDefault(); if (name.trim()) { onChange({ name: name.trim() }); toast.success(t("saved")); } }}>
          <Field label={t("className")} className="flex-1">{(c) => <Input {...c} dir="auto" maxLength={80} value={name} onChange={(e) => setName(e.target.value)} />}</Field>
          <Button type="submit" className="min-h-11" disabled={!name.trim() || name.trim() === room.name}>{t("save")}</Button>
        </form>
        <section aria-labelledby="share-class" className="grid gap-2">
          <h3 id="share-class" className="font-bold">{t("whoShares")}</h3>
          <p className="text-sm leading-relaxed text-muted-foreground">{t(!signedIn ? "shareNeedsAccount" : room.owner ? "whoSharesHint" : "notOwner")}</p>
          {signedIn && room.owner && (
            <>
              <ul className="flex flex-wrap gap-2">
                {room.servants.map((s) => <li key={s} className="flex items-center rounded-full bg-muted ps-3 text-sm"><bdi className="break-all">{s}</bdi><button type="button" className="grid size-10 place-items-center rounded-full hover:text-danger" aria-label={t("removeName", { name: s })} onClick={() => onChange({ servants: room.servants.filter((x) => x !== s) })}><X aria-hidden className="size-4" /></button></li>)}
              </ul>
              <form className="flex items-end gap-2" onSubmit={(e) => { e.preventDefault(); const mail = email.trim().toLowerCase(); if (!EMAIL.test(mail)) return void toast.error(t("wrongEmail")); if (!room.servants.includes(mail)) onChange({ servants: [...room.servants, mail].slice(0, 20) }); setEmail(""); }} noValidate>
                <Field label={t("servantEmail")} className="flex-1">{(c) => <Input {...c} type="email" dir="ltr" value={email} onChange={(e) => setEmail(e.target.value)} />}</Field>
                <Button type="submit" variant="outline" className="min-h-11" disabled={!email.trim()}><UserPlus aria-hidden /> {t("add")}</Button>
              </form>
            </>
          )}
        </section>
        <section aria-labelledby="copy-class" className="grid gap-2">
          <h3 id="copy-class" className="font-bold">{t("backup")}</h3>
          <p className="text-sm leading-relaxed text-muted-foreground">{t("backupHint")}</p>
          <div className="flex flex-wrap gap-2">
            <Button type="button" variant="outline" className="min-h-11" onClick={() => { downloadFile(new File([JSON.stringify({ site: "abona-faltaus", name: room.name, data: room.data })], fileName(room.name, "json"), { type: "application/json" })); toast.success(t("fileSaved")); }}><Download aria-hidden /> {t("saveBackup")}</Button>
            <Button type="button" variant="outline" className="min-h-11" onClick={() => file.current?.click()}><Upload aria-hidden /> {t("openBackup")}</Button>
            <input ref={file} type="file" accept="application/json,.json" className="hidden" aria-label={t("openBackup")} onChange={(e) => { void restore(e.target.files?.[0]); e.target.value = ""; }} />
          </div>
        </section>
        {room.owner && <Button type="button" variant="ghost" className="min-h-11 justify-self-start text-danger" onClick={() => setRemoving(true)}><Trash2 aria-hidden /> {t("deleteClass")}</Button>}
      </div>
    </Modal>
  );
}
