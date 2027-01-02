"use client";

import { useState } from "react";
import { FileMusic } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import ActionableErrorCard from "@/components/errors/ActionableErrorCard";
import { cleanLangs, TEXT_LANGS, type TextLang } from "@/components/reader/parallel";
import LangPills from "@/components/reader/LangPills";
import { type Hymn, positionAt } from "@/lib/hymns";
import { useStoredState } from "@/lib/use-stored-state";
import Lyrics from "./Lyrics";
import PlayerBar from "./PlayerBar";
import ScoreViewer from "./ScoreViewer";
import { useTiming } from "./store";
import { useHymnAudio } from "./useHymnAudio";

/** A hymn to read and to hear: languages, words that follow the cantor, sheets, player. The same on its page and over a slide. */
export default function HymnView({ hymn }: { hymn: Hymn }) {
  const t = useTranslations("HymnPlayer");
  const locale = useLocale();
  const player = useHymnAudio(hymn.src);
  const timing = useTiming(hymn.id);
  const [stored, setLangs] = useStoredState<TextLang[]>("hymn_langs", []);
  const [columns, setColumns] = useStoredState<boolean>("hymn_columns", true);
  const [sheets, setSheets] = useState(false);
  const langs = cleanLangs(stored, locale === "en" ? ["cop", "en"] : ["ar", "cop", "copAr"]);
  const now = player.time * 1000;
  const started = player.playing || player.time > 0;
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <audio {...player.audio} />
      <div className="flex flex-wrap items-center gap-2 px-2 pb-1">
        <LangPills value={langs} onChange={setLangs} columns={columns} onColumns={setColumns} available={TEXT_LANGS} />
        {hymn.hazat.length > 0 && (
          <button type="button" onClick={() => setSheets(true)} className="flex min-h-11 items-center gap-2 rounded-full border border-border bg-card px-4 text-sm font-bold hover:bg-muted">
            <FileMusic aria-hidden className="size-4 text-primary-readable" /> {t("sheets", { count: hymn.hazat.length })}
          </button>
        )}
      </div>
      {player.failure && (
        <ActionableErrorCard
          compact
          className="my-1 shrink-0"
          key={player.failure}
          code={player.failure}
          hint={player.failure === "network.offline" ? t("youAreOfflineAndThisHymn") : undefined}
          onRetry={player.retry}
          component="hymns"
          doing={`play ${hymn.id}`}
        />
      )}
      <Lyrics key={hymn.id} hymn={hymn} timing={timing} langs={langs} columns={columns} position={started ? positionAt(hymn.rows, timing, now) : null} now={now} onSeek={(s) => player.seek(s, true)} />
      <div className="border-t border-border bg-card px-3 pb-[max(0.5rem,env(safe-area-inset-bottom))]">
        <PlayerBar player={player} seconds={hymn.seconds} />
        {timing && <p className="pt-1 text-center text-xs text-muted-foreground">{t(timing.exact ? "tapHint" : "tapHintAbout")}</p>}
      </div>
      {sheets && <ScoreViewer sheets={hymn.hazat} title={locale === "ar" ? hymn.name.ar : hymn.name.en} onClose={() => setSheets(false)} />}
    </div>
  );
}
