"use client";

import { useDeferredValue, useEffect, useRef, useState } from "react";
import { useTranslations } from "next-intl";
import { Copy, Download, Share2 } from "lucide-react";
import StudioControls from "@/components/studio/StudioControls";
import PillTabs from "@/components/shell/PillTabs";
import { ErrorState } from "@/components/shell/States";
import { Button } from "@/components/ui/button";
import { canvasFile, copyImage, downloadFile, shareOrDownloadFile } from "@/lib/share";
import { DEFAULT_DESIGN, safeDesign, type Design } from "@/lib/studio/design";
import { drawPicture, type DrawResult } from "@/lib/studio/draw";
import { toast } from "@/lib/toast";
import { useStoredState } from "@/lib/use-stored-state";
import { cn } from "@/lib/utils";
import type { CardText } from "@/lib/verse-card";

const parseDesign = (raw: string) => safeDesign(JSON.parse(raw));
type Format = "png" | "webp";

/** The picture as it will be, what can be changed about it, and the ways to take it along. */
export default function StudioEditor({ texts, fileName = "abona-faltaus" }: { texts: readonly CardText[]; fileName?: string }) {
  const t = useTranslations("Studio");
  const canvas = useRef<HTMLCanvasElement>(null);
  const [design, setDesign] = useStoredState<Design>("studio_design", DEFAULT_DESIGN, { parse: parseDesign });
  const [photo, setPhoto] = useState<ImageBitmap | null>(null);
  const [state, setState] = useState<"drawing" | "failed" | DrawResult>("drawing");
  const [attempt, setAttempt] = useState(0);
  const [format, setFormat] = useState<Format>("png");
  const [times, setTimes] = useState<"1" | "2" | "3">("2");
  const [busy, setBusy] = useState(false);
  const shown = useDeferredValue(design);
  const key = JSON.stringify(texts);

  useEffect(() => {
    let current = true;
    const draw = async () => {
      // Drawn aside first: two quick choices never mix on one picture.
      const draft = document.createElement("canvas");
      const result = await drawPicture(draft, { design: shown, texts: JSON.parse(key) as CardText[], site: window.location.host, photo });
      if (!current) return;
      if (result !== "long" && canvas.current) {
        canvas.current.width = draft.width;
        canvas.current.height = draft.height;
        canvas.current.getContext("2d")?.drawImage(draft, 0, 0);
      }
      setState(result);
    };
    draw().catch(() => current && setState("failed"));
    return () => {
      current = false;
    };
  }, [shown, key, photo, attempt]);

  const ready = (state === "ok" || state === "limited") && !busy;
  const words = texts.map((x) => (x.ref ? `${x.text} (${x.ref})` : x.text)).join("\n\n");

  /** The same picture again, as large as asked, as a file. */
  const make = async (type: Format, size: 1 | 2 | 3) => {
    const large = document.createElement("canvas");
    await drawPicture(large, { design, texts, site: window.location.host, photo }, size);
    return canvasFile(large, fileName, `image/${type}`);
  };
  const run = async (job: () => Promise<void>) => {
    setBusy(true);
    try {
      await job();
    } catch {
      toast.error(t("exportFailed"));
    } finally {
      setBusy(false);
    }
  };

  const choosePhoto = async (file: File | null) => {
    if (!file) return setPhoto(null);
    try {
      const full = await createImageBitmap(file);
      const k = Math.min(1, 2400 / Math.max(full.width, full.height));
      setPhoto(k < 1 ? await createImageBitmap(full, { resizeWidth: Math.round(full.width * k), resizeHeight: Math.round(full.height * k), resizeQuality: "high" }) : full);
    } catch {
      toast.error(t("photoFailed"));
    }
  };

  /** A drawing that was let go of its place follows the finger on the picture. */
  const movable = Boolean(design.art) && design.artPlace === "free";
  const drag = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!movable || (e.type === "pointermove" && !e.currentTarget.hasPointerCapture(e.pointerId))) return;
    if (e.type === "pointerdown") e.currentTarget.setPointerCapture(e.pointerId);
    const box = e.currentTarget.getBoundingClientRect();
    const part = (v: number) => Math.round(Math.min(1, Math.max(0, v)) * 1000) / 1000;
    const [artX, artY] = [part((e.clientX - box.left) / box.width), part((e.clientY - box.top) / box.height)];
    setDesign((d) => ({ ...d, artX, artY }));
  };

  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-5 lg:grid-cols-2">
      <div className="space-y-3 lg:sticky lg:top-20 lg:self-start">
        <div className="grid grid-cols-[minmax(0,1fr)] place-items-center">
          <canvas
            ref={canvas}
            role="img"
            aria-label={words}
            aria-busy={state === "drawing"}
            data-testid="verse-card"
            onPointerDown={drag}
            onPointerMove={drag}
            data-state={state === "ok" || state === "limited" ? "ready" : state}
            className={cn("h-auto max-h-[42dvh] w-auto max-w-full rounded-xl shadow-md lg:max-h-[60dvh]", movable && "cursor-move touch-none", (state === "failed" || state === "long") && "hidden")}
          />
        </div>
        {state === "long" && (
          <p role="alert" className="leading-relaxed">
            {t("tooLong")}
          </p>
        )}
        {state === "limited" && <p className="text-center text-xs text-muted-foreground">{t("limited")}</p>}
        {state === "failed" && (
          <ErrorState
            onRetry={() => {
              setState("drawing");
              setAttempt((n) => n + 1);
            }}
          />
        )}
        <div className="grid grid-cols-3 gap-2">
          <Button type="button" className="min-h-11" disabled={!ready} onClick={() => void run(async () => { if ((await shareOrDownloadFile(await make("png", 2), { title: t("title"), text: words })) === "saved") toast.success(t("savedInstead")); })}>
            <Share2 aria-hidden /> {t("share")}
          </Button>
          <Button type="button" variant="outline" className="min-h-11" disabled={!ready} onClick={() => void run(async () => downloadFile(await make(format, Number(times) as 1 | 2 | 3)))}>
            <Download aria-hidden /> {t("save")}
          </Button>
          <Button type="button" variant="outline" className="min-h-11" disabled={!ready} onClick={() => void run(async () => { if (await copyImage(make("png", 2))) toast.success(t("copied")); else toast.error(t("copyFailed")); })}>
            <Copy aria-hidden /> {t("copy")}
          </Button>
        </div>
        <div className="flex flex-wrap items-center justify-center gap-2">
          <PillTabs<Format> size="sm" label={t("format")} value={format} onChange={setFormat} options={[{ value: "png", label: "PNG" }, { value: "webp", label: "WebP" }]} />
          <PillTabs<"1" | "2" | "3"> size="sm" label={t("resolution")} value={times} onChange={setTimes} options={(["1", "2", "3"] as const).map((value) => ({ value, label: <span dir="ltr">{value}x</span> }))} />
        </div>
      </div>
      <StudioControls design={design} onChange={(change) => setDesign((d) => ({ ...d, ...change }))} hasPhoto={!!photo} onPhoto={(file) => void choosePhoto(file)} />
    </div>
  );
}
