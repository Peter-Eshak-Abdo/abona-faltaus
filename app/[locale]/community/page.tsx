import { getTranslations } from "next-intl/server";
import { ScrollText } from "lucide-react";
import CommunityClient from "@/components/community/CommunityClient";
import PageHeader from "@/components/shell/PageHeader";
import PageHelp from "@/components/shell/PageHelp";
import { PageShell, SurfaceCard } from "@/components/shell/PageShell";
import { Button } from "@/components/ui/button";
import { Link } from "@/i18n/navigation";

export default async function CommunityPage() {
  const t = await getTranslations("Community");
  return (
    <>
      <PageHeader title={t("title")} subtitle={t("intro")} width="md" />
      <PageShell width="md" className="grid gap-4">
        <PageHelp id="community" steps={["help1", "help2", "help3", "help4"].map((k) => t(k))} />
        <SurfaceCard className="grid gap-2 border-primary/40" data-testid="community-rules">
          <h2 className="flex items-center gap-2 font-bold"><ScrollText aria-hidden className="size-5 text-primary" /> {t("rulesTitle")}</h2>
          <ul className="list-disc space-y-1 ps-5 text-sm leading-relaxed">
            {["rule1", "rule2", "rule3"].map((k) => <li key={k}>{t(k)}</li>)}
          </ul>
          <Button asChild variant="link" className="min-h-11 justify-self-start px-0">
            <Link href="/community/guidelines">{t("guidelines")}</Link>
          </Button>
        </SurfaceCard>
        <CommunityClient />
      </PageShell>
    </>
  );
}
