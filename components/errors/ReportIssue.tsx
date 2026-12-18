"use client";

import { useEffect, useState } from "react";
import dynamic from "next/dynamic";
import { Flag } from "lucide-react";
import { cn } from "@/lib/utils";
import { errorLang } from "@/lib/errors/error-catalog";
import type { IssueContext } from "@/lib/errors/report";
import { REPORT_EVENT, REPORT_TEXT } from "@/lib/errors/report-texts";

const ReportIssueDialog = dynamic(() => import("./ReportIssueDialog"), { ssr: false });

/** Opens the report window from anywhere, also from a toast (which is not a React child of the page). */
export function openReport(context: IssueContext): void {
  window.dispatchEvent(new CustomEvent<IssueContext>(REPORT_EVENT, { detail: context }));
}

export function ReportIssueButton({ context, locale, className }: { context: IssueContext; locale: string; className?: string }) {
  return (
    <button
      type="button"
      data-testid="report-issue"
      onClick={() => openReport(context)}
      className={cn("inline-flex min-h-11 items-center gap-1.5 rounded-lg px-3 text-sm font-semibold text-primary-readable underline-offset-4 hover:underline", className)}
    >
      <Flag aria-hidden className="size-4" />
      {REPORT_TEXT[errorLang(locale)].open}
    </button>
  );
}

/** Once per document: in the locale layout, and in the error pages that replace that layout. */
export function ReportIssueHost({ locale }: { locale: string }) {
  const [context, setContext] = useState<IssueContext | null>(null);
  useEffect(() => {
    const open = (e: Event) => setContext((e as CustomEvent<IssueContext>).detail);
    window.addEventListener(REPORT_EVENT, open);
    return () => window.removeEventListener(REPORT_EVENT, open);
  }, []);
  return context ? <ReportIssueDialog context={context} locale={locale} onClose={() => setContext(null)} /> : null;
}
