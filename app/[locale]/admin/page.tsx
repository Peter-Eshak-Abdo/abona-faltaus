import { getTranslations } from "next-intl/server";
import { ChevronLeft, Star } from "lucide-react";
import PageHeader from "@/components/shell/PageHeader";
import { PageShell } from "@/components/shell/PageShell";
import { Link } from "@/i18n/navigation";

/** Entry point of the administration; every page behind it checks the account itself. */
export default async function AdminPage() {
  const t = await getTranslations("Misc");
  return (
    <>
      <PageHeader title={t("adminHome")} width="md" />
      <PageShell width="md">
        <Link
          href="/admin/reviews"
          className="flex min-h-16 items-center gap-3 rounded-2xl border border-border bg-card p-4 font-bold text-card-foreground shadow-sm transition-colors hover:bg-muted"
        >
          <Star aria-hidden className="size-5 shrink-0 text-primary-readable" />
          <span className="flex-1">{t("adminTitle")}</span>
          <ChevronLeft aria-hidden className="size-5 shrink-0 text-muted-foreground ltr:rotate-180" />
        </Link>
      </PageShell>
    </>
  );
}
