// app/auth/profile/page.tsx
import { getTranslations } from "next-intl/server";
import AccountInfo from "@/components/AccountInfo";
import PageHeader from "@/components/shell/PageHeader";
import { PageShell } from "@/components/shell/PageShell";

export const dynamic = "force-dynamic";

export default async function ProfilePage() {
  const t = await getTranslations("Account");
  return (
    <>
      <PageHeader title={t("profile")} width="sm" />
      <PageShell width="sm">
        <AccountInfo />
      </PageShell>
    </>
  );
}
