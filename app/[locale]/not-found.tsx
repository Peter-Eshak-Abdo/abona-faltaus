import { getTranslations } from "next-intl/server";
import { Compass } from "lucide-react";
import PageHeader from "@/components/shell/PageHeader";
import { PageShell } from "@/components/shell/PageShell";
import { EmptyState } from "@/components/shell/States";
import { Button } from "@/components/ui/button";
import { Link } from "@/i18n/navigation";

export default async function NotFoundPage() {
  const t = await getTranslations("Shell");
  return (
    <>
      <PageHeader title={t("notFoundTitle")} width="md" />
      <PageShell width="md">
        <EmptyState
          icon={<Compass />}
          title="404"
          hint={t("notFoundBody")}
          action={
            <Button asChild>
              <Link href="/">{t("home")}</Link>
            </Button>
          }
        />
      </PageShell>
    </>
  );
}
