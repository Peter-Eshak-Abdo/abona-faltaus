"use client";

import { useTranslations } from "next-intl";
import { FaWifi } from "react-icons/fa";
import { useOnlineStatus } from "@/lib/use-stored-state";

/** Inline notice on AI features (chat, icon and lesson generation): they run on the server and need a connection. */
export default function OfflineAiNotice({ className = "" }: { className?: string }) {
  const t = useTranslations("Offline");
  const online = useOnlineStatus();
  if (online) return null;
  return (
    <p role="status" className={`flex items-start gap-2 rounded-lg border border-amber-500/40 bg-amber-50 px-3 py-2 text-sm text-amber-950 dark:bg-amber-950/40 dark:text-amber-100 ${className}`}>
      <FaWifi aria-hidden className="mt-1 shrink-0" />
      <span>{t("needsConnection")}</span>
    </p>
  );
}
