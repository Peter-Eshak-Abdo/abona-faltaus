"use client";
import { useTranslations } from "next-intl";

import { useState } from "react";
import { FaCheck, FaDownload } from "react-icons/fa";
import type { LiturgicalDay } from "@/lib/coptic-liturgical-engine";
import { composeMassBook, composeTasbehaBook, DATA_BASE, deckUrl, resolveLinks, type Catalog } from "@/lib/liturgies/books";
import { useOnlineStatus } from "@/lib/use-stored-state";
import { loadDeck, readingsUrl, whenControlled } from "./data";

type SaveState = { phase: "idle" } | { phase: "saving"; done: number; total: number } | { phase: "saved"; count: number } | { phase: "failed" };

/**
 * Downloads everything the day's Mass and Tasbeha need (their books, the books they link to, the readings) so
 * the service worker keeps it: the reader then works in church without a connection.
 */
export default function OfflineSave({ day, catalog }: { day: LiturgicalDay; catalog: Catalog }) {
  const t = useTranslations("Reader");
  const online = useOnlineStatus();
  const [state, setState] = useState<SaveState>({ phase: "idle" });

  const save = async () => {
    const books = [composeMassBook(day, catalog), composeTasbehaBook(day, catalog)];
    const ids = new Set(books.flatMap((b) => b.parts.map((p) => p.deckId)));
    try {
      setState({ phase: "saving", done: 0, total: ids.size });
      // Linked books (Aspasmos, readings responses, …) are part of the day too.
      const idList = [...ids];
      const decks = await Promise.all(idList.map((id) => loadDeck(id)));
      decks.forEach((deck, i) => {
        const book = books.find((b) => b.parts.some((p) => p.deckId === idList[i])) ?? books[0];
        for (const links of resolveLinks(deck, day, book, catalog).values()) for (const l of links) ids.add(l.deckId);
      });
      // Request every file through the network (not the in-page cache) so the service worker stores it; on a
      // first visit, give the service worker a moment to take control of the page first.
      await Promise.race([whenControlled(), new Promise((resolve) => setTimeout(resolve, 3000))]);
      const urls = [`${DATA_BASE}/catalog.json`, ...[...ids].map(deckUrl), readingsUrl(day)];
      let done = 0;
      await Promise.all(
        urls.map(async (url) => {
          const res = await fetch(url);
          if (!res.ok) throw new Error(`HTTP ${res.status}`);
          await res.arrayBuffer();
          setState({ phase: "saving", done: ++done, total: urls.length });
        }),
      );
      setState({ phase: "saved", count: ids.size });
    } catch {
      setState({ phase: "failed" });
    }
  };

  return (
    <div className="flex flex-wrap items-center gap-2 text-sm">
      <button
        type="button"
        onClick={save}
        disabled={!online || state.phase === "saving"}
        className="flex min-h-11 items-center gap-2 rounded-full border border-border bg-card px-4 font-bold hover:bg-muted focus-visible:outline-2 focus-visible:outline-ring disabled:opacity-50"
      >
        {state.phase === "saved" ? <FaCheck aria-hidden className="text-[color:var(--role-reader)]" /> : <FaDownload aria-hidden />}
        {t("saveOffline")}
      </button>
      <span aria-live="polite" className="text-muted-foreground">
        {!online && state.phase !== "saved" && t("saveNeedsNet")}
        {state.phase === "saving" && t("savingProgress", { done: state.done, total: state.total })}
        {state.phase === "saved" && t("savedCount", { count: state.count })}
        {state.phase === "failed" && t("saveFailed")}
      </span>
    </div>
  );
}
