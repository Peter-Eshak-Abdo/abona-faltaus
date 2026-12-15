"use client";

import { useMemo } from "react";
import { useTranslations } from "next-intl";
import { Check, Download } from "lucide-react";
import { SettingRow } from "@/components/settings/rows";
import { Button } from "@/components/ui/button";
import { askToInstall, useInstallPrompt } from "@/lib/install-prompt";
import { currentPlatform } from "@/lib/platform";
import { useIsClient } from "@/lib/use-stored-state";

/** Installs the app where the browser offers it; elsewhere, the steps for this device. */
export default function InstallApp() {
  const t = useTranslations("Prefs.install");
  const tInstall = useTranslations("Install");
  const isClient = useIsClient();
  const prompt = useInstallPrompt();
  const platform = useMemo(() => (isClient ? currentPlatform() : null), [isClient]);
  const installed = !!platform?.standalone;
  const steps = !platform || installed || prompt ? [] : platform.ios ? [tInstall("iosStep1"), tInstall("iosStep2"), tInstall("iosStep3")] : platform.android ? [t("android1"), t("android2")] : [t("desktop1"), t("desktop2")];

  return (
    <SettingRow wide label={t("title")} hint={t("hint")}>
      {installed ? (
        <p className="flex items-center gap-2 font-bold text-success">
          <Check aria-hidden className="size-5" /> {t("installed")}
        </p>
      ) : prompt ? (
        <Button type="button" onClick={() => void askToInstall()}>
          <Download aria-hidden /> {tInstall("install")}
        </Button>
      ) : (
        <ol className="list-decimal space-y-1 ps-6 text-sm leading-relaxed marker:font-bold marker:text-primary">
          {steps.map((s) => (
            <li key={s}>{s}</li>
          ))}
        </ol>
      )}
    </SettingRow>
  );
}
