"use client";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import { Info } from "lucide-react";
import type { PlatformInfo } from "@/lib/platform";
import { copyText } from "@/lib/share";

export type PushHint = "needs-install" | "open-in-browser" | "update-ios" | "denied" | "unsupported" | "dismissed" | null;

const BROWSER_NAMES: Record<string, string> = { chrome: "Chrome", edge: "Edge", firefox: "Firefox", opera: "Opera", other: "this browser" };

/** Explains what stands between this device and push notifications, and how to fix it. */
export default function PushGuidance({ hint, platform }: { hint: PushHint; platform: PlatformInfo }) {
  const t = useTranslations("Push");
  if (!hint) return null;

  const copyLink = async () => {
    if (await copyText(window.location.href)) toast.success(t("copied"));
  };

  let body: React.ReactNode;
  if (hint === "needs-install") {
    const notSafari = platform.iosBrowser && platform.iosBrowser !== "safari";
    body = (
      <>
        <p className="font-semibold">{t("installTitle")}</p>
        <p>{t("installWhy")}</p>
        {notSafari && (
          <p className="flex flex-wrap items-center gap-2">
            {t("useSafari", { browser: BROWSER_NAMES[platform.iosBrowser ?? "other"] })}
            <button type="button" onClick={copyLink} className="rounded-md border border-current px-2 py-0.5 text-xs font-semibold">
              {t("copyLink")}
            </button>
          </p>
        )}
        <ol className="list-decimal ps-5">
          <li>{t("installStep1")}</li>
          <li>{t("installStep2")}</li>
          <li>{t("installStep3")}</li>
        </ol>
      </>
    );
  } else if (hint === "open-in-browser") {
    body = (
      <p className="flex flex-wrap items-center gap-2">
        {t("inApp", { app: platform.inAppBrowser ?? "" })}
        <button type="button" onClick={copyLink} className="rounded-md border border-current px-2 py-0.5 text-xs font-semibold">
          {t("copyLink")}
        </button>
      </p>
    );
  } else if (hint === "denied") {
    body = (
      <>
        <p className="font-semibold">{t("deniedTitle")}</p>
        <p>{platform.ios ? t("deniedIos") : platform.android ? t("deniedAndroid") : t("deniedDesktop")}</p>
      </>
    );
  } else {
    body = <p>{t(hint === "update-ios" ? "updateIos" : hint === "unsupported" ? "unsupported" : "dismissed")}</p>;
  }

  return (
    <div role="status" className="flex gap-2 rounded-xl border border-amber-300 bg-amber-50 p-2 text-sm text-amber-950 dark:border-amber-700 dark:bg-amber-950/40 dark:text-amber-50">
      <Info aria-hidden className="mt-0.5 h-5 w-5 shrink-0" />
      <div className="space-y-1">{body}</div>
    </div>
  );
}
