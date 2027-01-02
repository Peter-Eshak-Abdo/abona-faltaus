"use client";
import { useEffect } from "react";
import { useLocale, useTranslations } from "next-intl";
import { usePathname } from "@/i18n/navigation";
import { errorCopy } from "@/lib/errors/error-catalog";
import { STORAGE_FULL } from "@/lib/storage-guard";
import { toast } from "@/lib/toast";

const WARM_KEY = "offline_warm_day";

/**
 * Service-worker housekeeping for the open app:
 * - asks the worker (at most once a day, online only) to re-fill the offline pages, Bible start and
 *   Verse of the Day that iOS WebKit may have evicted, so a cold start in Airplane Mode still opens;
 * - keeps the data today's main pages ask for (readings, synaxarium, quiz stages), and every page opened inside
 *   the app: the worker sees only real navigations;
 * - asks for persistent storage (granted to Home Screen apps and engaged sites), which protects the
 *   offline caches from eviction;
 * - says once per visit that the device has no room left (lib/storage-guard.ts), so the reader knows a choice was not kept;
 * - when a new version's worker takes control, offers a reload instead of mixing old pages with new code.
 */
export default function PwaLifecycle() {
  const t = useTranslations("Update");
  const pathname = usePathname();
  const locale = useLocale();

  useEffect(() => {
    const onFull = () => toast.error(copy.title, { description: copy.steps[1] });
    const copy = errorCopy("app.storage_full", locale);
    window.addEventListener(STORAGE_FULL, onFull, { once: true });
    return () => window.removeEventListener(STORAGE_FULL, onFull);
  }, [locale]);

  useEffect(() => {
    if (process.env.NODE_ENV !== "production" || !("serviceWorker" in navigator)) return;
    // Not for pages that are only passed through.
    const timer = setTimeout(() => {
      if (!navigator.onLine) return;
      void navigator.serviceWorker.ready.then((reg) => reg.active?.postMessage({ type: "KEEP_PAGE", address: window.location.pathname }));
    }, 2_000);
    return () => clearTimeout(timer);
  }, [pathname]);

  useEffect(() => {
    if (process.env.NODE_ENV !== "production" || !("serviceWorker" in navigator)) return;
    let cancelled = false;
    const hadController = !!navigator.serviceWorker.controller;

    const warm = async () => {
      if (!navigator.onLine) return;
      const today = new Date().toISOString().slice(0, 10);
      try {
        if (localStorage.getItem(WARM_KEY) === today) return;
      } catch {
        // storage disabled: warm anyway (each step skips what is cached)
      }
      const reg = await navigator.serviceWorker.ready;
      if (cancelled || !reg.active) return;
      reg.active.postMessage({ type: "WARM_OFFLINE" });
      try {
        localStorage.setItem(WARM_KEY, today);
      } catch {
        // ignore
      }
      void navigator.storage?.persist?.().catch(() => false);
      const { keepToday } = await import("@/lib/offline/today");
      await keepToday().catch(() => undefined);
    };
    const idle = "requestIdleCallback" in window ? window.requestIdleCallback(() => void warm(), { timeout: 10_000 }) : null;
    const timer = idle === null ? setTimeout(() => void warm(), 5_000) : null;

    const onControllerChange = () => {
      // The new version may have missed a page while installing: it looks again now.
      navigator.serviceWorker.controller?.postMessage({ type: "WARM_OFFLINE" });
      if (!hadController) return; // first install: the page is already current
      toast(t("newVersion"), { duration: Infinity, action: { label: t("reload"), onClick: () => window.location.reload() } });
    };
    navigator.serviceWorker.addEventListener("controllerchange", onControllerChange);

    return () => {
      cancelled = true;
      if (idle !== null) window.cancelIdleCallback(idle);
      if (timer !== null) clearTimeout(timer);
      navigator.serviceWorker.removeEventListener("controllerchange", onControllerChange);
    };
  }, [t]);

  return null;
}
