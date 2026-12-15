"use client";

import type { ReactNode } from "react";
import { useTranslations } from "next-intl";
import { CloudOff, Inbox } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

const BOX = "grid justify-items-center gap-3 rounded-2xl border border-border bg-card px-4 py-10 text-center text-card-foreground";

/** There is nothing here yet (which is not a failure): says so, and offers the next step. */
export function EmptyState({ icon, title, hint, action, className }: { icon?: ReactNode; title: ReactNode; hint?: ReactNode; action?: ReactNode; className?: string }) {
  return (
    <div className={cn(BOX, className)}>
      <span aria-hidden className="grid size-14 place-items-center rounded-full bg-primary/10 text-primary-readable [&_svg]:size-7">
        {icon ?? <Inbox />}
      </span>
      <p className="font-heading text-lg font-bold">{title}</p>
      {hint && <p className="max-w-md text-sm leading-relaxed text-muted-foreground">{hint}</p>}
      {action}
    </div>
  );
}

/** The request failed: what happened and a way to try again. */
export function ErrorState({ title, hint, onRetry, action, className }: { title?: ReactNode; hint?: ReactNode; onRetry?: () => void; action?: ReactNode; className?: string }) {
  const t = useTranslations("Resilience");
  return (
    <div role="alert" className={cn(BOX, className)}>
      <span aria-hidden className="grid size-14 place-items-center rounded-full bg-danger/10 text-danger [&_svg]:size-7">
        <CloudOff />
      </span>
      {title && <p className="font-heading text-lg font-bold">{title}</p>}
      <p className="max-w-md text-sm leading-relaxed">{hint ?? t("offlineBody")}</p>
      {onRetry && (
        <Button type="button" onClick={onRetry}>
          {t("retry")}
        </Button>
      )}
      {action}
    </div>
  );
}
