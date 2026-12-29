import { getLocale, getTranslations } from "next-intl/server";
import ModerationQueue from "@/components/community/ModerationQueue";
import PageHeader from "@/components/shell/PageHeader";
import { PageShell } from "@/components/shell/PageShell";
import { redirect } from "@/i18n/navigation";
import { isAdminUser } from "@/lib/api-helpers";
import { createClient } from "@/lib/supabase/server";

export default async function AdminCommunityPage() {
  const supabase = await createClient();
  const { data } = await supabase.auth.getUser();
  if (!isAdminUser(data.user)) redirect({ href: "/", locale: await getLocale() });

  const t = await getTranslations("Community");
  return (
    <>
      <PageHeader title={t("queueTitle")} subtitle={t("queueIntro")} backHref="/admin" width="md" />
      <PageShell width="md">
        <ModerationQueue />
      </PageShell>
    </>
  );
}
