"use client";

import type { ReactNode } from "react";
import BackButton from "@/components/navigation/BackButton";
import { QuickIcons } from "@/components/shell/QuickBar";
import SiteMenu from "@/components/shell/SiteMenu";
import { pageWidth, type PageWidth } from "@/components/shell/PageShell";
import { cn } from "@/lib/utils";

/**
 * The header of every page: back, title, the page's own actions, the site menu. `children` is an optional
 * second row (tabs, a search field, a reading toolbar).
 */
export default function PageHeader({
  title,
  subtitle,
  actions,
  children,
  width = "lg",
  backHref = "/",
  backToParent = false,
  sticky = true,
  titleAs: Title = "h1",
  className,
}: {
  title: ReactNode;
  subtitle?: ReactNode;
  actions?: ReactNode;
  children?: ReactNode;
  width?: PageWidth;
  backHref?: string;
  /** Go to `backHref` whatever the history says. */
  backToParent?: boolean;
  sticky?: boolean;
  titleAs?: "h1" | "p";
  className?: string;
}) {
  return (
    <header
      data-page-header
      className={cn(
        "z-30 border-b border-border bg-background/95 backdrop-blur supports-[backdrop-filter]:bg-background/85 print:hidden",
        sticky ? "sticky top-0" : "relative",
        className,
      )}
    >
      <div className={cn("mx-auto w-full px-2 sm:px-4", pageWidth(width))}>
        <div className="flex min-h-14 items-center gap-1 py-1.5 sm:gap-2">
          <BackButton fallbackUrl={backHref} toParent={backToParent} />
          <div className="min-w-0 flex-1">
            <Title className="font-heading line-clamp-2 text-base font-bold leading-snug text-foreground sm:text-xl">{title}</Title>
            {subtitle && <p className="hidden truncate text-xs text-muted-foreground sm:block">{subtitle}</p>}
          </div>
          {actions && <div className="flex shrink-0 items-center gap-1 sm:gap-2">{actions}</div>}
          <QuickIcons />
          <SiteMenu />
        </div>
        {children && <div className="pb-2">{children}</div>}
      </div>
    </header>
  );
}
