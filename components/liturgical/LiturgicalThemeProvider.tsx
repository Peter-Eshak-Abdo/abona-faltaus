"use client";

// Applies the Coptic liturgical theme to <html data-liturgical="…">. Modes:
//   "auto" (default) — today's occasion in Cairo, recomputed when the tab becomes visible again
//                      (so leaving the app open past midnight still switches);
//   a theme key      — manual preview / preference;
//   "off"            — the classic site colours.
// The inline boot script in <head> applies the same choice before first paint.
import { createContext, useContext, useEffect, useMemo, useSyncExternalStore, type ReactNode } from "react";
import { getLiturgicalDay } from "@/lib/coptic-liturgical-engine";
import { egyptIsoDate, egyptToday } from "@/lib/egypt-date";
import { LITURGICAL_THEME_KEYS, LITURGICAL_THEMES, themeKeyForDay, type LiturgicalThemeKey, type LiturgicalThemeMeta } from "@/lib/liturgical-themes";
import { useStoredState } from "@/lib/use-stored-state";

export type LiturgicalThemeMode = "auto" | "off" | LiturgicalThemeKey;

const MODE_KEY = "liturgical-theme";
const CACHE_KEY = "liturgical-theme-cache";
const VALID = new Set<string>(["auto", "off", ...LITURGICAL_THEME_KEYS]);

const parseMode = (raw: string): LiturgicalThemeMode => {
  // Stored as a plain string (the boot script reads it raw); tolerate legacy JSON quoting.
  const v = raw.replace(/^"|"$/g, "");
  return (VALID.has(v) ? v : "auto") as LiturgicalThemeMode;
};

interface Ctx {
  mode: LiturgicalThemeMode;
  setMode: (mode: LiturgicalThemeMode) => void;
  /** Theme in effect (null when "off"). */
  active: LiturgicalThemeMeta | null;
  /** Today's occasion, whatever the mode (null during server render / hydration). */
  today: LiturgicalThemeMeta | null;
  todayName: string;
  todayNameEn: string;
}

const LiturgicalThemeContext = createContext<Ctx | null>(null);

type Today = { key: LiturgicalThemeKey; name: string; nameEn: string; date: string };

// "Today" is an external store keyed by Cairo's date: stable snapshot per day (useSyncExternalStore
// requires it), null on the server so the static HTML never embeds a build-time day (no hydration
// mismatch), refreshed when the tab becomes visible again (open past midnight).
let todayCache: Today | null = null;
function todaySnapshot(): Today {
  const date = egyptIsoDate();
  if (todayCache?.date !== date) {
    const day = getLiturgicalDay(egyptToday());
    todayCache = { key: themeKeyForDay(day), name: day.nameAr, nameEn: day.nameEn, date };
  }
  return todayCache;
}
function subscribeToday(onChange: () => void) {
  document.addEventListener("visibilitychange", onChange);
  return () => document.removeEventListener("visibilitychange", onChange);
}
const noToday = () => null;

export function LiturgicalThemeProvider({ children }: { children: ReactNode }) {
  const [mode, setMode] = useStoredState<LiturgicalThemeMode>(MODE_KEY, "auto", { parse: parseMode, serialize: (m) => m });
  const today = useSyncExternalStore(subscribeToday, todaySnapshot, noToday);

  const activeKey: LiturgicalThemeKey | null = mode === "off" ? null : mode === "auto" ? (today?.key ?? null) : mode;

  useEffect(() => {
    if (!today) return; // hydration pass: the boot script already applied the right theme
    const root = document.documentElement;
    if (activeKey) root.setAttribute("data-liturgical", activeKey);
    else root.removeAttribute("data-liturgical");
    try {
      localStorage.setItem(CACHE_KEY, JSON.stringify({ date: today.date, key: today.key }));
    } catch {
      // storage unavailable: the boot script falls back to its built-in table
    }
    // Browser UI colour follows the theme background.
    const bg = getComputedStyle(root).getPropertyValue("--background").trim();
    if (bg) document.querySelectorAll<HTMLMetaElement>('meta[name="theme-color"]').forEach((m) => (m.content = bg));
  }, [activeKey, today]);

  const value = useMemo<Ctx>(
    () => ({
      mode,
      setMode,
      active: activeKey ? LITURGICAL_THEMES[activeKey] : null,
      today: today ? LITURGICAL_THEMES[today.key] : null,
      todayName: today?.name ?? "",
      todayNameEn: today?.nameEn ?? "",
    }),
    [mode, setMode, activeKey, today],
  );

  return <LiturgicalThemeContext.Provider value={value}>{children}</LiturgicalThemeContext.Provider>;
}

export function useLiturgicalTheme(): Ctx {
  const ctx = useContext(LiturgicalThemeContext);
  if (!ctx) throw new Error("useLiturgicalTheme must be used inside <LiturgicalThemeProvider>");
  return ctx;
}
