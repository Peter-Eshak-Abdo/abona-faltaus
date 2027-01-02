"use client";

import { useCallback, useEffect, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { EyeOff, Flag as FlagIcon, Trash2 } from "lucide-react";
import { act, DeleteDialog, langOf, MuteDialog, StatusNote } from "@/components/community/PostCard";
import ReportDialog from "@/components/community/ReportDialog";
import { useCommunityError } from "@/components/community/use-community-error";
import { ErrorState } from "@/components/shell/States";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { LIMITS, type CommunityComment } from "@/lib/community";
import { dateLocale } from "@/lib/date-locale";
import { fetchWithTimeout } from "@/lib/fetch-timeout";
import { toast } from "@/lib/toast";
import { useDraft } from "@/lib/use-draft";

/** The comments of one post, and the field for a new one. */
export default function Thread({ postId, onCount, onCare }: { postId: string; onCount: (n: number) => void; onCare: () => void }) {
  const t = useTranslations("Community");
  const locale = useLocale();
  const fail = useCommunityError();
  const [items, setItems] = useState<CommunityComment[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [draft, setDraft, clearDraft] = useDraft<string>(`community-comment-${postId}`, "");
  const [busy, setBusy] = useState(false);
  const [dialog, setDialog] = useState<{ kind: "report" | "delete" | "mute"; id: string } | null>(null);

  const load = useCallback(async () => {
    setFailed(false);
    try {
      const res = await fetchWithTimeout(`/api/community?post=${postId}`);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const { comments } = (await res.json()) as { comments: CommunityComment[] };
      setItems(comments);
      onCount(comments.filter((c) => c.status === "approved").length);
    } catch {
      setFailed(true);
    }
  }, [postId, onCount]);
  useEffect(() => {
    void Promise.resolve().then(load);
  }, [load]);

  const send = async (e: React.FormEvent) => {
    e.preventDefault();
    if (draft.trim().length < LIMITS.comment[0] || busy) return;
    setBusy(true);
    try {
      const res = await act({ action: "comment", id: postId, body: draft });
      if (!res.ok) throw res;
      const { status, crisis } = (await res.json()) as { status: string; crisis: boolean };
      clearDraft();
      if (crisis) onCare();
      if (status === "approved") toast.success(t("commentSent"));
      else toast.info(t("commentHeld"));
      await load();
    } catch (err) {
      await fail("send comment", err);
    } finally {
      setBusy(false);
    }
  };
  const remove = async (id: string) => {
    try {
      const res = await act({ action: "delete", target: "comment", id });
      if (!res.ok) throw res;
      setDialog(null);
      await load();
    } catch (err) {
      await fail("delete comment", err);
    }
  };

  return (
    <section aria-label={t("comments")} className="grid grid-cols-[minmax(0,1fr)] gap-3">
      {failed ? (
        <ErrorState onRetry={() => void load()} />
      ) : !items ? (
        <Skeleton className="h-16 w-full" />
      ) : items.length === 0 ? (
        <p className="text-sm text-muted-foreground">{t("noComments")}</p>
      ) : (
        <ul className="grid grid-cols-[minmax(0,1fr)] gap-2">
          {items.map((c) => {
            const name = c.name ?? (c.author ? t("author") : t("member"));
            return (
              <li key={c.id} className="grid gap-1 rounded-xl bg-muted p-3">
                <div className="flex items-center gap-2 text-xs text-muted-foreground">
                  <bdi lang={langOf(name)} className="truncate font-bold">{name}</bdi>
                  {c.author && c.name && <span className="rounded-full border border-border px-2">{t("author")}</span>}
                  <time dateTime={c.at} className="shrink-0">{new Date(c.at).toLocaleDateString(dateLocale(locale), { day: "numeric", month: "short" })}</time>
                  {!c.mine && (
                    <button type="button" className="-my-2 -me-2 ms-auto grid size-11 shrink-0 place-items-center rounded-full hover:bg-background" aria-label={`${t("mute")}: ${name}`} onClick={() => setDialog({ kind: "mute", id: c.id })}>
                      <EyeOff aria-hidden className="size-4" />
                    </button>
                  )}
                  <button
                    type="button"
                    className={`-my-2 ${c.mine ? "ms-auto" : ""} grid size-11 shrink-0 place-items-center rounded-full hover:bg-background`}
                    aria-label={`${c.mine ? t("delete") : t("report")}: ${name}`}
                    onClick={() => setDialog({ kind: c.mine ? "delete" : "report", id: c.id })}
                  >
                    {c.mine ? <Trash2 aria-hidden className="size-4" /> : <FlagIcon aria-hidden className="size-4" />}
                  </button>
                </div>
                <p dir="auto" lang={langOf(c.body)} className="whitespace-pre-line break-words text-start text-sm leading-relaxed">{c.body}</p>
                {c.mine && <StatusNote status={c.status} note={c.note} />}
              </li>
            );
          })}
        </ul>
      )}
      <form onSubmit={send} className="grid gap-2">
        <label htmlFor={`comment-${postId}`} className="text-sm font-bold">{t("addComment")}</label>
        <textarea
          id={`comment-${postId}`}
          dir="auto"
          rows={2}
          maxLength={LIMITS.comment[1]}
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          className="w-full rounded-xl border border-border bg-background p-3 text-base leading-relaxed text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        />
        <Button type="submit" className="min-h-11 justify-self-start" disabled={busy || draft.trim().length < LIMITS.comment[0]}>
          {busy ? t("sending") : t("sendComment")}
        </Button>
      </form>
      {dialog?.kind === "report" && <ReportDialog target="comment" id={dialog.id} onClose={() => setDialog(null)} />}
      {dialog?.kind === "mute" && <MuteDialog target="comment" id={dialog.id} onClose={() => setDialog(null)} onDone={() => { setDialog(null); void load(); }} />}
      {dialog?.kind === "delete" && <DeleteDialog onClose={() => setDialog(null)} onDelete={() => remove(dialog.id)} />}
    </section>
  );
}
