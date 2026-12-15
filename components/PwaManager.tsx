"use client";
import { useEffect, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { X, Download, CheckCircle, Share2, Plus, ExternalLink } from "lucide-react";
import Image from "next/image";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import { usePathname } from "@/i18n/navigation";
import { currentPlatform, type PlatformInfo } from "@/lib/platform";
import { copyText } from "@/lib/share";
import { useModalA11y } from "@/lib/use-modal-a11y";

const CLOSED_KEY = "pwa_message_closed";
const IN_APP_CLOSED_KEY = "inapp_banner_closed";
const BROWSER_NAMES: Record<string, string> = { chrome: "Chrome", edge: "Edge", firefox: "Firefox", opera: "Opera", other: "—" };

type Mode = "prompt" | "ios" | "in-app" | null;

function readFlag(key: string, storage: "local" | "session"): boolean {
  try {
    return (storage === "local" ? localStorage : sessionStorage).getItem(key) === "true";
  } catch {
    return false;
  }
}
function writeFlag(key: string, storage: "local" | "session") {
  try {
    (storage === "local" ? localStorage : sessionStorage).setItem(key, "true");
  } catch {
    // storage disabled: the banner simply shows again next visit
  }
}

/**
 * OS-aware install help: the browser's own install prompt (Android/desktop), Add-to-Home-Screen steps
 * on iOS (with "open in Safari" for Chrome/Edge/Firefox on iOS), and a banner in in-app browsers
 * (Facebook, Instagram, TikTok…) where installing, push and offline storage don't work.
 * Nothing shows before the visitor's first interaction, nor in the installed app; the iPhone steps show
 * on the home page only.
 */
export default function PwaManager() {
  const t = useTranslations("Install");
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [platform, setPlatform] = useState<PlatformInfo | null>(null);
  const [mode, setMode] = useState<Mode>(null);
  const [interacted, setInteracted] = useState(false);
  const pathname = usePathname();

  useEffect(() => {
    const events = ["pointerdown", "keydown", "scroll", "touchstart"] as const;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const onFirst = () => {
      // After the tap: a sheet that opens between pointerdown and click swallows the click.
      timer = setTimeout(() => setInteracted(true), 600);
      events.forEach((ev) => window.removeEventListener(ev, onFirst));
    };
    events.forEach((ev) => window.addEventListener(ev, onFirst, { passive: true }));
    return () => {
      clearTimeout(timer);
      events.forEach((ev) => window.removeEventListener(ev, onFirst));
    };
  }, []);

  useEffect(() => {
    const p = currentPlatform();
    if (p.standalone) return;
    const onPrompt = (e: BeforeInstallPromptEvent) => {
      e.preventDefault();
      setDeferredPrompt(e);
      if (!readFlag(CLOSED_KEY, "local")) setMode((m) => m ?? "prompt");
    };
    window.addEventListener("beforeinstallprompt", onPrompt);
    const timer = setTimeout(() => {
      setPlatform(p);
      if (p.inAppBrowser) {
        if (!readFlag(IN_APP_CLOSED_KEY, "session")) setMode("in-app");
      } else if (p.ios && !readFlag(CLOSED_KEY, "local")) {
        setMode("ios");
      }
    }, 1500);
    return () => {
      clearTimeout(timer);
      window.removeEventListener("beforeinstallprompt", onPrompt);
    };
  }, []);

  const close = () => {
    writeFlag(mode === "in-app" ? IN_APP_CLOSED_KEY : CLOSED_KEY, mode === "in-app" ? "session" : "local");
    setMode(null);
  };
  const sheetRef = useModalA11y(close, t("iosTitle"));

  const install = async () => {
    if (!deferredPrompt) return;
    await deferredPrompt.prompt();
    const { outcome } = await deferredPrompt.userChoice;
    setDeferredPrompt(null);
    if (outcome === "accepted") setMode(null);
  };

  const copyLink = async () => {
    if (await copyText(window.location.href)) toast.success(t("copied"));
  };

  // The iPhone steps cover half the screen: only on the home page, never over a prayer or a chapter.
  const visible = interacted && (mode !== "ios" || pathname === "/") ? mode : null;
  const notSafari = platform?.iosBrowser && platform.iosBrowser !== "safari";

  return (
    <AnimatePresence>
      {visible === "prompt" && deferredPrompt && (
        <motion.div
          key="prompt"
          role="region"
          aria-label={t("install")}
          initial={{ y: 100, opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          exit={{ y: 100, opacity: 0 }}
          className="fixed bottom-[calc(1rem+env(safe-area-inset-bottom))] left-1/2 z-9999 flex w-[90%] max-w-sm -translate-x-1/2 flex-col items-center gap-2 rounded-2xl border border-white/20 bg-blue-700 p-2 text-white shadow-2xl print:hidden"
        >
          <div className="flex w-full items-start justify-between">
            <p className="text-start text-sm font-bold leading-relaxed">{t("promptText")}</p>
            <button type="button" onClick={close} aria-label={t("close")} className="ms-4 shrink-0 rounded-full bg-white/20 p-2 transition hover:bg-white/30">
              <X size={16} aria-hidden />
            </button>
          </div>
          <button
            type="button"
            onClick={install}
            className="flex w-full items-center justify-center gap-4 rounded-xl bg-white py-3 font-bold text-blue-700 transition hover:bg-gray-100 active:scale-95"
          >
            <Download size={18} aria-hidden />
            {t("install")}
          </button>
        </motion.div>
      )}

      {visible === "ios" && (
        <motion.div
          key="ios"
          ref={sheetRef}
          initial={{ y: 100, opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          exit={{ y: 100, opacity: 0 }}
          className="fixed inset-x-0 bottom-0 z-9999 rounded-t-3xl border-t border-white/10 bg-[#1c1c1e] p-4 pb-[max(1rem,env(safe-area-inset-bottom))] text-white shadow-2xl sm:p-5 print:hidden"
        >
          <button type="button" onClick={close} aria-label={t("close")} className="absolute end-3 top-3 rounded-full bg-white/10 p-1.5 transition hover:bg-white/20">
            <X size={14} aria-hidden />
          </button>

          <div className="mb-2 flex items-center justify-center gap-2">
            <Image src="/images/icons/apple-touch-icon-180x180.png" alt="" width={40} height={40} className="rounded-2xl border border-white/20 shadow-md" />
            <div className="text-start">
              <p className="text-base font-bold">{t("iosTitle")}</p>
              <p className="text-xs text-white/75">{t("iosWhy")}</p>
            </div>
          </div>

          {notSafari && (
            <div className="mb-2 flex flex-wrap items-center justify-between gap-2 rounded-2xl bg-amber-400/15 p-2 text-sm">
              <p>{t("iosOtherBrowser", { browser: BROWSER_NAMES[platform?.iosBrowser ?? "other"] })}</p>
              <button type="button" onClick={copyLink} className="rounded-lg bg-white/20 px-3 py-1 font-semibold hover:bg-white/30">
                {t("copyLink")}
              </button>
            </div>
          )}

          <ol className="mb-2 flex flex-col gap-2">
            <Step number={1} icon={<Share2 size={18} className="shrink-0 text-blue-400" aria-hidden />}>{t("iosStep1")}</Step>
            <Step number={2} icon={<Plus size={18} className="shrink-0 text-green-400" aria-hidden />}>{t("iosStep2")}</Step>
            <Step number={3} icon={<CheckCircle size={18} className="shrink-0 text-yellow-400" aria-hidden />}>{t("iosStep3")}</Step>
          </ol>

          <button type="button" onClick={close} className="mt-2 w-full rounded-xl bg-white/20 py-2 text-sm font-bold text-white transition hover:bg-white/30">
            {t("gotIt")}
          </button>
        </motion.div>
      )}

      {visible === "in-app" && platform && (
        <motion.div
          key="in-app"
          role="region"
          aria-label={t("inAppTitle", { app: platform.inAppBrowser ?? "" })}
          initial={{ y: -60, opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          exit={{ y: -60, opacity: 0 }}
          className="fixed inset-x-2 top-[calc(0.5rem+env(safe-area-inset-top))] z-9999 mx-auto max-w-md rounded-2xl border border-amber-300 bg-amber-50 p-3 text-sm text-amber-950 shadow-xl dark:border-amber-700 dark:bg-amber-950 dark:text-amber-50 print:hidden"
        >
          <div className="flex items-start gap-2">
            <ExternalLink size={18} className="mt-0.5 shrink-0" aria-hidden />
            <div className="flex-1 space-y-1">
              <p className="font-bold">{t("inAppTitle", { app: platform.inAppBrowser ?? "" })}</p>
              <p>{t("inAppText")}</p>
              <p className="text-xs opacity-80">{platform.ios ? t("inAppHowIos") : t("inAppHowAndroid")}</p>
              <button type="button" onClick={copyLink} className="mt-1 rounded-lg border border-current px-3 py-1 text-xs font-semibold">
                {t("copyLink")}
              </button>
            </div>
            <button type="button" onClick={close} aria-label={t("close")} className="shrink-0 rounded-full p-1 hover:bg-black/10 dark:hover:bg-white/10">
              <X size={16} aria-hidden />
            </button>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

function Step({ number, icon, children }: { number: number; icon: React.ReactNode; children: React.ReactNode }) {
  return (
    <li className="flex items-center gap-2 rounded-2xl bg-white/5 px-2 py-1">
      <span aria-hidden className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-white/10 text-xs font-bold text-white/70">
        {number}
      </span>
      {icon}
      <span className="flex-1 text-start text-sm leading-snug">{children}</span>
    </li>
  );
}
