"use client";

import { useState, type ReactNode } from "react";
import dynamic from "next/dynamic";
import { useTranslations } from "next-intl";
import { useTheme } from "next-themes";
import { BookOpenText, ChevronsDownUp, Eye, EyeOff, LayoutGrid, LayoutList, Palette, PanelBottom, Pin, RotateCcw, Sparkles, SwatchBook, Users, X } from "lucide-react";
import type { SortableItem } from "@/components/customize/SortableList";
import { ComfortSwitches, FontSizeRow, LineSpacingRow, MotionRow, ReadingPreview, ThemeModeTabs } from "@/components/settings/ReadingPreferences";
import { SettingRow, SettingsSection, SwitchRow } from "@/components/settings/rows";
import PageHeader from "@/components/shell/PageHeader";
import PageHelp from "@/components/shell/PageHelp";
import { PageShell, SurfaceCard } from "@/components/shell/PageShell";
import PillTabs from "@/components/shell/PillTabs";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import {
  ALL_RESET_KEYS, DENSITIES, FONTS, HOME_BLOCKS, ICON_SIZES, ICON_STYLES, MAX_PINS, moveItem, packArrangement, packLooks, PROFILES, RESET_KEYS, sectionByCode, THEMES, toggleItem,
  type HomeBlock, type ResetPart, type SectionLook, type Theme,
} from "@/lib/layout-prefs";
import { FONT_SCALES, LEADINGS } from "@/lib/reading-comfort";
import { SITE_SECTIONS } from "@/lib/site-sections";
import { toast } from "@/lib/toast";
import { useLayout } from "@/lib/use-layout";
import { usePreferences } from "@/lib/use-preferences";
import { cn } from "@/lib/utils";

const SortableList = dynamic(() => import("@/components/customize/SortableList"), { ssr: false, loading: () => <Skeleton className="h-64 w-full rounded-xl" /> });

const icon = "grid size-11 shrink-0 place-items-center rounded-full hover:bg-muted aria-pressed:text-primary-readable";
type Tab = ResetPart;
const PROFILE_ICONS = { reading: BookOpenText, servant: Users, full: LayoutGrid } as const;

/** Writes stored values (null = back to the default) and tells every open component, and next-themes, about them. */
function writeAll(values: Record<string, string | null>) {
  for (const [key, newValue] of Object.entries(values)) {
    try {
      const oldValue = localStorage.getItem(key);
      if (oldValue === newValue) continue;
      if (newValue === null) localStorage.removeItem(key);
      else localStorage.setItem(key, newValue);
      window.dispatchEvent(new StorageEvent("storage", { key, oldValue, newValue, storageArea: localStorage }));
    } catch {
      // storage blocked: nothing can be kept
    }
  }
}
const readAll = (keys: readonly string[]) => Object.fromEntries(keys.map((k) => [k, localStorage.getItem(k)]));

function Chips<T extends string>({ label, value, options, onChange }: { label: string; value: T; options: ReadonlyArray<{ value: T; label: ReactNode }>; onChange: (v: T) => void }) {
  return (
    <SettingRow wide label={label}>
      <PillTabs stretch label={label} value={value} onChange={onChange} options={options} className="[&_button]:px-2" />
    </SettingRow>
  );
}

