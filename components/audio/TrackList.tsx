"use client";

import { useTranslations } from "next-intl";

export interface Track {
  name: string;
  duration: string;
  src: string;
}

/** Recordings with the browser's own player, so the keyboard and screen readers work with them. */
export default function TrackList({ tracks }: { tracks: readonly Track[] }) {
  const t = useTranslations("Tranim");
  return (
    <ul className="grid gap-3 sm:grid-cols-2">
      {tracks.map((track) => (
        <li key={track.src} className="space-y-2 rounded-2xl border border-border bg-background/60 p-3">
          <p className="flex items-baseline justify-between gap-3">
            <span lang="ar" dir="rtl" className="min-w-0 break-words font-bold">
              {track.name}
            </span>
            <span className="shrink-0 text-xs tabular-nums text-muted-foreground">{track.duration}</span>
          </p>
          <audio controls preload="none" aria-label={track.name} className="h-11 w-full">
            <source src={track.src} type="audio/mpeg" />
            {t("audioNotSupported")}
          </audio>
        </li>
      ))}
    </ul>
  );
}
