"use client";

import { useTranslations } from "next-intl";
import { Link } from "@/i18n/navigation";
import ActionableErrorCard from "@/components/errors/ActionableErrorCard";
import { Button } from "@/components/ui/button";

/**
 * Full-page answer for a shared link that does not open: `missing` (ended, deleted or mistyped) points to what
 * the visitor can do next; `offline` (the request failed) offers to try again.
 */
export default function UnavailableCard({ reason, what, onRetry }: { reason: "missing" | "offline"; what: "quiz" | "question" | "form"; onRetry: () => void }) {
  const t = useTranslations("Resilience");
  const missing = reason === "missing";
  return (
    <div data-page-main className="flex min-h-[70vh] items-center justify-center p-4">
      <div data-testid="unavailable-card" className="w-full max-w-md">
        <ActionableErrorCard
          as="h1"
          {...(missing ? { code: "server.not_found", title: t(`missing.${what}`), hint: t("missingBody") } : { error: "Failed to fetch", title: t("offlineTitle") })}
          onRetry={onRetry}
          component={`UnavailableCard:${what}`}
          action={
            what === "quiz" && (
              <Button asChild variant="outline">
                <Link href="/exam">{t("otherQuizzes")}</Link>
              </Button>
            )
          }
        />
      </div>
    </div>
  );
}
