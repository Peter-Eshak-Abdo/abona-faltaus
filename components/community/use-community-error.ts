"use client";

import { useTranslations } from "next-intl";
import { errorMessage } from "@/lib/error-message";
import type { Flag } from "@/lib/community/moderation";
import { toast } from "@/lib/toast";

/** What the server said, in the reader's words: a broken rule is explained, a failure can be reported. */
export function useCommunityError() {
  const t = useTranslations("Community");
  return async (action: string, cause: Response | unknown) => {
    if (cause instanceof Response) {
      const { code, flags } = ((await cause.json().catch(() => null)) ?? {}) as { code?: string; flags?: Flag[] };
      if (code === "blocked") {
        const why = flags?.includes("spam") ? "spam" : flags?.includes("sectarian") ? "sectarian" : "profanity";
        return void toast.error(t(`refused.${why}`));
      }
      if (code === "community_banned" || code === "community_limit" || code === "community_closed") return void toast.error(t(`refused.${code}`));
      if (cause.status === 429) return void toast.error(t("refused.community_limit"));
      if (cause.status === 401) return void toast.error(t("membersOnly"));
      cause = new Error(`HTTP ${cause.status}`);
    }
    toast.error(t("notSent"), { report: { summary: errorMessage(cause), component: "Community", action } });
  };
}
