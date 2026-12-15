"use client";

import { useLocale, useTranslations } from "next-intl";
import { useSwitchLocale } from "@/components/LanguageSwitcher";
import { CopticSizeRow } from "@/components/settings/ReadingPreferences";
import { SettingRow } from "@/components/settings/rows";
import PillTabs from "@/components/shell/PillTabs";
import { DEFAULT_PREFS, PREFS_KEY, type ReaderPrefs } from "@/components/liturgy-reader/prefs";
import { locales, type AppLocale } from "@/i18n/routing";
import { useStoredState } from "@/lib/use-stored-state";

/** Which columns the Mass and Tasbeha readers show. The reader itself can still mix them freely. */
const SCRIPTS = {
  arabic: { coptic: false, translit: false, arabic: true },
  both: { coptic: true, translit: false, arabic: true },
  all: { coptic: true, translit: true, arabic: true },
} as const;
type Script = keyof typeof SCRIPTS;

export default function LanguageSettings() {
  const t = useTranslations("Prefs");
  const tLang = useTranslations("Language");
  const locale = useLocale() as AppLocale;
  const { switchTo, pending } = useSwitchLocale();
  const [prefs, setPrefs] = useStoredState<ReaderPrefs>(PREFS_KEY, DEFAULT_PREFS);
  const current = (Object.keys(SCRIPTS) as Script[]).find((k) => {
    const s = SCRIPTS[k];
    return s.coptic === prefs?.coptic && s.translit === prefs?.translit && s.arabic === prefs?.arabic;
  });

  return (
    <>
      <SettingRow wide label={tLang("title")} hint={t("languageHint")}>
        <PillTabs
          stretch
          label={tLang("title")}
          className={pending ? "pointer-events-none opacity-60" : undefined}
          value={locale}
          onChange={switchTo}
          options={locales.map((code) => ({ value: code, label: <span lang={code}>{tLang(code)}</span> }))}
        />
      </SettingRow>
      <SettingRow wide label={t("script")} hint={t("scriptHint")}>
        <div role="radiogroup" aria-label={t("script")} className="grid gap-2 sm:grid-cols-3">
          {(Object.keys(SCRIPTS) as Script[]).map((k) => (
            <label
              key={k}
              className="flex min-h-12 cursor-pointer items-center justify-center rounded-xl border border-border p-3 text-center text-sm font-bold transition-colors hover:bg-muted has-[:checked]:border-primary has-[:checked]:bg-primary/10 has-[:checked]:text-primary-readable has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-ring"
            >
              <input type="radio" name="reader-script" value={k} checked={current === k} onChange={() => setPrefs((p) => ({ ...DEFAULT_PREFS, ...p, ...SCRIPTS[k] }))} className="sr-only" />
              {t(`scripts.${k}`)}
            </label>
          ))}
        </div>
      </SettingRow>
      <CopticSizeRow />
    </>
  );
}
