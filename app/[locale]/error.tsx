"use client";

// Route-level error boundary for every localized page. A crash in one feature (a failed fetch, a broken data chunk, an
// external service being down, or being offline) shows what to do next instead of a white screen.
import { useEffect } from "react";
import { useLocale } from "next-intl";
import { ErrorCardView } from "@/components/errors/ActionableErrorCard";

export default function LocaleError({ error, retry }: { error: unknown; retry: () => void }) {
  const locale = useLocale();
  useEffect(() => {
    console.error("Route error boundary:", error);
  }, [error]);

  return (
    <div data-page-main className="mx-auto flex min-h-[60vh] max-w-lg flex-col justify-center px-4 py-16">
      <ErrorCardView as="h1" locale={locale} error={error} onRetry={retry} component="app/[locale]/error" doing="open page" />
    </div>
  );
}
