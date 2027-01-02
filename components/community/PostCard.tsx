"use client";

import { useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { EyeOff, Flag as FlagIcon, HandHeart, MessageCircle, Pencil, Trash2 } from "lucide-react";
import ReportDialog from "@/components/community/ReportDialog";
import Thread from "@/components/community/Thread";
import { useCommunityError } from "@/components/community/use-community-error";
import ConfirmDialog from "@/components/shell/ConfirmDialog";
import Modal from "@/components/shell/Modal";
import { SurfaceCard } from "@/components/shell/PageShell";
import { Button } from "@/components/ui/button";
import type { CommunityPost, Status } from "@/lib/community";
import { dateLocale } from "@/lib/date-locale";
import { fetchWithTimeout } from "@/lib/fetch-timeout";
import { toast } from "@/lib/toast";
import { cn } from "@/lib/utils";

/** Members write in any language: read aloud and set in the right one whatever the page's language is. */
export const langOf = (text: string) => (/[\u0600-\u06ff]/.test(text) ? "ar" : undefined);

export const act = (body: Record<string, unknown>) =>
  fetchWithTimeout("/api/community", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });

/** Only the author sees a text that is not public; it says where it stands. */
export function StatusNote({ status, note }: { status: Status; note: string | null }) {
  const t = useTranslations("Community");
  if (status === "approved") return null;
  return (
    <p className={cn("rounded-xl border p-2 text-sm leading-relaxed", status === "pending" ? "border-border bg-muted" : "border-danger/30 bg-danger/10 text-danger")}>
      {t(`status.${status}`)}
      {note && (
        <>
          {" "}
          <bdi>{note}</bdi>
        </>
      )}
    </p>
  );
}

export function DeleteDialog({ onClose, onDelete }: { onClose: () => void; onDelete: () => Promise<void> }) {
  const t = useTranslations("Community");
  const [busy, setBusy] = useState(false);
  return (
    <Modal
      title={t("deleteTitle")}
      onClose={onClose}
      footer={
        <div className="flex flex-wrap justify-end gap-2">
          <Button type="button" variant="outline" className="min-h-11" onClick={onClose}>{t("cancel")}</Button>
          <Button
            type="button"
            variant="destructive"
            className="min-h-11"
            disabled={busy}
            onClick={() => {
              setBusy(true);
              void onDelete().finally(() => setBusy(false));
            }}
          >
            {t("delete")}
          </Button>
        </div>
      }
    >
      <p className="leading-relaxed">{t("deleteHint")}</p>
    </Modal>
  );
}

/** Hides whoever wrote this from the reader. The member is not told. */
export function MuteDialog({ target, id, onClose, onDone }: { target: "post" | "comment"; id: string; onClose: () => void; onDone: () => void }) {
  const t = useTranslations("Community");
  const fail = useCommunityError();
  return (
    <ConfirmDialog
      title={t("muteTitle")}
      confirm={t("mute")}
      onClose={onClose}
      onConfirm={async () => {
        try {
          const res = await act({ action: "mute", target, id });
          if (!res.ok) throw res;
          toast.success(t("muted"));
          onDone();
        } catch (err) {
          await fail("mute member", err);
        }
      }}
    >
      {t("muteHint")}
    </ConfirmDialog>
  );
}

