import { useTranslations } from "next-intl";
import { Accessibility, Info, ScrollText, ShieldCheck, type LucideIcon } from "lucide-react";
import { Link } from "@/i18n/navigation";
import { INFO_LINKS } from "@/lib/site-sections";

const ICONS: Record<(typeof INFO_LINKS)[number]["key"], LucideIcon> = { about: Info, accessibility: Accessibility, privacy: ShieldCheck, terms: ScrollText };

/** About, accessibility, privacy and terms as cards. */
export default function InfoLinkCards({ except }: { except?: string }) {
  const t = useTranslations("Info");
  return (
    <ul className="grid gap-3 sm:grid-cols-2">
      {INFO_LINKS.filter((l) => l.key !== except).map(({ key, href }) => {
        const Icon = ICONS[key];
        return (
          <li key={key}>
            <Link href={href} className="flex h-full min-h-16 items-center gap-3 rounded-2xl border border-border bg-card p-3 text-card-foreground shadow-sm transition-colors hover:border-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
              <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-primary/10 text-primary-readable">
                <Icon aria-hidden className="size-5" />
              </span>
              <span className="min-w-0">
                <span className="block font-bold">{t(`links.${key}.title`)}</span>
                <span className="block text-sm leading-relaxed text-muted-foreground">{t(`links.${key}.hint`)}</span>
              </span>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
