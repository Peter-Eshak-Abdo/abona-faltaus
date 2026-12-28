import { getTranslations } from "next-intl/server";
import { ScrollText } from "lucide-react";
import CommunityClient from "@/components/community/CommunityClient";
import PageHeader from "@/components/shell/PageHeader";
import { PageShell } from "@/components/shell/PageShell";
import { Button } from "@/components/ui/button";
import { Link } from "@/i18n/navigation";

export default async function CommunityPage() {
  const t = await getTranslations("Community");
  return (
    <>
      <PageHeader title={t("title")} subtitle={t("intro")} width="md" />
      <PageShell width="md" className="grid gap-4">
        <Button asChild variant="outline" className="min-h-11 justify-self-start">
          <Link href="/community/guidelines">
            <ScrollText aria-hidden /> {t("guidelines")}
          </Link>
        </Button>
        <CommunityClient />
      </PageShell>
    </>
  );
}
