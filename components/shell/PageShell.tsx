import type { HTMLAttributes, ReactNode } from "react";
import { cn } from "@/lib/utils";

const WIDTHS = { sm: "max-w-xl", md: "max-w-3xl", lg: "max-w-5xl", xl: "max-w-7xl" } as const;
export type PageWidth = keyof typeof WIDTHS;
export const pageWidth = (w: PageWidth) => WIDTHS[w];

/** The body of every page: one set of widths and gutters, and room at the end of the page. */
export function PageShell({ width = "lg", className, ...props }: HTMLAttributes<HTMLDivElement> & { width?: PageWidth }) {
  return <div data-page-main className={cn("mx-auto w-full px-3 pb-16 pt-4 sm:px-4 sm:pt-6", WIDTHS[width], className)} {...props} />;
}

/** The only card elevation of the site. */
export function SurfaceCard({ className, ...props }: HTMLAttributes<HTMLDivElement>) {
  return <div className={cn("rounded-2xl border border-border bg-card p-4 text-card-foreground shadow-sm sm:p-5", className)} {...props} />;
}

/** Title of a block inside a page, with its icon and an optional control at the end of the line. */
export function SectionHeading({
  icon,
  children,
  hint,
  action,
  as: Tag = "h2",
  id,
}: {
  icon?: ReactNode;
  children: ReactNode;
  hint?: ReactNode;
  action?: ReactNode;
  as?: "h2" | "h3";
  id?: string;
}) {
  return (
    <div className="mb-3 flex items-start gap-3">
      {icon && (
        <span aria-hidden className="grid size-10 shrink-0 place-items-center rounded-xl bg-primary/10 text-primary-readable [&_svg]:size-5">
          {icon}
        </span>
      )}
      <div className="min-w-0 flex-1 self-center">
        <Tag id={id} className="font-heading text-lg font-bold leading-snug text-foreground">
          {children}
        </Tag>
        {hint && <p className="text-sm leading-relaxed text-muted-foreground">{hint}</p>}
      </div>
      {action}
    </div>
  );
}
