"use client";

import { useTranslations } from "next-intl";
import { Accessibility, Bell, HardDriveDownload, Info, Languages, Paintbrush, Palette, UserRound, Volume2 } from "lucide-react";
import InfoLinkCards from "@/components/info/InfoLinkCards";
import LiturgicalThemePicker from "@/components/liturgical/LiturgicalThemePicker";
import AccountSettings from "@/components/settings/AccountSettings";
import AudioSettings from "@/components/settings/AudioSettings";
import LanguageSettings from "@/components/settings/LanguageSettings";
import NotificationSettings from "@/components/settings/NotificationSettings";
import OfflineSettings from "@/components/settings/OfflineSettings";
import { ComfortSwitches, FontSizeRow, LineSpacingRow, MotionRow, ReadingPreview, ThemeModeTabs } from "@/components/settings/ReadingPreferences";
import { SettingRow, SettingsSection, SwitchRow } from "@/components/settings/rows";
import PageHeader from "@/components/shell/PageHeader";
import { PageShell } from "@/components/shell/PageShell";
import { Button } from "@/components/ui/button";
import { Link } from "@/i18n/navigation";
import { usePreferences } from "@/lib/use-preferences";
import { APP_VERSION } from "@/lib/version";

const SECTIONS = [
  { id: "appearance", Icon: Palette },
  { id: "language", Icon: Languages },
  { id: "reading", Icon: Accessibility },
  { id: "audio", Icon: Volume2 },
  { id: "notifications", Icon: Bell },
  { id: "offline", Icon: HardDriveDownload },
  { id: "account", Icon: UserRound },
] as const;

export default function SettingsPage() {
  const t = useTranslations("Settings");
  const tp = useTranslations("Prefs");
  const { keepAwake, setKeepAwake } = usePreferences();
  const section = (id: (typeof SECTIONS)[number]["id"], children: React.ReactNode) => {
    const { Icon } = SECTIONS.find((s) => s.id === id)!;
    return (
      <SettingsSection id={id} icon={<Icon />} title={tp(`sections.${id}.title`)} hint={tp(`sections.${id}.hint`)}>
        {children}
      </SettingsSection>
    );
  };

  return (
    <>
      <PageHeader width="md" title={t("title")} subtitle={t("subtitle")}>
        <nav aria-label={tp("sectionsNav")} className="scrollbar-none flex gap-2 overflow-x-auto">
          {SECTIONS.map(({ id, Icon }) => (
            <a key={id} href={`#${id}`} className="flex min-h-11 shrink-0 items-center gap-2 rounded-full bg-muted px-4 text-sm font-bold transition-colors hover:bg-primary/15">
              <Icon aria-hidden className="size-4 text-primary-readable" /> {tp(`sections.${id}.short`)}
            </a>
          ))}
        </nav>
      </PageHeader>
      <PageShell width="md" className="space-y-4">
        {section(
          "appearance",
          <>
            <SettingRow wide label={t("chooseTheme")}>
              <ThemeModeTabs />
            </SettingRow>
            <SettingRow label={tp("customizeTitle")} hint={tp("customizeHint")}>
              <Button asChild variant="outline" className="min-h-11">
                <Link href="/customize">
                  <Paintbrush aria-hidden /> {tp("customizeOpen")}
                </Link>
              </Button>
            </SettingRow>
            <div className="pt-4">
              <LiturgicalThemePicker />
            </div>
          </>,
        )}
        {section("language", <LanguageSettings />)}
        {section(
          "reading",
          <>
            <div className="pb-4">
              <ReadingPreview />
            </div>
            <FontSizeRow />
            <LineSpacingRow />
            <MotionRow />
            <ComfortSwitches />
            <SwitchRow label={tp("keepAwake")} hint={tp("keepAwakeHint")} checked={keepAwake} onChange={setKeepAwake} />
          </>,
        )}
        {section("audio", <AudioSettings />)}
        {section("notifications", <NotificationSettings />)}
        {section("offline", <OfflineSettings />)}
        {section("account", <AccountSettings />)}
        <section aria-labelledby="info-title" className="pt-2">
          <h2 id="info-title" className="font-heading mb-3 flex items-center gap-2 text-lg font-bold">
            <Info aria-hidden className="size-5 text-primary-readable" /> {tp("infoTitle")}
          </h2>
          <InfoLinkCards />
          <p className="mt-4 text-center text-sm text-muted-foreground">
            {tp("version")} <bdi>{APP_VERSION}</bdi>
          </p>
        </section>
      </PageShell>
    </>
  );
}
