// lib/toast.ts — sonner's `toast`, with one rule added: an error always offers "Report issue" (next to the screen's own
// button, when it has one). Import `toast` from here, not from "sonner" (a test checks it).
import { toast as base, type ExternalToast } from "sonner";
import { openReport } from "@/components/errors/ReportIssue";
import { errorCopy, errorLang } from "@/lib/errors/error-catalog";
import type { IssueContext } from "@/lib/errors/report";
import { REPORT_TEXT } from "@/lib/errors/report-texts";

type ErrorToast = ExternalToast & { report?: Partial<IssueContext> };

function error(message: string, { report, ...data }: ErrorToast = {}) {
  const locale = document.documentElement.lang || "ar";
  const button = {
    label: REPORT_TEXT[errorLang(locale)].open,
    onClick: () => openReport({ code: "app.unknown", summary: message, component: "toast", ...report }),
  };
  return base.error(message, {
    duration: 8_000,
    // Without a connection that is the reason, whatever failed.
    ...(navigator.onLine === false && { description: errorCopy("network.offline", locale).steps[0] }),
    ...data,
    ...(data.action ? { cancel: button } : { action: button }),
  });
}

export const toast: Omit<typeof base, "error"> & { error: typeof error } & ((message: string, data?: ExternalToast) => string | number) = Object.assign(
  (message: string, data?: ExternalToast) => base(message, data),
  base,
  { error },
);
