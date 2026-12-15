"use client";

import { useLocale, useTranslations } from "next-intl";
import { useTheme } from "next-themes";
import { CalendarSync, Check, Palette } from "lucide-react";
import { LITURGICAL_THEME_KEYS, LITURGICAL_THEMES, type LiturgicalThemeMeta } from "@/lib/liturgical-themes";
import { useIsClient } from "@/lib/use-stored-state";
import { cn } from "@/lib/utils";
import { useLiturgicalTheme, type LiturgicalThemeMode } from "./LiturgicalThemeProvider";

const GROUPS = ["annual", "feasts", "fasts", "pascha", "joyful"] as const;

/** Auto (follows the Coptic calendar), a fixed occasion, or the classic colours, each with its own colours beside it. */
export default function LiturgicalThemePicker() {
  const { mode, setMode, today } = useLiturgicalTheme();
  const { resolvedTheme } = useTheme();
  const dark = useIsClient() && resolvedTheme !== "light";
  const t = useTranslations("ThemePicker");
  const ar = useLocale() === "ar";
  const nameOf = (k: { nameAr: string; nameEn: string }) => (ar ? k.nameAr : k.nameEn);

  const choice = (value: LiturgicalThemeMode, name: React.ReactNode, swatch: React.ReactNode) => (
    <label
      key={value}
      className="flex min-h-12 cursor-pointer items-center gap-2 rounded-xl border border-border p-2 text-sm font-bold leading-snug transition-colors hover:bg-muted has-[:checked]:border-primary has-[:checked]:bg-primary/10 has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-ring"
    >
      <input type="radio" name="liturgical-theme" value={value} checked={mode === value} onChange={() => setMode(value)} className="peer sr-only" />
      {swatch}
      <span className="min-w-0 flex-1">{name}</span>
      <Check aria-hidden className="hidden size-4 shrink-0 text-primary-readable peer-checked:block" />
    </label>
  );
  /** The theme's own page, card, main and accent colours: data, so they are written as they are. */
  const swatch = (theme: LiturgicalThemeMeta) => {
    const c = theme[dark ? "dark" : "light"];
    return (
      <span aria-hidden className="flex h-8 w-11 shrink-0 overflow-hidden rounded-lg border border-border" style={{ backgroundColor: c.bg }}>
        <span className="m-auto flex gap-0.5">
          <span className="h-5 w-3 rounded-sm" style={{ backgroundColor: c.primary }} />
          <span className="h-5 w-3 rounded-sm" style={{ backgroundColor: c.accent }} />
        </span>
      </span>
    );
  };
  const icon = (Icon: typeof Palette) => (
    <span aria-hidden className="grid h-8 w-11 shrink-0 place-items-center rounded-lg bg-muted text-primary-readable">
      <Icon className="size-4" />
    </span>
  );

  return (
    <fieldset className="space-y-4" id="settings-liturgical-theme">
      <legend className="font-bold">{t("label")}</legend>
      <p className="!mt-0 text-sm leading-relaxed text-muted-foreground">{t("hint")}</p>
      <div className="grid gap-2 sm:grid-cols-2">
        {choice(
          "auto",
          <>
            {t("auto")}
            {today && <span className="block text-xs font-medium text-muted-foreground">{t("today", { name: nameOf(today) })}</span>}
          </>,
          today ? swatch(today) : icon(CalendarSync),
        )}
        {choice("off", t("classic"), icon(Palette))}
      </div>
      {GROUPS.map((group) => (
        <div key={group} role="group" aria-label={t(`groups.${group}`)}>
          <p className="mb-2 text-xs font-bold text-muted-foreground">{t(`groups.${group}`)}</p>
          <div className={cn("grid grid-cols-2 gap-2 lg:grid-cols-3")}>{LITURGICAL_THEME_KEYS.filter((k) => LITURGICAL_THEMES[k].group === group).map((k) => choice(k, nameOf(LITURGICAL_THEMES[k]), swatch(LITURGICAL_THEMES[k])))}</div>
        </div>
      ))}
    </fieldset>
  );
}
