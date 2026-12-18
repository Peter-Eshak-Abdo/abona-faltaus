"use client";

import { useTranslations } from "next-intl";
import { Download, Heart, Share2, Trash2 } from "lucide-react";
import { toast } from "@/lib/toast";
import { Button } from "@/components/ui/button";
import type { GeneratedIcon } from "@/lib/icon-gallery";
import { dataUrlFile, downloadUrl, shareFileOrText } from "@/lib/share";
import { cn } from "@/lib/utils";

const fileName = (icon: GeneratedIcon) => `${icon.prompt.replace(/[^a-zA-Z0-9؀-ۿ]+/g, "_").slice(0, 30) || "icon"}-${icon.style}`;

/** Download, share, keep and delete, the same everywhere an icon is shown. */
export default function IconActions({ icon, onToggleFavorite, onDelete }: { icon: GeneratedIcon; onToggleFavorite: (id: string) => void; onDelete?: (id: string) => void }) {
  const tx = useTranslations("Icons");

  const share = async () => {
    const outcome = await shareFileOrText(dataUrlFile(icon.imageUrl, fileName(icon)), {
      title: tx("iconOf", { name: icon.prompt }),
      text: tx("shareText", { name: icon.prompt, style: icon.styleTitle }),
      url: icon.imageUrl.startsWith("http") ? icon.imageUrl : undefined,
    });
    if (outcome === "failed") toast.error(tx("theLinkCouldNotBeCopied"));
    if (outcome === "copied") toast.success(tx("iconLinkCopied"));
  };

  return (
    <div className="flex flex-wrap items-center justify-center gap-2">
      <Button type="button" onClick={() => downloadUrl(icon.imageUrl, fileName(icon))}>
        <Download aria-hidden /> {tx("download")}
      </Button>
      <Button type="button" variant="outline" onClick={() => void share()}>
        <Share2 aria-hidden /> {tx("share")}
      </Button>
      <Button type="button" variant="outline" aria-pressed={!!icon.isFavorite} onClick={() => onToggleFavorite(icon.id)} className={cn(icon.isFavorite && "border-primary text-primary-readable")}>
        <Heart aria-hidden fill={icon.isFavorite ? "currentColor" : "none"} /> {icon.isFavorite ? tx("saved") : tx("save")}
      </Button>
      {onDelete && (
        <Button type="button" variant="ghost" size="icon" aria-label={tx("delete")} title={tx("delete")} onClick={() => onDelete(icon.id)} className="text-danger">
          <Trash2 aria-hidden />
        </Button>
      )}
    </div>
  );
}
