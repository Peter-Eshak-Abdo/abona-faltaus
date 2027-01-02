import { getTranslations } from "next-intl/server";
import { ChevronLeft, MessageSquarePlus, Music2, ShieldCheck, Star } from "lucide-react";
import PageHeader from "@/components/shell/PageHeader";
import { PageShell } from "@/components/shell/PageShell";
import { Link } from "@/i18n/navigation";

/** Entry point of the administration; every page behind it checks the account itself. */
export default async function AdminPage() {
  const t = await getTranslations("Misc");
  const tCommunity = await getTranslations("Community");
  const links = [
    { href: "/admin/reviews", label: t("adminTitle"), Icon: Star },
    { href: "/admin/community", label: tCommunity("queueTitle"), Icon: ShieldCheck },
    { href: "/admin/feedback", label: (await getTranslations("Feedback"))("inboxTitle"), Icon: MessageSquarePlus },
    { href: "/admin/hymns", label: (await getTranslations("HymnTiming"))("title"), Icon: Music2 },
  ];
  return (
    <>
      <PageHeader title={t("adminHome")} width="md" />
      <PageShell width="md" className="grid gap-3">
        {links.map(({ href, label, Icon }) => (
          <Link
            key={href}
            href={href}
            className="flex min-h-16 items-center gap-3 rounded-2xl border border-border bg-card p-4 font-bold text-card-foreground shadow-sm transition-colors hover:bg-muted"
          >
            <Icon aria-hidden className="size-5 shrink-0 text-primary-readable" />
            <span className="flex-1">{label}</span>
            <ChevronLeft aria-hidden className="size-5 shrink-0 text-muted-foreground ltr:rotate-180" />
          </Link>
        ))}
      </PageShell>
    </>
  );
}
