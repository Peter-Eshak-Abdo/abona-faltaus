"use client";

import { useLocale, useTranslations } from "next-intl";
import { errorCopy } from "@/lib/errors/error-catalog";
import { Square, Volume2 } from "lucide-react";
import { SettingRow, SwitchRow } from "@/components/settings/rows";
import PillTabs from "@/components/shell/PillTabs";
import { Button } from "@/components/ui/button";
import { setSpeed, speak, stop } from "@/lib/audio/tts-player";
import { useTts } from "@/lib/audio/use-tts";
import { TTS_SPEEDS, TTS_VOICES, type TtsVoice } from "@/lib/tts/text";
import { usePreferences } from "@/lib/use-preferences";
import { useStoredState } from "@/lib/use-stored-state";

const KEY = "settings:test";
const SAMPLE = "اَلرَّبُّ رَاعِيَّ فَلاَ يُعْوِزُنِي شَيْءٌ. فِي مَرَاعٍ خُضْرٍ يُرْبِضُنِي.";
const raw = { parse: (v: string) => (TTS_VOICES.find((x) => x === v) ?? TTS_VOICES[0]) as TtsVoice, serialize: (v: TtsVoice) => v };

export default function AudioSettings() {
  const t = useTranslations("Prefs");
  const tAudio = useTranslations("Audio");
  const locale = useLocale();
  const tts = useTts();
  const { autoNext, setAutoNext } = usePreferences();
  const [voice, setVoice] = useStoredState<TtsVoice>("tts_voice", TTS_VOICES[0], raw);
  const mine = tts.key === KEY;
  const active = mine && (tts.status === "playing" || tts.status === "loading" || tts.status === "paused");
  const message = !mine
    ? ""
    : tts.status === "error"
      ? errorCopy(tts.error === "offline" ? "network.offline" : tts.error === "blocked" ? "audio.blocked" : "audio.tts", locale).title
      : tts.status === "loading"
        ? tAudio("loading")
        : tts.status === "playing" && tts.deviceVoice
          ? tAudio("deviceVoice")
          : "";

  return (
    <>
      <SettingRow wide label={t("voice")} hint={t("voiceHint")}>
        <PillTabs stretch label={t("voice")} value={voice} onChange={setVoice} options={TTS_VOICES.map((v) => ({ value: v, label: t(v.includes("Salma") ? "voiceFemale" : "voiceMale") }))} />
      </SettingRow>
      <SettingRow wide label={tAudio("speed")}>
        <PillTabs stretch className="[&_button]:px-1" label={tAudio("speed")} value={String(tts.speed)} onChange={(v) => setSpeed(Number(v))} options={TTS_SPEEDS.map((v) => ({ value: String(v), label: <span dir="ltr">{v}×</span> }))} />
      </SettingRow>
      <SettingRow label={t("testVoice")} hint={message || t("testVoiceHint")}>
        <Button type="button" variant="outline" onClick={() => (active ? stop() : speak(SAMPLE, { key: KEY, voice }))}>
          {active ? <Square aria-hidden /> : <Volume2 aria-hidden />} {active ? tAudio("stop") : t("testVoiceButton")}
        </Button>
      </SettingRow>
      <SwitchRow label={t("autoNext")} hint={t("autoNextHint")} checked={autoNext} onChange={setAutoNext} />
    </>
  );
}
