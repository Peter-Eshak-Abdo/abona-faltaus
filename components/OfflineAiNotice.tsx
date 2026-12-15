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
    <p role="status" className={`flex items-start gap-2 rounded-lg border border-primary/30 bg-primary/10 px-3 py-2 text-sm text-primary-readable ${className}`}>
      <FaWifi aria-hidden className="mt-1 shrink-0" />
      <span>{t("needsConnection")}</span>
    </p>
  );
}
