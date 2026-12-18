"use client";

import { useMemo, type ReactNode } from "react";
import Link from "next/link";
import { useLocale } from "next-intl";
import { CircleAlert, CloudOff, ServerCrash, Sparkles, UserRoundX, VolumeX } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ReportIssueButton } from "./ReportIssue";
import { ACTION_HREF, ACTION_LABEL, classifyError, ERROR_CATALOG, errorCopy, errorLang, type ErrorArea, type ErrorCode } from "@/lib/errors/error-catalog";
import { cn } from "@/lib/utils";

const ICONS = { auth: UserRoundX, network: CloudOff, audio: VolumeX, ai: Sparkles, server: ServerCrash, app: CircleAlert } as const;

export interface ErrorCardProps {
  /** Either the catalogue entry … */
  code?: ErrorCode;
  /** … or what was caught, classified for this part of the site. */
  error?: unknown;
  area?: ErrorArea;
  /** A more precise title than the catalogue's (the steps stay). */
  title?: ReactNode;
  hint?: ReactNode;
  onRetry?: () => void;
  /** "Sign in with email" on a page that already has that form. */
  onEmailSignIn?: () => void;
  action?: ReactNode;
  /** For the report: which part of the site, and what the visitor was doing. */
  component?: string;
  doing?: string;
  /** Inside a form: tighter, aligned to the start. */
  compact?: boolean;
  as?: "h1" | "p";
  className?: string;
}

const summaryOf = (error: unknown): string => (error instanceof Error ? `${error.name}: ${error.message}` : typeof error === "string" ? error : "");

/** What happened, what to do (numbered), the button that does it, and "Report issue". Needs no provider. */
export function ErrorCardView({ locale, code, error, area, title, hint, onRetry, onEmailSignIn, action, component, doing, compact = false, as: Title = "p", className }: ErrorCardProps & { locale: string }) {
  const found = useMemo(() => classifyError(error ?? "", area), [error, area]);
  const id = code ?? found;
  const lang = errorLang(locale);
  const copy = errorCopy(id, locale);
  const kind = ERROR_CATALOG[id].action;
  const Icon = ICONS[id.split(".")[0] as keyof typeof ICONS];

  const href = ACTION_HREF[kind];
  const run =
    kind === "emailSignIn" && onEmailSignIn ? onEmailSignIn : kind === "retry" || kind === "reload" ? (kind === "retry" && onRetry) || (() => window.location.reload()) : undefined;
  const size = compact ? "sm" : "default";
  return (
    <div
      role="alert"
      data-testid="error-card"
      data-error-code={id}
      className={cn(
        "grid gap-3 rounded-2xl border text-card-foreground",
        compact ? "border-danger/30 bg-danger/10 p-3 text-start" : "justify-items-center border-border bg-card px-4 py-8 text-center",
        className,
      )}
    >
      <div className={cn("flex gap-3", compact ? "items-start" : "flex-col items-center")}>
        <span aria-hidden className={cn("grid shrink-0 place-items-center rounded-full bg-danger/10 text-danger", compact ? "size-9 [&_svg]:size-5" : "size-14 [&_svg]:size-7")}>
          <Icon />
        </span>
        <div className="min-w-0 space-y-2">
          <Title className={cn("font-heading font-bold text-foreground", compact ? "text-base" : "text-lg")}>{title ?? copy.title}</Title>
          {hint && <p className="text-sm leading-relaxed text-foreground">{hint}</p>}
          <ol className="mx-auto w-fit max-w-md list-decimal space-y-1 ps-5 text-start text-sm leading-relaxed text-foreground marker:font-bold">
            {copy.steps.map((s) => (
              <li key={s}>{s}</li>
            ))}
          </ol>
        </div>
      </div>
      <div className={cn("flex flex-wrap items-center gap-2", !compact && "justify-center")}>
        {run ? (
          <Button type="button" size={size} className="min-h-11" onClick={run}>
            {ACTION_LABEL[kind as "retry"][lang]}
          </Button>
        ) : (
          href && (
            <Button asChild size={size} className="min-h-11">
              <Link href={locale === "ar" ? href : `/${locale}${href === "/" ? "" : href}`}>{ACTION_LABEL[kind as "home"][lang]}</Link>
            </Button>
          )
        )}
        {onRetry && kind !== "retry" && (
          <Button type="button" variant="outline" size={size} className="min-h-11" onClick={onRetry}>
            {ACTION_LABEL.retry[lang]}
          </Button>
        )}
        {action}
        <ReportIssueButton locale={locale} context={{ code: id, summary: summaryOf(error), component, action: doing }} />
      </div>
    </div>
  );
}

export default function ActionableErrorCard(props: ErrorCardProps) {
  return <ErrorCardView locale={useLocale()} {...props} />;
}
