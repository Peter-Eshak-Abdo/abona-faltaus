"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { act } from "@/components/community/PostCard";
import { useCommunityError } from "@/components/community/use-community-error";
import Modal from "@/components/shell/Modal";
import { Button } from "@/components/ui/button";
import { LIMITS, REPORT_REASONS, type ReportReason } from "@/lib/community";
import { toast } from "@/lib/toast";

export default function ReportDialog({ target, id, onClose }: { target: "post" | "comment"; id: string; onClose: () => void }) {
  const t = useTranslations("Community");
  const fail = useCommunityError();
  const [reason, setReason] = useState<ReportReason | null>(null);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);

  const send = async () => {
    if (!reason) return;
    setBusy(true);
    try {
      const res = await act({ action: "report", target, id, reason, ...(note.trim() && { note }) });
      if (!res.ok) throw res;
      toast.success(t("reported"));
      onClose();
    } catch (err) {
      await fail("report", err);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal
      title={t("reportTitle")}
      onClose={onClose}
      footer={
        <div className="flex flex-wrap justify-end gap-2">
          <Button type="button" variant="outline" className="min-h-11" onClick={onClose}>{t("cancel")}</Button>
          <Button type="button" className="min-h-11" disabled={!reason || busy} onClick={() => void send()}>{t("sendReport")}</Button>
        </div>
      }
    >
      <fieldset className="grid gap-1">
        <legend className="mb-2 leading-relaxed">{t("reportHint")}</legend>
        {REPORT_REASONS.map((r) => (
          <label key={r} className="flex min-h-11 cursor-pointer items-center gap-3 rounded-xl px-2 hover:bg-muted">
            <input type="radio" name="reason" value={r} checked={reason === r} onChange={() => setReason(r)} className="size-5 accent-primary" />
            {t(`reasons.${r}`)}
          </label>
        ))}
      </fieldset>
      <label htmlFor="report-note" className="mt-3 block text-sm font-bold">{t("reportNote")}</label>
      <textarea
        id="report-note"
        dir="auto"
        rows={2}
        maxLength={LIMITS.note[1]}
        value={note}
        onChange={(e) => setNote(e.target.value)}
        className="mt-1 w-full rounded-xl border border-border bg-background p-3 text-base leading-relaxed text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      />
    </Modal>
  );
}
