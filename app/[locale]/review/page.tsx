import { getTranslations } from "next-intl/server";
import PageHeader from "@/components/shell/PageHeader";
import { PageShell } from "@/components/shell/PageShell";
import ReviewClient from "./ReviewClient";

export default async function ReviewPage() {
  const t = await getTranslations("Misc");
  return (
    <>
      <PageHeader title={t("reviewTitle")} subtitle={t("reviewIntro")} />
      <PageShell>
        <ReviewClient />
      </PageShell>
    </>
  );
}
