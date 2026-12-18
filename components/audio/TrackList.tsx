"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import ActionableErrorCard from "@/components/errors/ActionableErrorCard";

export interface Track {
  name: string;
  duration: string;
  src: string;
}

/** Recordings with the browser's own player, so the keyboard and screen readers work with them. */
export default function TrackList({ tracks }: { tracks: readonly Track[] }) {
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
          <Player track={track} />
        </li>
      ))}
    </ul>
  );
}

function Player({ track }: { track: Track }) {
  const t = useTranslations("Tranim");
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  if (failed)
    return (
      <ActionableErrorCard
        compact
        code={navigator.onLine ? "audio.file" : "network.offline"}
        onRetry={() => {
          setFailed(false);
          setAttempt((n) => n + 1);
        }}
        component="TrackList"
        doing={`play ${track.name}`}
      />
    );
  return (
    // `src` on the element, not a <source>: only then does a missing file fire `error` here.
    <audio key={attempt} controls preload="none" src={track.src} aria-label={track.name} className="h-11 w-full" onError={() => setFailed(true)}>
      {t("audioNotSupported")}
    </audio>
  );
}
