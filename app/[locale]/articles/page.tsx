import PageHeader from "@/components/shell/PageHeader";
import { PageShell } from "@/components/shell/PageShell";
import { getTranslations } from "next-intl/server";
import ArticlesClient from "./ArticlesClient";

export default async function ArticlesPage() {
  const t = await getTranslations("Misc");
  return (
    <>
      <PageHeader title={t("articlesTitle")} subtitle={t("articlesIntro")} />
      <PageShell>
        <ArticlesClient />
      </PageShell>
    </>
  );
}
