import { getLocale, getTranslations } from "next-intl/server";
import AdminReviewsClient from "@/components/AdminReviewsClient";
import { redirect } from "@/i18n/navigation";
import { isAdminUser } from "@/lib/api-helpers";
import { createClient } from "@/lib/supabase/server";

export default async function AdminPage() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  // isAdminUser also requires a confirmed e-mail: an unconfirmed sign-up with the admin address gets nothing.
  if (!isAdminUser(user)) redirect({ href: "/", locale: await getLocale() });

  const t = await getTranslations("Misc");
  return (
    <div className="container mx-auto p-2">
      <h1 className="text-2xl font-bold">{t("adminTitle")}</h1>
      <AdminReviewsClient />
    </div>
  );
}
