import Image from "next/image";
import type { GeneratedIcon } from "@/lib/icon-gallery";
import type { AspectRatioType } from "@/lib/orthodox-prompts";
import { cn } from "@/lib/utils";

export const RATIO_CLASS: Record<AspectRatioType, string> = { "1:1": "aspect-square", "3:4": "aspect-[3/4]", "9:16": "aspect-[9/16]", "16:9": "aspect-video" };
/** A tall picture must still fit on the screen with its actions. */
export const RATIO_WIDTH: Record<AspectRatioType, string> = { "1:1": "max-w-xl", "3:4": "max-w-md", "9:16": "max-w-xs", "16:9": "max-w-2xl" };

/** An icon in its gilded frame, with the Coptic title under the picture as real text. */
export default function IconFrame({ icon, className }: { icon: GeneratedIcon; className?: string }) {
  return (
    <figure className={cn("mx-auto w-full rounded-2xl border-4 border-double border-primary/60 bg-card p-2 shadow-sm sm:p-3", RATIO_WIDTH[icon.aspectRatio], className)}>
      <div className={cn("relative overflow-hidden rounded-xl bg-muted", RATIO_CLASS[icon.aspectRatio])}>
        <Image unoptimized fill sizes="(min-width: 1024px) 36rem, 100vw" src={icon.imageUrl} alt={icon.prompt} className="object-contain" loading="eager" />
      </div>
      {icon.copticInscription && (
        <figcaption lang="cop" dir="ltr" className="font-coptic pt-2 text-center text-lg font-bold tracking-wide text-primary-readable">
          {icon.copticInscription}
        </figcaption>
      )}
    </figure>
  );
}
