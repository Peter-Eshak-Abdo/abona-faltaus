"use client";

import type { ReactNode } from "react";
import { useTranslations } from "next-intl";
import { X } from "lucide-react";
import { useModalA11y } from "@/lib/use-modal-a11y";
import { cn } from "@/lib/utils";

/** A dialog: centred on a laptop, a sheet rising from the bottom edge on a phone. */
export default function Modal({
  title,
  onClose,
  children,
  footer,
  className,
  flush = false,
}: {
  title: string;
  onClose: () => void;
  children: ReactNode;
  footer?: ReactNode;
  className?: string;
  /** The content fills the dialog and scrolls by itself. */
  flush?: boolean;
}) {
  const t = useTranslations("Shell");
  const dialogRef = useModalA11y(onClose, title);
  return (
    <div
      ref={dialogRef}
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 sm:items-center sm:p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className={cn(
          "flex max-h-[90dvh] w-full max-w-lg flex-col rounded-t-3xl border border-border bg-popover text-popover-foreground shadow-sm sm:rounded-2xl",
          className,
        )}
      >
        <div className="flex items-center gap-2 border-b border-border py-2 pe-2 ps-4">
          <h2 className="font-heading min-w-0 flex-1 text-lg font-bold leading-snug">{title}</h2>
          <button type="button" onClick={onClose} aria-label={t("close")} className="grid size-11 shrink-0 place-items-center rounded-full hover:bg-muted">
            <X aria-hidden className="size-5" />
          </button>
        </div>
        <div className={flush ? "flex min-h-0 flex-1 flex-col" : `min-h-0 flex-1 overflow-y-auto p-4 ${footer ? "" : "pb-[max(1rem,env(safe-area-inset-bottom))]"}`}>{children}</div>
        {footer && <div className="border-t border-border p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">{footer}</div>}
      </div>
    </div>
  );
}
