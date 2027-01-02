import { getLocale, getTranslations } from "next-intl/server";
import FeedbackInbox from "@/components/feedback/FeedbackInbox";
import PageHeader from "@/components/shell/PageHeader";
import { PageShell } from "@/components/shell/PageShell";
import { redirect } from "@/i18n/navigation";
import { isAdminUser } from "@/lib/api-helpers";
import { createClient } from "@/lib/supabase/server";

export default async function AdminFeedbackPage() {
  const supabase = await createClient();
  const { data } = await supabase.auth.getUser();
  if (!isAdminUser(data.user)) redirect({ href: "/", locale: await getLocale() });

  const t = await getTranslations("Feedback");
  return (
    <>
      <PageHeader title={t("inboxTitle")} subtitle={t("inboxIntro")} backHref="/admin" width="md" />
      <PageShell width="md">
        <FeedbackInbox />
      </PageShell>
    </>
  );
}
