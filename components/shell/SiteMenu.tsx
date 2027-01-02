"use client";

import { useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { Home, Menu, MessageSquarePlus, Paintbrush } from "lucide-react";
import FeedbackButton, { openFeedback } from "@/components/feedback/FeedbackButton";
import LanguageSwitcher from "@/components/LanguageSwitcher";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { Link, usePathname } from "@/i18n/navigation";
import { INFO_LINKS, SECTION_GROUPS, SETTINGS_SECTION, SITE_SECTIONS } from "@/lib/site-sections";
import { useLayout } from "@/lib/use-layout";
import { cn } from "@/lib/utils";

/** All sections, the language and the information pages, one tap away from any page. */
export default function SiteMenu({ className }: { className?: string }) {
  const t = useTranslations("Shell");
  const tSection = useTranslations("Home.sections");
  const tFeedback = useTranslations("Feedback");
  const locale = useLocale();
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const { pinned } = useLayout();
  const close = () => setOpen(false);
  const item = (href: string) =>
    cn(
      "flex min-h-11 items-center gap-3 rounded-xl px-3 py-2 text-sm font-bold transition-colors hover:bg-muted",
      pathname === href ? "bg-primary/10 text-primary-readable" : "text-foreground",
    );
  const current = (href: string) => (pathname === href ? ("page" as const) : undefined);

  return (
    <>
    <FeedbackButton />
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetTrigger
        aria-label={t("menu")}
        title={t("menu")}
        className={cn(
          "grid size-11 shrink-0 place-items-center rounded-full text-foreground transition-colors hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
          className,
        )}
      >
        <Menu aria-hidden className="size-5" />
      </SheetTrigger>
      <SheetContent
        side={locale === "ar" ? "left" : "right"}
        className="flex w-[min(20rem,88vw)] flex-col gap-4 overflow-y-auto pb-[max(1rem,env(safe-area-inset-bottom))] pt-[max(1rem,env(safe-area-inset-top))]"
      >
        <SheetHeader>
          <SheetTitle>{t("siteName")}</SheetTitle>
          <SheetDescription className="sr-only">{t("menuHint")}</SheetDescription>
        </SheetHeader>
        <nav aria-label={t("menu")} className="grid gap-4">
          <Link href="/" onClick={close} aria-current={current("/")} className={item("/")}>
            <Home aria-hidden className="size-5 shrink-0 text-primary-readable" /> {t("home")}
          </Link>
          {pinned.length > 0 && (
            <section aria-label={t("pinned")}>
              <p className="mb-1 px-3 text-xs font-bold text-muted-foreground">{t("pinned")}</p>
              <ul className="flex flex-wrap gap-1 px-1">
                {pinned.map(({ key, href, icon: Icon }) => (
                  <li key={key}>
                    <Link href={href} onClick={close} aria-label={tSection(key)} title={tSection(key)} className="grid size-11 place-items-center rounded-xl bg-muted hover:bg-primary/15">
                      <span className="nav-icon">
                        <Icon aria-hidden className="size-5 text-primary-readable" />
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          )}
          {SECTION_GROUPS.map((group) => (
            <section key={group} aria-label={t(`groups.${group}`)}>
              <p className="mb-1 px-3 text-xs font-bold text-muted-foreground">{t(`groups.${group}`)}</p>
              <ul>
                {SITE_SECTIONS.filter((s) => s.group === group).map(({ key, href, icon: Icon }) => (
                  <li key={key}>
                    <Link href={href} onClick={close} aria-current={current(href)} className={item(href)}>
                      <Icon aria-hidden className="size-5 shrink-0 text-primary-readable" /> {tSection(key)}
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          ))}
          <div className="border-t border-border pt-3">
            <Link href={SETTINGS_SECTION.href} onClick={close} aria-current={current(SETTINGS_SECTION.href)} className={item(SETTINGS_SECTION.href)}>
              <SETTINGS_SECTION.icon aria-hidden className="size-5 shrink-0 text-primary-readable" /> {tSection(SETTINGS_SECTION.key)}
            </Link>
            <Link href="/customize" onClick={close} aria-current={current("/customize")} className={item("/customize")}>
              <Paintbrush aria-hidden className="size-5 shrink-0 text-primary-readable" /> {t("customize")}
            </Link>
            <button
              type="button"
              className={cn(item(""), "w-full text-start")}
              onClick={() => {
                close();
                // After the menu has gone and given the focus back.
                setTimeout(openFeedback, 350);
              }}
            >
              <MessageSquarePlus aria-hidden className="size-5 shrink-0 text-primary-readable" /> {tFeedback("open")}
            </button>
            <LanguageSwitcher className="mt-2 w-full justify-between" />
            <ul className="mt-3 flex flex-wrap gap-x-4 px-3 text-sm text-muted-foreground">
              {INFO_LINKS.map((l) => (
                <li key={l.key}>
                  <Link href={l.href} onClick={close} aria-current={current(l.href)} className="inline-flex min-h-9 items-center underline-offset-4 hover:text-foreground hover:underline">
                    {t(l.key)}
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        </nav>
      </SheetContent>
    </Sheet>
    </>
  );
}
