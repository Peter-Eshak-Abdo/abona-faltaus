"use client";

import { LITURGICAL_THEME_KEYS, LITURGICAL_THEMES } from "@/lib/liturgical-themes";
import { useLiturgicalTheme, type LiturgicalThemeMode } from "./LiturgicalThemeProvider";

const GROUP_LABEL: Record<string, string> = {
  feasts: "الأعياد",
  fasts: "الأصوام",
  pascha: "أسبوع الآلام",
  joyful: "الخماسين المقدسة",
  annual: "السنوي",
};

/** Auto (follows the Coptic calendar), a fixed occasion, or the classic colours. */
export default function LiturgicalThemePicker() {
  const { mode, setMode, today } = useLiturgicalTheme();
  const groups = Object.keys(GROUP_LABEL);
  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-center justify-between gap-2">
        <label htmlFor="settings-liturgical-theme" className="font-medium">
          ثيم المناسبة الكنسية
        </label>
        <select
          id="settings-liturgical-theme"
          value={mode}
          onChange={(e) => setMode(e.target.value as LiturgicalThemeMode)}
          className="max-w-[60%] rounded-lg border bg-white p-1 outline-none ring-blue-500 focus:ring-2 dark:bg-zinc-800"
        >
          <option value="auto">تلقائي حسب التقويم القبطي{today ? ` (${today.nameAr})` : ""}</option>
          <option value="off">الألوان الكلاسيكية</option>
          {groups.map((g) => (
            <optgroup key={g} label={GROUP_LABEL[g]}>
              {LITURGICAL_THEME_KEYS.filter((k) => LITURGICAL_THEMES[k].group === g).map((k) => (
                <option key={k} value={k}>
                  {LITURGICAL_THEMES[k].nameAr}
                </option>
              ))}
            </optgroup>
          ))}
        </select>
      </div>
      <p className="text-sm text-muted-foreground">
        يتغير لون التطبيق تلقائياً مع المناسبة الكنسية (بتوقيت القاهرة)، ويعمل مع الوضع الفاتح والداكن.
      </p>
    </div>
  );
}
