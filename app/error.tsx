"use client";

// Errors of the locale layout itself: rendered outside the translation provider and the layout's report window.
import { useEffect } from "react";
import { usePathname } from "next/navigation";
import { ErrorCardView } from "@/components/errors/ActionableErrorCard";
import { ReportIssueHost } from "@/components/errors/ReportIssue";
import { localeFromPath } from "@/lib/url-locale";

export default function RootError({ error, retry }: { error: unknown; retry: () => void }) {
  const locale = localeFromPath(usePathname());
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <main lang={locale} dir={locale === "ar" ? "rtl" : "ltr"} className="mx-auto flex min-h-screen max-w-lg flex-col justify-center p-4">
      <ErrorCardView as="h1" locale={locale} error={error} onRetry={retry} component="app/error" doing="open page" />
      <ReportIssueHost locale={locale} />
    </main>
  );
}
