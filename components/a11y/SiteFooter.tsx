import { getTranslations } from "next-intl/server";
import LanguageSwitcher from "@/components/LanguageSwitcher";
import { Link } from "@/i18n/navigation";

const REPO_A11Y = "https://github.com/Peter-Eshak-Abdo/abona-faltaus/blob/main/ACCESSIBILITY.md";

/** Site-wide contentinfo landmark with a nav of the main reading sections and the legal / a11y pages. */
export default async function SiteFooter({ locale }: { locale: string }) {
  const t = await getTranslations({ locale, namespace: "A11y" });
  const links = [
    { href: "/", label: t("home") },
    { href: "/bible", label: t("bible") },
    { href: "/agpeya", label: t("agpeya") },
    { href: "/liturgies", label: t("mass") },
    { href: "/al7an", label: t("hymns") },
    { href: "/privacy", label: t("privacy") },
    { href: "/terms", label: t("terms") },
  ];
  return (
    <footer className="site-footer relative z-10 mt-8 border-t border-border/60 bg-background/80 px-4 py-4 text-sm text-muted-foreground print:hidden">
      <nav aria-label={t("footerNav")} className="mx-auto max-w-5xl">
        <ul className="flex flex-wrap items-center justify-center gap-x-4 gap-y-2">
          {links.map((l) => (
            <li key={l.href}>
              <Link href={l.href} className="rounded underline-offset-4 hover:text-foreground hover:underline">
                {l.label}
              </Link>
            </li>
          ))}
          <li>
            <a href={REPO_A11Y} target="_blank" rel="noopener noreferrer" className="rounded underline-offset-4 hover:text-foreground hover:underline">
              {t("accessibility")}
            </a>
          </li>
          <li>
            <LanguageSwitcher compact className="border-border bg-card text-foreground" />
          </li>
        </ul>
      </nav>
    </footer>
  );
}
