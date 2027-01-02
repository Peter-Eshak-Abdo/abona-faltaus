import { getLocale, getTranslations } from "next-intl/server";
import ContactLinks from "@/components/info/ContactLinks";
import InfoPage, { BulletList } from "@/components/info/InfoPage";
import { ComfortSwitches, FontSizeRow, MotionRow, ReadingPreview, ThemeModeTabs } from "@/components/settings/ReadingPreferences";
import { SettingRow } from "@/components/settings/rows";
import { Button } from "@/components/ui/button";
import { Link } from "@/i18n/navigation";
import docs from "@/lib/info-docs.json";

/** The public accessibility statement (details for developers: ACCESSIBILITY.md), with the main tools ready to use. */
export default async function AccessibilityPage() {
  const t = await getTranslations("Info");
  const doc = docs[(await getLocale()) === "ar" ? "ar" : "en"].accessibility;
  const paragraphs = (list: string[]) => list.map((p) => <p key={p}>{p}</p>);

  return (
    <InfoPage
      title={doc.title}
      intro={doc.intro}
      updated={doc.updated}
      sections={[
        { id: "commitment", title: doc.toc.commitment, body: paragraphs(doc.commitment) },
        {
          id: "settings",
          title: doc.toc.settings,
          body: (
            <>
              <p>{doc.settings}</p>
              <ReadingPreview />
              <div className="divide-y divide-border leading-normal">
                <FontSizeRow />
                <SettingRow wide label={t("openTheme")}>
                  <ThemeModeTabs />
                </SettingRow>
                <MotionRow />
                <ComfortSwitches />
              </div>
              <Button asChild variant="outline">
                <Link href="/settings">{t("openSettings")}</Link>
              </Button>
            </>
          ),
        },
        {
          id: "keyboard",
          title: doc.toc.keyboard,
          body: (
            <table className="w-full text-start">
              <thead>
                <tr className="border-b border-border text-sm text-muted-foreground">
                  <th scope="col" className="py-2 pe-3 text-start">
                    {t("keys")}
                  </th>
                  <th scope="col" className="py-2 text-start">
                    {t("action")}
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {doc.keys.map(([keys, action]) => (
                  <tr key={action}>
                    <th scope="row" className="py-3 pe-3 text-start align-top">
                      <kbd dir="ltr" className="inline-block rounded-lg border border-border bg-muted px-2 py-0.5 font-mono text-sm font-bold leading-relaxed">
                        {keys}
                      </kbd>
                    </th>
                    <td className="py-3 leading-relaxed">{action}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          ),
        },
        { id: "readers", title: doc.toc.readers, body: <BulletList items={doc.readers} /> },
        { id: "languages", title: doc.toc.languages, body: <BulletList items={doc.languages} /> },
        { id: "limits", title: doc.toc.limits, body: <BulletList items={doc.limits} /> },
        {
          id: "report",
          title: doc.toc.report,
          body: (
            <>
              {paragraphs(doc.report)}
              <ContactLinks repo />
            </>
          ),
        },
      ]}
    />
  );
}
