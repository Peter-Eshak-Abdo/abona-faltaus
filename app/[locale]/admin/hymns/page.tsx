import { getLocale, getTranslations } from "next-intl/server";
import TimingTool from "@/components/hymns/TimingTool";
import PageHeader from "@/components/shell/PageHeader";
import { PageShell } from "@/components/shell/PageShell";
import { redirect } from "@/i18n/navigation";
import { isAdminUser } from "@/lib/api-helpers";
import type { Hymn } from "@/lib/hymns";
import { createClient } from "@/lib/supabase/server";
import data from "@/public/data/hymns.json";

export default async function AdminHymnsPage() {
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getUser();
  if (!isAdminUser(auth.user)) redirect({ href: "/", locale: await getLocale() });
  const t = await getTranslations("HymnTiming");
  return (
    <>
      <PageHeader title={t("title")} subtitle={t("intro")} backHref="/admin" width="md" />
      <PageShell width="md">
        <TimingTool hymns={data.hymns as Hymn[]} />
      </PageShell>
    </>
  );
}
