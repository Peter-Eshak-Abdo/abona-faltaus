"use client";

import { useState, type ReactNode } from "react";
import { useTranslations } from "next-intl";
import Modal from "@/components/shell/Modal";
import { Button } from "@/components/ui/button";

/** Asks before something that cannot be undone. `onConfirm` closes it itself when it went well. */
export default function ConfirmDialog({ title, children, confirm, onConfirm, onClose }: { title: string; children?: ReactNode; confirm: string; onConfirm: () => void | Promise<void>; onClose: () => void }) {
  const t = useTranslations("Shell");
  const [busy, setBusy] = useState(false);
  return (
    <Modal
      title={title}
      onClose={onClose}
      footer={
        <div className="flex flex-wrap justify-end gap-2">
          <Button type="button" variant="outline" className="min-h-11" onClick={onClose}>{t("cancel")}</Button>
          <Button
            type="button"
            variant="destructive"
            className="min-h-11"
            disabled={busy}
            onClick={() => {
              setBusy(true);
              void Promise.resolve(onConfirm()).finally(() => setBusy(false));
            }}
          >
            {confirm}
          </Button>
        </div>
      }
    >
      <div className="leading-relaxed">{children ?? t("noUndo")}</div>
    </Modal>
  );
}
