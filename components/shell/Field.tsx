"use client";

import { useId, type ReactNode } from "react";
import { useTranslations } from "next-intl";
import { cn } from "@/lib/utils";

/** A control with its label, a hint and its mistake, tied together for assistive technology. */
export default function Field({ label, hint, error, required, className, children }: {
  label: ReactNode;
  hint?: ReactNode;
  error?: ReactNode;
  required?: boolean;
  className?: string;
  children: (control: { id: string; "aria-describedby"?: string; "aria-invalid"?: true; "aria-required"?: true }) => ReactNode;
}) {
  const t = useTranslations("Shell");
  const id = useId();
  const about = [hint && `${id}-hint`, error && `${id}-error`].filter(Boolean).join(" ");
  return (
    <div className={cn("grid min-w-0 content-start gap-1", className)}>
      <label htmlFor={id} className="text-sm font-bold">
        {label}
        {required && <span className="text-danger"> *<span className="sr-only"> {t("required")}</span></span>}
      </label>
      {children({ id, ...(about && { "aria-describedby": about }), ...(error ? { "aria-invalid": true as const } : {}), ...(required && { "aria-required": true as const }) })}
      {hint && <p id={`${id}-hint`} className="text-xs leading-relaxed text-muted-foreground">{hint}</p>}
      {error && <p id={`${id}-error`} role="alert" className="text-sm font-bold text-danger">{error}</p>}
    </div>
  );
}

/** A list to choose one from. The device's own control: it works with every keyboard and screen reader. */
export function Select({ className, ...props }: React.ComponentProps<"select">) {
  return <select className={cn("h-11 w-full min-w-0 rounded-xl border border-input bg-card px-3 text-base text-card-foreground shadow-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring md:text-sm", className)} {...props} />;
}
