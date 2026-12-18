import { getTranslations } from "next-intl/server";
import PageHeader from "@/components/shell/PageHeader";
import { PageShell } from "@/components/shell/PageShell";
import ReviewClient from "./ReviewClient";

export default async function ReviewPage() {
  const t = await getTranslations("Reviews");
  return (
    <>
      <PageHeader title={t("title")} subtitle={t("intro")} />
      <PageShell>
        <ReviewClient />
      </PageShell>
    </>
  );
}
