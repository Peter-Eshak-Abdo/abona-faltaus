"use client";

import { useEffect, useEffectEvent, useState } from "react";
import { useTranslations } from "next-intl";
import { FaCheck, FaCloudUploadAlt, FaWifi } from "react-icons/fa";
import { flushOutbox, onOutboxChange, pendingEntries, registerSync, type SyncChange } from "@/lib/offline/background-sync";
import { settleUngraded } from "@/lib/quiz-results";
import { toast } from "@/lib/toast";
import { useOnlineStatus } from "@/lib/use-stored-state";

const READY_KEY = "offline_ready_notice_shown";
/** How often an open page looks for changes whose waiting time (backoff) is over. */
const RETRY_EVERY_MS = 30_000;

/**
 * Sends the changes made without a connection. Where the browser has Background Sync the worker does it, also with the
 * site closed; everywhere (iOS has none) the open page does: on opening, when the connection is back, on returning to
 * the tab, and now and then while something waits. Two senders never overlap (Web Locks in flushOutbox).
 */
function useOutbox(): { pending: number; sendNow: () => void } {
  const t = useTranslations("Outbox");
  const [pending, setPending] = useState(0);

  const onChange = useEffectEvent((change: SyncChange) => {
    setPending(change.pending);
    // One message for a whole batch.
    if (change.sent.length) toast.success(t("sent"), { id: "outbox" });
    if (change.rejected.length) toast.error(t("rejected"), { id: "outbox-rejected", report: { code: "sync.rejected", component: "Outbox", action: change.rejected.join(", ") } });
  });
  const send = useEffectEvent(async (force: boolean) => {
    if (!navigator.onLine) return;
    await settleUngraded().catch(() => undefined);
    const { pending: left } = await flushOutbox({ force });
    setPending(left);
    if (left) void registerSync();
  });

  useEffect(() => {
    const unsubscribe = onOutboxChange((change) => onChange(change));
    const now = () => void send(true).catch(() => undefined);
    const back = () => {
      if (document.visibilityState === "visible") void send(false).catch(() => undefined);
    };
    pendingEntries().then((entries) => setPending(entries.length), () => undefined);
    const first = setTimeout(back, 1_500);
    const timer = setInterval(back, RETRY_EVERY_MS);
    window.addEventListener("online", now);
    document.addEventListener("visibilitychange", back);
    return () => {
      unsubscribe();
      clearTimeout(first);
      clearInterval(timer);
      window.removeEventListener("online", now);
      document.removeEventListener("visibilitychange", back);
    };
  }, []);

  return { pending, sendNow: () => void flushOutbox({ force: true }).then((c) => setPending(c.pending), () => undefined) };
}

/**
 * The site's only connectivity notices:
 *  - once per device, when the service worker first controls the page: the site now works offline;
 *  - while the connection is lost: what still works (saved pages and books) and what does not (AI, search);
 *  - while changes wait to be sent: how many.
 */
export default function OfflineNotification() {
  const tx = useTranslations("Misc");
  const t = useTranslations("Outbox");
  const online = useOnlineStatus();
  const [ready, setReady] = useState(false);
  const { pending, sendNow } = useOutbox();

  useEffect(() => {
    if (!("serviceWorker" in navigator)) return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    navigator.serviceWorker.ready.then(() => {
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
          {pending > 0 && (
            <span data-testid="outbox-pending" className="mt-1 block font-bold text-primary-readable">
              {t("waitingOffline", { count: pending })}
            </span>
          )}
        </p>
      </div>
    );
  }

  if (pending > 0) {
    return (
      <div role="status" className="fixed bottom-24 start-3 z-50">
        <button
          type="button"
          data-testid="outbox-pending"
          onClick={sendNow}
          className="flex min-h-11 items-center gap-2 rounded-full border border-border bg-card px-4 text-sm font-bold text-card-foreground shadow-lg hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <FaCloudUploadAlt aria-hidden className="text-primary-readable motion-safe:animate-pulse" />
          {t("waiting", { count: pending })}
        </button>
      </div>
    );
  }

  if (!ready) return null;
  return (
    <div
      role="status"
      className="fixed inset-x-3 bottom-24 z-50 mx-auto flex max-w-md items-center gap-3 rounded-lg border border-border bg-card p-3 text-card-foreground shadow-xl motion-safe:animate-in motion-safe:slide-in-from-bottom-5"
    >
      <span className="grid size-9 shrink-0 place-items-center rounded-full bg-success/10 text-success">
        <FaCheck aria-hidden />
      </span>
      <p className="text-sm">
        <span className="block font-bold">{tx("readyToWorkOffline")}</span>
        {tx("pagesYouOpenAreSavedSo")}
      </p>
    </div>
  );
}
