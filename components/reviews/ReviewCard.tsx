"use client";

import Image from "next/image";
import { useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { Stars } from "@/components/reviews/Stars";
import { SurfaceCard } from "@/components/shell/PageShell";
import { dateLocale } from "@/lib/date-locale";
import type { Review } from "@/lib/reviews";
import { cn } from "@/lib/utils";

// Only the hosts next/image is allowed to load (next.config.js); other pictures show the initial instead.
const PICTURE_HOST = /^https:\/\/(?:[a-z0-9-]+\.googleusercontent\.com|platform-lookaside\.fbsbx\.com|xginokdunnhesgohymja\.supabase\.co\/storage\/v1\/object\/public)\//;

function Avatar({ name, src }: { name: string; src: string | null }) {
  const [broken, setBroken] = useState(false);
  const box = "grid size-11 shrink-0 place-items-center overflow-hidden rounded-full bg-primary/10 font-heading text-lg font-bold text-primary-readable";
  if (!src || broken || !PICTURE_HOST.test(src)) return <span aria-hidden lang={langOf(name)} className={box}>{[...name][0]}</span>;
  return <Image src={src} alt="" width={44} height={44} sizes="44px" className={cn(box, "object-cover")} onError={() => setBroken(true)} />;
}

/** Visitors write in any language: read aloud and set in the right one whatever the page's language is. */
const langOf = (text: string) => (/[\u0600-\u06ff]/.test(text) ? "ar" : undefined);

export default function ReviewCard({ review, clamp, className }: { review: Pick<Review, "rating" | "comment" | "name" | "avatar" | "at"> & Partial<Review>; clamp?: boolean; className?: string }) {
  const t = useTranslations("Reviews");
  const locale = useLocale();
  const name = review.name ?? t("member");
  return (
    <SurfaceCard className={cn("flex flex-col gap-3", review.mine && "border-primary", className)}>
      <div className="flex items-center gap-3">
        <Avatar name={name} src={review.avatar} />
        <div className="min-w-0 flex-1">
          <p className="truncate font-bold"><bdi lang={langOf(name)}>{name}</bdi></p>
          <p className="text-xs text-muted-foreground">
            <time dateTime={review.at}>{new Date(review.at).toLocaleDateString(dateLocale(locale), { day: "numeric", month: "long", year: "numeric" })}</time>
            {review.edited && ` · ${t("edited")}`}
            {review.mine && ` · ${t("yours")}`}
          </p>
        </div>
        <Stars value={review.rating} className="shrink-0" />
      </div>
      <p dir="auto" lang={langOf(review.comment)} className={cn("whitespace-pre-line break-words text-start text-sm leading-relaxed", clamp && "line-clamp-4")}>{review.comment}</p>
      {review.reply && (
        <div className="rounded-xl border border-border bg-muted p-3 text-sm">
          <p className="font-bold">{t("teamReply")}</p>
          <p dir="auto" lang={langOf(review.reply)} className="whitespace-pre-line text-start leading-relaxed">{review.reply}</p>
        </div>
      )}
    </SurfaceCard>
  );
}
