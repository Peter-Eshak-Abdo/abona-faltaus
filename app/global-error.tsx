"use client";

// The last resort: the root layout failed. It brings its own document and its own styles (the site's are not loaded here).
import "./globals.css";
import { useEffect } from "react";
import { ErrorCardView } from "@/components/errors/ActionableErrorCard";
import { ReportIssueHost } from "@/components/errors/ReportIssue";
import { useIsClient } from "@/lib/use-stored-state";
import { localeFromPath } from "@/lib/url-locale";

export default function GlobalError({ error, retry }: { error: unknown; retry: () => void }) {
  const locale = useIsClient() ? localeFromPath(window.location.pathname) : "ar";
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <html lang={locale} dir={locale === "ar" ? "rtl" : "ltr"}>
      <body className="bg-background text-foreground">
        <title>{locale === "ar" ? "\u062d\u062f\u062b \u062e\u0637\u0623" : "Something went wrong"}</title>
        <main className="mx-auto flex min-h-screen max-w-lg flex-col justify-center p-4">
          <ErrorCardView as="h1" locale={locale} error={error} onRetry={retry} component="app/global-error" doing="open site" />
        </main>
        <ReportIssueHost locale={locale} />
      </body>
    </html>
  );
}
