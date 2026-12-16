"use client";

import { useLocale, useTranslations } from "next-intl";
import Modal from "@/components/shell/Modal";
import IconActions from "@/components/icon-generator/IconActions";
import IconFrame from "@/components/icon-generator/IconFrame";
import { Badge } from "@/components/ui/badge";
import type { GeneratedIcon } from "@/lib/icon-gallery";
import { labelFor } from "@/lib/labels";

export function Meditation({ text }: { text: string }) {
  const tx = useTranslations("Icons");
  return (
    <section className="rounded-2xl bg-muted p-4 text-start">
      <h3 className="mb-1 text-sm font-bold text-primary-readable">{tx("meditationOnTheIcon")}</h3>
      <p dir="rtl" lang="ar" className="leading-loose">
        {text}
      </p>
    </section>
  );
}

/** One saved icon: the picture, its meditation and its actions. */
export default function IconDetails({ icon, onClose, onToggleFavorite, onDelete }: { icon: GeneratedIcon; onClose: () => void; onToggleFavorite: (id: string) => void; onDelete: (id: string) => void }) {
  const tx = useTranslations("Icons");
  const locale = useLocale();
  return (
    <Modal title={tx("iconDetails")} onClose={onClose} className="sm:max-w-3xl" footer={<IconActions icon={icon} onToggleFavorite={onToggleFavorite} onDelete={onDelete} />}>
      <div className="grid items-start gap-4 sm:grid-cols-2">
        <IconFrame icon={icon} />
        <div className="space-y-3">
          <h3 dir="auto" className="font-heading text-lg font-bold leading-snug">
            {icon.prompt}
          </h3>
          <div className="flex flex-wrap gap-2">
            <Badge variant="secondary">{labelFor(icon.styleTitle, locale)}</Badge>
            <Badge variant="outline">{tx("ratioN", { ratio: icon.aspectRatio })}</Badge>
          </div>
          {icon.theologicalInsight && <Meditation text={icon.theologicalInsight} />}
        </div>
      </div>
    </Modal>
  );
}
