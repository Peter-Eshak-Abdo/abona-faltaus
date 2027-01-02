"use client";

import { useTranslations } from "next-intl";
import { useTheme } from "next-themes";
import { BookOpen, Monitor, Moon, Sparkles, Sun } from "lucide-react";
import PillTabs from "@/components/shell/PillTabs";
import { SettingRow, SwitchRow } from "@/components/settings/rows";
import { COPTIC_SCALES } from "@/lib/preferences";
import { clampScaleIndex, FONT_SCALES, LEADINGS } from "@/lib/reading-comfort";
import { usePreferences } from "@/lib/use-preferences";
import { useIsClient } from "@/lib/use-stored-state";

/** Light, dark, gold, or whatever the device uses. */
export function ThemeModeTabs() {
  const t = useTranslations("Settings");
  const { theme, setTheme } = useTheme();
  const isClient = useIsClient(); // the stored choice is unknown on the server
  return (
    <PillTabs
      stretch
      className="[&_button]:px-1 sm:[&_button]:px-2"
      label={t("chooseTheme")}
      value={isClient ? (theme ?? "system") : "system"}
      onChange={setTheme}
      options={[
        { value: "system", label: t("themeSystem"), icon: <Monitor aria-hidden className="hidden sm:block" /> },
        { value: "light", label: t("themeLight"), icon: <Sun aria-hidden className="hidden sm:block" /> },
        { value: "dark", label: t("themeDark"), icon: <Moon aria-hidden className="hidden sm:block" /> },
        { value: "parchment", label: t("themeParchment"), icon: <BookOpen aria-hidden className="hidden sm:block" /> },
        { value: "gold", label: t("themeGold"), icon: <Sparkles aria-hidden className="hidden sm:block" /> },
      ]}
    />
  );
}

/** The verse on which size and spacing are tried: the first words of the Lord's Prayer. */
export function ReadingPreview() {
  const t = useTranslations("Prefs");
  return (
    <figure className="space-y-2 rounded-2xl bg-muted p-4 text-center" data-testid="reading-preview">
      <figcaption className="text-xs font-bold text-muted-foreground">{t("preview")}</figcaption>
      <blockquote className="space-y-2">
        <p lang="ar" dir="rtl" className="text-lg font-medium">
          أَبَانَا الَّذِي فِي السَّمَوَاتِ، لِيَتَقَدَّسِ اسْمُكَ.
        </p>
        <p lang="cop" dir="ltr" className="font-coptic text-lg">
          Ϫⲉ ⲡⲉⲛⲓⲱⲧ ⲉⲧϧⲉⲛ ⲛⲓⲫⲏⲟⲩⲓ̀: ⲙⲁⲣⲉϥⲧⲟⲩⲃⲟ ⲛ̀ϫⲉ ⲡⲉⲕⲣⲁⲛ.
        </p>
      </blockquote>
    </figure>
  );
}

export function FontSizeRow() {
  const t = useTranslations("Prefs");
  const { scale, setScale } = usePreferences();
  const percent = `${Math.round(FONT_SCALES[scale] * 100)}%`;
  return (
    <SettingRow wide label={t("fontSize")} hint={t("fontSizeHint")}>
      <div className="flex items-center gap-3">
        <span aria-hidden className="text-sm font-bold">
          {t("letter")}
        </span>
        <input
          type="range"
          min={0}
          max={FONT_SCALES.length - 1}
          step={1}
          value={scale}
          onChange={(e) => setScale(clampScaleIndex(Number(e.target.value)))}
          aria-label={t("fontSize")}
          aria-valuetext={percent}
          className="h-11 min-w-0 flex-1 cursor-pointer accent-primary"
        />
        <span aria-hidden className="text-2xl font-bold">
          {t("letter")}
        </span>
        <output className="w-14 text-center text-sm font-bold tabular-nums text-primary-readable" dir="ltr">
          {percent}
        </output>
      </div>
    </SettingRow>
  );
}

export function LineSpacingRow() {
  const t = useTranslations("Prefs");
  const { leading, setLeading } = usePreferences();
  return (
    <SettingRow wide label={t("lineSpacing")}>
      <PillTabs stretch label={t("lineSpacing")} value={leading} onChange={setLeading} options={LEADINGS.map((value) => ({ value, label: t(`leading.${value}`) }))} />
    </SettingRow>
  );
}

export function CopticSizeRow() {
  const t = useTranslations("Prefs");
  const { copticScale, setCopticScale } = usePreferences();
  return (
    <SettingRow wide label={t("copticSize")} hint={t("copticSizeHint")}>
      <PillTabs
        stretch
        label={t("copticSize")}
        value={String(copticScale)}
        onChange={(v) => setCopticScale(Number(v))}
        options={COPTIC_SCALES.map((v) => ({ value: String(v), label: <span dir="ltr">{Math.round(v * 100)}%</span> }))}
      />
    </SettingRow>
  );
}

export function MotionRow() {
  const t = useTranslations("Customize");
  const { motionLevel, setMotionLevel } = usePreferences();
  return (
    <SettingRow wide label={t("motion")} hint={t("motionHint")}>
      <PillTabs stretch label={t("motion")} value={motionLevel} onChange={setMotionLevel} options={(["full", "calm", "none"] as const).map((value) => ({ value, label: t(`motions.${value}`) }))} />
    </SettingRow>
  );
}

/** High contrast and the plain reading background. */
export function ComfortSwitches() {
  const t = useTranslations("Prefs");
  const p = usePreferences();
  return (
    <>
      <SwitchRow label={t("readingMode")} hint={t("readingModeHint")} checked={p.readingMode} onChange={p.setReadingMode} />
      <SwitchRow label={t("highContrast")} hint={t("highContrastHint")} checked={p.contrast} onChange={p.setContrast} />
    </>
  );
}