export default function CustomizePage() {
  const t = useTranslations("Customize");
  const tHome = useTranslations("Home");
  const tPrefs = useTranslations("Prefs");
  const tSettings = useTranslations("Settings");
  const layout = useLayout();
  const prefs = usePreferences();
  const { setTheme } = useTheme();
  const [tab, setTab] = useState<Tab>("home");
  const [section, setSection] = useState("b");
  const { sections, home, pins } = layout;

  /** Every large change can be taken back: a wrong tap must not cost an arrangement. */
  const change = (values: Record<string, string | null>, message: string) => {
    const before = readAll(Object.keys(values));
    writeAll(values);
    if ("theme" in values) setTheme(values.theme ?? "system");
    toast.success(message, {
      action: {
        label: t("undo"),
        onClick: () => {
          writeAll(before);
          if ("theme" in before) setTheme(before.theme ?? "system");
        },
      },
    });
  };
  const reset = (part: ResetPart) => change(Object.fromEntries(RESET_KEYS[part].map((k) => [k, null])), t("resetDone"));
  const resetAll = () => change(Object.fromEntries(ALL_RESET_KEYS.map((k) => [k, null])), t("resetDone"));
  const applyProfile = (name: keyof typeof PROFILES) =>
    change(
      Object.fromEntries(
        ALL_RESET_KEYS.map((k) => {
          const value = PROFILES[name][k];
          return [k, value === undefined ? null : k === "theme" ? String(value) : JSON.stringify(value)];
        }),
      ),
      t("profileDone", { name: t(`profiles.${name}`) }),
    );

  const resetButton = (part: ResetPart) => (
    <Button type="button" variant="ghost" className="min-h-11" onClick={() => reset(part)}>
      <RotateCcw aria-hidden /> {t("resetPart")}
    </Button>
  );
  const sectionLabel = (code: string) => tHome(`sections.${sectionByCode(code)!.key}`);
  const sectionIcon = (code: string) => {
    const Icon = sectionByCode(code)!.icon;
    return <Icon aria-hidden />;
  };

  const blockRows: SortableItem[] = [...home.shown].map((code) => {
    const name = tHome(`blocks.${HOME_BLOCKS[code as HomeBlock]}`);
    const folded = home.folded.includes(code);
    return {
      id: code,
      label: name,
      children: (
        <>
          <button type="button" className={icon} aria-pressed={folded} aria-label={t("fold", { name })} title={t("fold", { name })} onClick={() => layout.setHome(packArrangement({ ...home, folded: folded ? home.folded.replace(code, "") : home.folded + code }))}>
            <ChevronsDownUp aria-hidden className="size-4" />
          </button>
          <button type="button" className={icon} aria-label={t("hide", { name })} title={t("hide", { name })} onClick={() => layout.setHome(packArrangement(toggleItem(home, code)))}>
            <Eye aria-hidden className="size-4" />
          </button>
        </>
      ),
    };
  });
  const sectionRows: SortableItem[] = [...sections.shown].map((code) => ({
    id: code,
    label: sectionLabel(code),
    icon: sectionIcon(code),
    children: (
      <button type="button" className={icon} aria-label={t("hide", { name: sectionLabel(code) })} onClick={() => layout.setSections(packArrangement(toggleItem(sections, code)))}>
        <Eye aria-hidden className="size-4" />
      </button>
    ),
  }));
  const hiddenChips = (codes: string, name: (code: string) => string, show: (code: string) => void) =>
    codes && (
      <div className="mt-4">
        <p className="mb-2 text-sm font-bold text-muted-foreground">{t("hidden")}</p>
        <ul className="flex flex-wrap gap-2">
          {[...codes].map((code) => (
            <li key={code}>
              <button type="button" onClick={() => show(code)} aria-label={t("show", { name: name(code) })} className="flex min-h-11 items-center gap-2 rounded-full border border-dashed border-border px-4 text-sm font-bold hover:bg-muted">
                <EyeOff aria-hidden className="size-4" /> {name(code)}
              </button>
            </li>
          ))}
        </ul>
      </div>
    );

  const look = layout.looks[section] ?? {};
  const setLook = (part: Partial<SectionLook>) => layout.setLooks(packLooks({ ...layout.looks, [section]: { ...look, ...part } }));
  const SAME = "same";
  const own = <K extends keyof SectionLook>(key: K) => (look[key] === undefined ? SAME : String(look[key]));

  return (
    <>
      <PageHeader width="md" title={t("title")} subtitle={t("subtitle")} />
      <PageShell width="md" className="space-y-4">
        <PageHelp id="customize" steps={[t("help1"), t("help2"), t("help3"), t("help4")]} />

        <SurfaceCard role="region" aria-labelledby="profiles-title">
          <h2 id="profiles-title" className="font-heading mb-3 flex items-center gap-2 text-lg font-bold">
            <Sparkles aria-hidden className="size-5 text-primary-readable" /> {t("profilesTitle")}
          </h2>
          <ul className="grid gap-2 sm:grid-cols-3">
            {(Object.keys(PROFILES) as (keyof typeof PROFILES)[]).map((name) => {
              const Icon = PROFILE_ICONS[name];
              return (
                <li key={name}>
                  <button type="button" onClick={() => applyProfile(name)} className="flex size-full items-center gap-3 rounded-xl border border-border p-3 text-start hover:bg-muted sm:flex-col sm:text-center">
                    <span aria-hidden className="grid size-11 shrink-0 place-items-center rounded-xl bg-primary/10 text-primary-readable">
                      <Icon className="size-5" />
                    </span>
                    <span>
                      <span className="block font-bold">{t(`profiles.${name}`)}</span>
                      <span className="block text-xs leading-relaxed text-muted-foreground">{t(`profileHints.${name}`)}</span>
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        </SurfaceCard>

        <PillTabs<Tab>
          stretch
          label={t("tabs")}
          value={tab}
          onChange={setTab}
          className="[&_button]:px-2"
          options={[
            { value: "home", label: t("tab.home"), icon: <LayoutList aria-hidden className="hidden sm:block" /> },
            { value: "shortcuts", label: t("tab.shortcuts"), icon: <PanelBottom aria-hidden className="hidden sm:block" /> },
            { value: "look", label: t("tab.look"), icon: <Palette aria-hidden className="hidden sm:block" /> },
            { value: "sections", label: t("tab.sections"), icon: <SwatchBook aria-hidden className="hidden sm:block" /> },
          ]}
        />

        {tab === "home" && (
          <>
            <SettingsSection id="home-blocks" icon={<LayoutList />} title={t("blocksTitle")} hint={t("blocksHint")}>
              <div>
                <SortableList label={t("blocksTitle")} items={blockRows} onMove={(id, to) => layout.setHome(packArrangement({ ...home, shown: moveItem(home.shown, id, to) }))} />
                {hiddenChips(home.hidden, (c) => tHome(`blocks.${HOME_BLOCKS[c as HomeBlock]}`), (c) => layout.setHome(packArrangement(toggleItem(home, c))))}
              </div>
            </SettingsSection>
            <SettingsSection id="home-sections" icon={<LayoutGrid />} title={t("iconsTitle")} hint={t("iconsHint")}>
              <div>
                <SortableList label={t("iconsTitle")} items={sectionRows} onMove={(id, to) => layout.setSections(packArrangement({ ...sections, shown: moveItem(sections.shown, id, to) }))} />
                {hiddenChips(sections.hidden, sectionLabel, (c) => layout.setSections(packArrangement(toggleItem(sections, c))))}
              </div>
            </SettingsSection>
          </>
        )}

        {tab === "shortcuts" && (
          <SettingsSection id="shortcuts" icon={<Pin />} title={t("pinsTitle")} hint={t("pinsHint", { max: MAX_PINS })}>
            <SwitchRow label={t("bar")} hint={t("barHint")} checked={layout.bar} onChange={layout.setBar} />
            <SwitchRow label={t("header")} hint={t("headerHint")} checked={layout.header} onChange={layout.setHeader} />
            <div className="pt-4">
              <SortableList
                label={t("pinsTitle")}
                items={[...pins].map((code) => ({
                  id: code,
                  label: sectionLabel(code),
                  icon: sectionIcon(code),
                  children: (
                    <button type="button" className={icon} aria-label={t("unpin", { name: sectionLabel(code) })} onClick={() => layout.setPins(pins.replace(code, ""))}>
                      <X aria-hidden className="size-4" />
                    </button>
                  ),
                }))}
                onMove={(id, to) => layout.setPins(moveItem(pins, id, to))}
              />
              <p className="mb-2 mt-4 text-sm font-bold text-muted-foreground">{t("addPin")}</p>
              <ul className="flex flex-wrap gap-2">
                {SITE_SECTIONS.filter((s) => !pins.includes(s.code)).map((s) => (
                  <li key={s.code}>
                    <button
                      type="button"
                      disabled={pins.length >= MAX_PINS}
                      aria-label={t("pin", { name: tHome(`sections.${s.key}`) })}
                      onClick={() => {
                        layout.setPins(pins + s.code);
                        if (!layout.bar && !layout.header) layout.setBar(true);
                      }}
                      className="flex min-h-11 items-center gap-2 rounded-full border border-border px-4 text-sm font-bold hover:bg-muted disabled:opacity-50"
                    >
                      <s.icon aria-hidden className="size-4 text-primary-readable" /> {tHome(`sections.${s.key}`)}
                    </button>
                  </li>
                ))}
              </ul>
              {pins.length >= MAX_PINS && <p className="mt-2 text-sm text-muted-foreground">{t("pinsFull", { max: MAX_PINS })}</p>}
            </div>
          </SettingsSection>
        )}

        {tab === "look" && (
          <SettingsSection id="look" icon={<Palette />} title={t("lookTitle")} hint={t("lookHint")}>
            <div className="pb-4">
              <ReadingPreview />
            </div>
            <SettingRow wide label={tSettings("chooseTheme")}>
              <ThemeModeTabs />
            </SettingRow>
            <Chips label={t("font")} value={prefs.font} onChange={prefs.setFont} options={FONTS.map((value) => ({ value, label: t(`fonts.${value}`) }))} />
            <FontSizeRow />
            <LineSpacingRow />
            <Chips label={t("density")} value={prefs.density} onChange={prefs.setDensity} options={DENSITIES.map((value) => ({ value, label: t(`densities.${value}`) }))} />
            <Chips label={t("iconStyle")} value={prefs.icons} onChange={prefs.setIcons} options={ICON_STYLES.map((value) => ({ value, label: t(`iconStyles.${value}`) }))} />
            <Chips label={t("iconSize")} value={prefs.iconSize} onChange={prefs.setIconSize} options={ICON_SIZES.map((value) => ({ value, label: t(`iconSizes.${value}`) }))} />
            <MotionRow />
            <ComfortSwitches />
          </SettingsSection>
        )}

        {tab === "sections" && (
          <SettingsSection id="section-look" icon={<SwatchBook />} title={t("sectionsTitle")} hint={t("sectionsHint")}>
            <div className="pb-4">
              <label className="text-sm font-bold">
                {t("chooseSection")}
                <select value={section} onChange={(e) => setSection(e.target.value)} className="mt-1 min-h-11 w-full rounded-xl border border-input bg-background px-3 text-base">
                  {SITE_SECTIONS.map((s) => (
                    <option key={s.code} value={s.code}>
                      {tHome(`sections.${s.key}`)}
                      {layout.looks[s.code] ? " •" : ""}
                    </option>
                  ))}
                </select>
              </label>
            </div>
            <Chips
              label={tSettings("chooseTheme")}
              value={own("theme")}
              onChange={(v) => setLook({ theme: v === SAME ? undefined : (v as SectionLook["theme"]) })}
              options={[SAME, ...THEMES.filter((x): x is Exclude<Theme, "system"> => x !== "system")].map((value) => ({ value, label: value === SAME ? t("same") : tSettings(`theme${value[0].toUpperCase()}${value.slice(1)}`) }))}
            />
            <Chips label={t("font")} value={own("font")} onChange={(v) => setLook({ font: v === SAME ? undefined : (v as SectionLook["font"]) })} options={[SAME, ...FONTS].map((value) => ({ value, label: value === SAME ? t("same") : t(`fonts.${value}`) }))} />
            <Chips label={tPrefs("fontSize")} value={own("scale")} onChange={(v) => setLook({ scale: v === SAME ? undefined : Number(v) })} options={[SAME, ...FONT_SCALES.map((_, i) => String(i))].map((value) => ({ value, label: value === SAME ? t("same") : <span dir="ltr">{Math.round(FONT_SCALES[Number(value)] * 100)}%</span> }))} />
            <Chips label={tPrefs("lineSpacing")} value={own("leading")} onChange={(v) => setLook({ leading: v === SAME ? undefined : (v as SectionLook["leading"]) })} options={[SAME, ...LEADINGS].map((value) => ({ value, label: value === SAME ? t("same") : tPrefs(`leading.${value}`) }))} />
          </SettingsSection>
        )}

        <div className={cn("flex flex-wrap justify-between gap-2")}>
          {resetButton(tab)}
          <Button type="button" variant="outline" className="min-h-11" onClick={resetAll}>
            <RotateCcw aria-hidden /> {t("resetAll")}
          </Button>
        </div>
        <p className="text-center text-sm text-muted-foreground">{t("savedNote")}</p>
      </PageShell>
    </>
  );
}
