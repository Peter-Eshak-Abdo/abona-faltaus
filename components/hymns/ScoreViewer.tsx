"use client";

import { useRef, useState } from "react";
import { createPortal } from "react-dom";
import Image from "next/image";
import { ChevronLeft, ChevronRight, X, ZoomIn, ZoomOut } from "lucide-react";
import { useTranslations } from "next-intl";
import { useModalA11y } from "@/lib/use-modal-a11y";

const ZOOM = { min: 1, max: 4 };

/** The sheets of a hymn (the cantors' signs, "hazzat"), full screen: buttons, two fingers or the wheel to come nearer. */
export default function ScoreViewer({ sheets, title, onClose }: { sheets: string[]; title: string; onClose: () => void }) {
  const t = useTranslations("HymnPlayer");
  const dialog = useModalA11y(onClose, t("hymnSheetFullScreen"));
  const [index, setIndex] = useState(0);
  const [scale, setScale] = useState(1);
  const pinch = useRef<number | null>(null);
  const zoom = (by: number) => setScale((s) => Math.min(ZOOM.max, Math.max(ZOOM.min, s * by)));
  const turn = (by: number) => {
    setIndex((i) => (i + by + sheets.length) % sheets.length);
    setScale(1);
  };
  const apart = (e: React.TouchEvent) => Math.hypot(e.touches[0].clientX - e.touches[1].clientX, e.touches[0].clientY - e.touches[1].clientY);
  const button = "grid size-11 place-items-center rounded-full bg-white/15 text-white hover:bg-white/30 disabled:opacity-40";
  return createPortal(
    <div ref={dialog} className="fixed inset-0 z-[70] flex flex-col bg-black text-white" onPointerDown={(e) => e.stopPropagation()} onPointerUp={(e) => e.stopPropagation()}>
      <div className="flex items-center gap-2 px-3 pb-2 pt-[max(0.5rem,env(safe-area-inset-top))]">
        <p className="min-w-0 flex-1 truncate font-bold">{title}</p>
        {sheets.length > 1 && <span className="text-sm tabular-nums">{t("sheetOf", { n: index + 1, total: sheets.length })}</span>}
        <button type="button" className={button} aria-label={t("zoomOut")} disabled={scale <= ZOOM.min} onClick={() => zoom(1 / 1.4)}><ZoomOut aria-hidden className="size-5" /></button>
        <button type="button" className={button} aria-label={t("zoomIn")} disabled={scale >= ZOOM.max} onClick={() => zoom(1.4)}><ZoomIn aria-hidden className="size-5" /></button>
        <button type="button" className={button} aria-label={t("closeEsc")} onClick={onClose}><X aria-hidden className="size-5" /></button>
      </div>
      <div
        className="relative min-h-0 flex-1 overflow-auto overscroll-contain"
        onWheel={(e) => e.ctrlKey && zoom(e.deltaY < 0 ? 1.1 : 1 / 1.1)}
        onTouchStart={(e) => (pinch.current = e.touches.length === 2 ? apart(e) : null)}
        onTouchMove={(e) => {
          if (e.touches.length !== 2 || pinch.current === null) return;
          const now = apart(e);
          zoom(now / pinch.current);
          pinch.current = now;
        }}
        onTouchEnd={() => (pinch.current = null)}
      >
        <div className="relative mx-auto min-h-full" style={{ width: `${scale * 100}%`, maxWidth: `${scale * 56}rem`, height: `${scale * 100}%` }}>
          <Image src={sheets[index]} alt={t("sheetAlt", { name: title, n: index + 1 })} fill sizes="100vw" priority className="object-contain" />
        </div>
      </div>
      {sheets.length > 1 && (
        <div className="flex justify-center gap-6 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-2">
          <button type="button" className={button} aria-label={t("previousRightArrow")} onClick={() => turn(-1)}><ChevronRight aria-hidden className="size-6 ltr:rotate-180" /></button>
          <button type="button" className={button} aria-label={t("nextLeftArrow")} onClick={() => turn(1)}><ChevronLeft aria-hidden className="size-6 ltr:rotate-180" /></button>
        </div>
      )}
    </div>,
    document.body,
  );
}
