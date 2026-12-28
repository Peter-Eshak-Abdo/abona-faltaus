"use client";

import { useEffect, useRef, useState } from "react";
import { useTranslations } from "next-intl";
import { Download, Share2 } from "lucide-react";
import Modal from "@/components/shell/Modal";
import PillTabs from "@/components/shell/PillTabs";
import { ErrorState } from "@/components/shell/States";
import { Button } from "@/components/ui/button";
import { downloadCanvas, shareOrDownloadImage } from "@/lib/share";
import { useStoredState } from "@/lib/use-stored-state";
import { cn } from "@/lib/utils";
import { CARD_SIZES, CARD_STYLES, drawVerseCard, type CardSize, type CardStyle, type CardText } from "@/lib/verse-card";

const FILE = "verse.png";

/** Shows a verse as a picture in the chosen look and shape; shares it or saves it. */
export default function VerseCardDialog({ texts, onClose }: { texts: readonly CardText[]; onClose: () => void }) {
  const t = useTranslations("VerseCard");
  const canvas = useRef<HTMLCanvasElement>(null);
  const [style, setStyle] = useStoredState<CardStyle>("verse_card_style", "manuscript");
  const [size, setSize] = useStoredState<CardSize>("verse_card_size", "square");
  const [state, setState] = useState<"drawing" | "ready" | "long" | "failed">("drawing");
  const [attempt, setAttempt] = useState(0);
  const look = CARD_STYLES.includes(style) ? style : "manuscript";
  const shape = size in CARD_SIZES ? size : "square";
  const key = JSON.stringify(texts);

  useEffect(() => {
    let current = true;
    const draw = async () => {
      // Drawn aside first: two quick choices never mix on one picture.
      const draft = document.createElement("canvas");
      const fits = await drawVerseCard(draft, { style: look, size: shape, texts: JSON.parse(key) as CardText[], site: window.location.host });
      if (!current) return;
      if (fits && canvas.current) {
        canvas.current.width = draft.width;
        canvas.current.height = draft.height;
        canvas.current.getContext("2d")?.drawImage(draft, 0, 0);
      }
      setState(fits ? "ready" : "long");
    };
    draw().catch(() => current && setState("failed"));
    return () => {
      current = false;
    };
  }, [look, shape, key, attempt]);

  const ready = state === "ready";
  const share = { title: t("title"), text: texts.map((x) => `${x.text} (${x.ref})`).join("\n\n") };
  return (
    <Modal
      title={t("title")}
      onClose={onClose}
      footer={
        <div className="flex flex-wrap justify-end gap-2">
          <Button type="button" variant="outline" className="min-h-11" disabled={!ready} onClick={() => canvas.current && void downloadCanvas(canvas.current, FILE)}>
            <Download aria-hidden /> {t("save")}
          </Button>
          <Button type="button" className="min-h-11" disabled={!ready} onClick={() => canvas.current && void shareOrDownloadImage(canvas.current, FILE, share)}>
            <Share2 aria-hidden /> {t("share")}
          </Button>
        </div>
      }
    >
      <div className="grid justify-items-center gap-3">
        <PillTabs<CardStyle> size="sm" label={t("look")} value={look} onChange={setStyle} options={CARD_STYLES.map((s) => ({ value: s, label: t(`looks.${s}`) }))} />
        <PillTabs<CardSize> size="sm" label={t("shape")} value={shape} onChange={setSize} options={(Object.keys(CARD_SIZES) as CardSize[]).map((s) => ({ value: s, label: t(`shapes.${s}`) }))} />
        <canvas
          ref={canvas}
          role="img"
          aria-label={share.text}
          aria-busy={state === "drawing"}
          data-testid="verse-card"
          data-state={state}
          className={cn("h-auto max-h-[50dvh] w-auto max-w-full rounded-xl shadow-sm", (state === "failed" || state === "long") && "hidden")}
        />
        {state === "long" && <p role="alert" className="leading-relaxed">{t("tooLong")}</p>}
        {state === "failed" && (
          <ErrorState
            onRetry={() => {
              setState("drawing");
              setAttempt((n) => n + 1);
            }}
          />
        )}
      </div>
    </Modal>
  );
}