export default function PostCard({ post, onDeleted, onCare, onEdit }: { post: CommunityPost; onDeleted: () => void; onCare: () => void; onEdit: () => void }) {
  const t = useTranslations("Community");
  const locale = useLocale();
  const fail = useCommunityError();
  const [prayer, setPrayer] = useState({ on: post.prayed, count: post.prayers });
  const [praying, setPraying] = useState(false);
  const [comments, setComments] = useState(post.comments);
  const [open, setOpen] = useState(false);
  const [dialog, setDialog] = useState<"report" | "delete" | "mute" | null>(null);
  const name = post.name ?? (post.anonymous ? t("someone") : t("member"));
  const live = post.status === "approved";

  const pray = async () => {
    const before = prayer;
    const on = !before.on;
    setPrayer({ on, count: before.count + (on ? 1 : -1) });
    setPraying(true);
    try {
      const res = await act({ action: "pray", id: post.id, on });
      if (!res.ok) throw res;
    } catch (err) {
      setPrayer(before);
      await fail("pray", err);
    } finally {
      setPraying(false);
    }
  };
  const remove = async () => {
    try {
      const res = await act({ action: "delete", target: "post", id: post.id });
      if (!res.ok) throw res;
      setDialog(null);
      toast.success(t("deleted"));
      onDeleted();
    } catch (err) {
      await fail("delete post", err);
    }
  };

  return (
    <SurfaceCard className={cn("grid grid-cols-[minmax(0,1fr)] gap-3", post.mine && "border-primary")} data-testid="community-post">
      <article aria-labelledby={`post-${post.id}`} className="grid grid-cols-[minmax(0,1fr)] gap-3">
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted-foreground">
          <span className="rounded-full bg-primary/10 px-3 py-1 font-bold text-primary-readable">{t(`kindsOne.${post.kind}`)}</span>
          <bdi lang={langOf(name)} className="font-bold">{name}</bdi>
          <time dateTime={post.at}>{new Date(post.at).toLocaleDateString(dateLocale(locale), { day: "numeric", month: "long", year: "numeric" })}</time>
          {post.mine && <span>{t("yours")}</span>}
        </div>
        <h2 id={`post-${post.id}`} dir="auto" lang={langOf(post.title)} className="font-heading break-words text-lg font-bold leading-snug">{post.title}</h2>
        <p dir="auto" lang={langOf(post.body)} className="whitespace-pre-line break-words text-start leading-relaxed">{post.body}</p>
      </article>
      {post.mine && <StatusNote status={post.status} note={post.note} />}
      <div className="flex flex-wrap items-center gap-2 border-t border-border pt-3">
        {live && (
          <>
            {post.kind === "prayer" && (
              <Button type="button" variant={prayer.on ? "default" : "outline"} className="min-h-11" aria-pressed={prayer.on} disabled={praying} onClick={() => void pray()}>
                <HandHeart aria-hidden /> {t("prayed")} <bdi>{prayer.count.toLocaleString(locale)}</bdi>
              </Button>
            )}
            <Button type="button" variant="outline" className="min-h-11" aria-expanded={open} onClick={() => setOpen(!open)}>
              <MessageCircle aria-hidden /> {t("comments")} <bdi>{comments.toLocaleString(locale)}</bdi>
            </Button>
          </>
        )}
        {post.mine ? (
          <div className="ms-auto flex flex-wrap">
            <Button type="button" variant="ghost" className="min-h-11" onClick={onEdit}>
              <Pencil aria-hidden /> {t("edit")}
            </Button>
            <Button type="button" variant="ghost" className="min-h-11" onClick={() => setDialog("delete")}>
              <Trash2 aria-hidden /> {t("delete")}
            </Button>
          </div>
        ) : (
          <div className="ms-auto flex flex-wrap">
            <Button type="button" variant="ghost" className="min-h-11" onClick={() => setDialog("mute")}>
              <EyeOff aria-hidden /> {t("mute")}
            </Button>
            <Button type="button" variant="ghost" className="min-h-11" onClick={() => setDialog("report")}>
              <FlagIcon aria-hidden /> {t("report")}
            </Button>
          </div>
        )}
      </div>
      {open && <Thread postId={post.id} onCount={setComments} onCare={onCare} />}
      {dialog === "report" && <ReportDialog target="post" id={post.id} onClose={() => setDialog(null)} />}
      {dialog === "mute" && <MuteDialog target="post" id={post.id} onClose={() => setDialog(null)} onDone={onDeleted} />}
      {dialog === "delete" && <DeleteDialog onClose={() => setDialog(null)} onDelete={remove} />}
    </SurfaceCard>
  );
}
