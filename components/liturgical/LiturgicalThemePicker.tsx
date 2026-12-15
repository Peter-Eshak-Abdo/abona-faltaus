"use client";

import { useLocale, useTranslations } from "next-intl";
import { LITURGICAL_THEME_KEYS, LITURGICAL_THEMES } from "@/lib/liturgical-themes";
import { useLiturgicalTheme, type LiturgicalThemeMode } from "./LiturgicalThemeProvider";

const GROUPS = ["feasts", "fasts", "pascha", "joyful", "annual"] as const;

/** Auto (follows the Coptic calendar), a fixed occasion, or the classic colours. */
export default function LiturgicalThemePicker() {
  const { mode, setMode, today } = useLiturgicalTheme();
  const t = useTranslations("ThemePicker");
  const ar = useLocale() === "ar";
  const nameOf = (k: { nameAr: string; nameEn: string }) => (ar ? k.nameAr : k.nameEn);
  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-center justify-between gap-2">
        <label htmlFor="settings-liturgical-theme" className="font-medium">
          {t("label")}
        </label>
        <select
          id="settings-liturgical-theme"
          value={mode}
          onChange={(e) => setMode(e.target.value as LiturgicalThemeMode)}
          className="max-w-[60%] rounded-lg border bg-white p-1 outline-none ring-blue-500 focus:ring-2 dark:bg-zinc-800"
        >
          <option value="auto">{t("auto")}{today ? ` (${nameOf(today)})` : ""}</option>
          <option value="off">{t("classic")}</option>
          {GROUPS.map((g) => (
            <optgroup key={g} label={t(`groups.${g}`)}>
              {LITURGICAL_THEME_KEYS.filter((k) => LITURGICAL_THEMES[k].group === g).map((k) => (
                <option key={k} value={k}>
                  {nameOf(LITURGICAL_THEMES[k])}
                </option>
              ))}
            </optgroup>
          ))}
        </select>
      </div>
      <p className="text-sm text-muted-foreground">
        {t("hint")}
      </p>
    </div>
  );
}
