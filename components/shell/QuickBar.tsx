"use client";

import { useTranslations } from "next-intl";
import { Home } from "lucide-react";
import { Link, usePathname } from "@/i18n/navigation";
import { useLayout } from "@/lib/use-layout";
import { cn } from "@/lib/utils";

const isHere = (pathname: string, href: string) => pathname === href || (href !== "/" && pathname.startsWith(`${href}/`));

/**
 * The reader's shortcuts at the bottom of the screen on phones, when they asked for them (/customize). It gives way to
 * pages that have controls of their own there ([data-bottom-bar]: the Mass reader, the chat, a running quiz).
 */
export default function QuickBar() {
  const t = useTranslations("Shell");
  const tSection = useTranslations("Home.sections");
  const pathname = usePathname();
  const { bar, pinned } = useLayout();
  if (!bar) return null;
  const items = [{ key: "home", href: "/", icon: Home, label: t("home") }, ...pinned.map((s) => ({ ...s, label: tSection(s.key) }))];
  return (
    <nav aria-label={t("quickBar")} data-testid="quick-bar" className="quick-bar fixed inset-x-0 bottom-0 z-30 border-t border-border bg-card/95 pb-[env(safe-area-inset-bottom)] text-card-foreground backdrop-blur md:hidden print:hidden">
      <ul className="mx-auto flex max-w-xl">
        {items.map(({ key, href, icon: Icon, label }) => (
          <li key={key} className="min-w-0 flex-1">
            <Link href={href} aria-current={isHere(pathname, href) ? "page" : undefined} className={cn("flex min-h-14 flex-col items-center justify-center gap-0.5 px-0.5 text-center", isHere(pathname, href) ? "text-primary-readable" : "text-muted-foreground")}>
              <span className="nav-icon">
                <Icon aria-hidden className="size-5" />
              </span>
              <span className="w-full truncate text-[0.6875rem] font-bold leading-tight">{label}</span>
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}

/** The same shortcuts as icons in the header of every page, on a wide screen. */
export function QuickIcons() {
  const t = useTranslations("Shell");
  const tSection = useTranslations("Home.sections");
  const pathname = usePathname();
  const { header, pinned } = useLayout();
  if (!header || !pinned.length) return null;
  return (
    <nav aria-label={t("quickBar")} data-testid="quick-icons" className="hidden shrink-0 items-center gap-1 lg:flex">
      {pinned.map(({ key, href, icon: Icon }) => (
        <Link key={key} href={href} title={tSection(key)} aria-label={tSection(key)} aria-current={isHere(pathname, href) ? "page" : undefined} className="grid size-11 place-items-center rounded-full text-foreground hover:bg-muted aria-[current=page]:text-primary-readable">
          <span className="nav-icon">
            <Icon aria-hidden className="size-5" />
          </span>
        </Link>
      ))}
    </nav>
  );
}
