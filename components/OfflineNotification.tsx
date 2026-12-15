"use client";
import { useTranslations } from "next-intl";

import { useEffect, useState } from "react";
import { FaCheck, FaWifi } from "react-icons/fa";
import { useOnlineStatus } from "@/lib/use-stored-state";

const READY_KEY = "offline_ready_notice_shown";
const PAGES_CACHE = "pages-cache"; // the navigation cache in next.config.js

async function keepLandingPage() {
  if (!("caches" in window)) return;
  const url = window.location.href.split("#")[0];
  const cache = await caches.open(PAGES_CACHE);
  if (await cache.match(url)) return;
  const res = await fetch(url, { credentials: "same-origin" });
  if (res.ok && res.headers.get("content-type")?.includes("text/html")) await cache.put(url, res);
}

/**
 * The site's only connectivity notices:
 *  - once per device, when the service worker first controls the page: the site now works offline;
 *  - while the connection is lost: what still works (saved pages and books) and what does not (AI, search).
 * It also keeps the page the visitor landed on: the service worker takes control during that first load, so
 * that navigation never went through its page cache and would otherwise be missing offline.
 */
export default function OfflineNotification() {
  const tx = useTranslations("Misc");
  const online = useOnlineStatus();
  const [ready, setReady] = useState(false);

  useEffect(() => {
    if (!("serviceWorker" in navigator)) return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    navigator.serviceWorker.ready.then(() => {
      keepLandingPage().catch(() => undefined);
      try {
        if (localStorage.getItem(READY_KEY)) return;
        localStorage.setItem(READY_KEY, "1");
      } catch {
        return;
      }
      setReady(true);
      timer = setTimeout(() => setReady(false), 6000);
    });
    return () => clearTimeout(timer);
  }, []);

  if (!online) {
    return (
      <div
        role="status"
        className="fixed inset-x-3 bottom-24 z-50 mx-auto flex max-w-md items-start gap-3 rounded-lg border border-border bg-card p-3 text-card-foreground shadow-xl"
      >
        <FaWifi aria-hidden className="mt-1 shrink-0 text-muted-foreground" />
        <p className="text-sm leading-relaxed">
          <span className="block font-bold">{tx("youAreOffline")}</span>
          {tx("pagesAndBooksYouHaveOpened")}
        </p>
      </div>
    );
  }

  if (!ready) return null;
  return (
    <div
      role="status"
      className="fixed inset-x-3 bottom-24 z-50 mx-auto flex max-w-md items-center gap-3 rounded-lg border border-border bg-card p-3 text-card-foreground shadow-xl motion-safe:animate-in motion-safe:slide-in-from-bottom-5"
    >
      <span className="grid size-9 shrink-0 place-items-center rounded-full bg-green-100 text-green-700 dark:bg-green-900/40 dark:text-green-300">
        <FaCheck aria-hidden />
      </span>
      <p className="text-sm">
        <span className="block font-bold">{tx("readyToWorkOffline")}</span>
        {tx("pagesYouOpenAreSavedSo")}
      </p>
    </div>
  );
}
