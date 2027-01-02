"use client";

import { useCallback, useEffect, useState } from "react";
import { useTranslations } from "next-intl";
import { Copy, ExternalLink, Inbox as InboxIcon, Link as LinkIcon, Pause, Pencil, Play, Plus, RefreshCw, Share2, Trash2 } from "lucide-react";
import { getSaraha, sarahaAction, SarahaError } from "@/components/saraha/api";
import BoxDialog from "@/components/saraha/BoxDialog";
import MessageCard from "@/components/saraha/MessageCard";
import ConfirmDialog from "@/components/shell/ConfirmDialog";
import { SectionHeading, SurfaceCard } from "@/components/shell/PageShell";
import PillTabs from "@/components/shell/PillTabs";
import { EmptyState, ErrorState } from "@/components/shell/States";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Link } from "@/i18n/navigation";
import { serverMessage } from "@/lib/error-message";
import { copyWithToast, shareOrCopy } from "@/lib/share";
import type { SarahaLink, SarahaMessage } from "@/lib/saraha";
import { toast } from "@/lib/toast";

const VIEWS = ["waiting", "answered", "archived"] as const;
type View = (typeof VIEWS)[number];
const viewOf = (m: SarahaMessage): View => (m.is_archived ? "archived" : m.reply_text ? "answered" : "waiting");
const PAGE = 20;

/** The servant's side: the boxes, and what came in. */
export default function Inbox() {
  const t = useTranslations("Saraha");
  const [data, setData] = useState<{ links: SarahaLink[]; messages: SarahaMessage[]; extras: boolean } | null>(null);
  const [failed, setFailed] = useState(false);
  const [box, setBox] = useState<string | null>(null);
  const [view, setView] = useState<View>("waiting");
  const [limit, setLimit] = useState(PAGE);
  const [dialog, setDialog] = useState<{ kind: "new" } | { kind: "edit" | "delete"; link: SarahaLink } | null>(null);

  const load = useCallback(async () => {
    setFailed(false);
    try {
      const d = await getSaraha<{ links: SarahaLink[]; messages: SarahaMessage[]; extras?: boolean }>("mine=1");
      setData({ links: d.links, messages: d.messages, extras: d.extras === true });
    } catch {
      setFailed(true);
    }
  }, []);
  useEffect(() => {
    void Promise.resolve().then(load);
  }, [load]);

  if (failed) return <ErrorState onRetry={() => void load()} />;
  if (!data) return <Skeleton className="h-64 w-full rounded-2xl" />;
  const { links, messages, extras } = data;
  const put = (link: SarahaLink) => setData({ ...data, links: links.some((l) => l.id === link.id) ? links.map((l) => (l.id === link.id ? link : l)) : [link, ...links] });
  const url = (l: SarahaLink) => `${window.location.origin}/saraha/${l.slug}`;
  const act = async (body: Record<string, unknown>, done: string, after: (link?: SarahaLink) => void) => {
    try {
      const { link } = await sarahaAction<{ link?: SarahaLink }>(body);
      toast.success(done);
      after(link);
    } catch (err) {
      toast.error(err instanceof SarahaError && err.code === "not_ready" ? t("notReady") : serverMessage(err instanceof SarahaError ? err.message : "", t("notChanged")));
    }
  };
  const inBox = messages.filter((m) => !box || m.link_id === box);
  const shown = inBox.filter((m) => viewOf(m) === view);
  const count = (v: View) => inBox.filter((m) => viewOf(m) === v).length;

  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-6">
      <section aria-labelledby="boxes">
        <SectionHeading id="boxes" icon={<LinkIcon />} hint={t("boxesHint")} action={links.length > 0 && <Button type="button" className="min-h-11" onClick={() => setDialog({ kind: "new" })}><Plus aria-hidden /> {t("newBox")}</Button>}>{t("yourLinks")}</SectionHeading>
        {links.length === 0 ? (
          <EmptyState icon={<LinkIcon />} title={t("youHaveNoLinksYet")} hint={t("copyTheLinkAndShareIt")} action={<Button type="button" className="min-h-11" onClick={() => setDialog({ kind: "new" })}>{t("createYourFirstLink")}</Button>} />
        ) : (
          <ul className="grid gap-3 md:grid-cols-2">
            {links.map((l) => (
              <li key={l.id}>
                <SurfaceCard className="grid gap-3" data-testid="saraha-box">
                  <div className="min-w-0">
                    <h3 className="break-words font-bold">{l.title}</h3>
                    <p dir="ltr" className="truncate text-start font-mono text-sm text-muted-foreground rtl:text-end">/saraha/{l.slug}</p>
                    <p className="text-sm">{l.is_active === false ? <span className="font-bold text-danger">{t("paused")}</span> : <span className="font-bold text-success">{t("receiving")}</span>}</p>
                  </div>
                  <div className="flex flex-wrap gap-1">
                    <Button type="button" className="min-h-11" onClick={() => void shareOrCopy({ title: l.title, text: l.title, url: url(l) }).then((r) => r === "copied" && toast.success(t("linkCopiedReadyToShare")))}><Share2 aria-hidden /> {t("share")}</Button>
                    <Button type="button" variant="ghost" className="size-11 px-0" aria-label={t("copyLinkToShare")} title={t("copyLinkToShare")} onClick={() => void copyWithToast(url(l), t("linkCopiedReadyToShare"))}><Copy aria-hidden /></Button>
                    <Button asChild variant="ghost" className="size-11 px-0"><Link href={`/saraha/${l.slug}`} aria-label={t("openBox")} title={t("openBox")}><ExternalLink aria-hidden /></Link></Button>
                    <Button type="button" variant="ghost" className="size-11 px-0" aria-label={t("changeBox")} title={t("changeBox")} onClick={() => setDialog({ kind: "edit", link: l })}><Pencil aria-hidden /></Button>
                    <Button type="button" variant="ghost" className="size-11 px-0" aria-label={t(l.is_active === false ? "resume" : "pause")} title={t(l.is_active === false ? "resume" : "pause")} onClick={() => void act({ action: "update_link", linkId: l.id, active: l.is_active === false }, t(l.is_active === false ? "resumed" : "pausedDone"), (next) => next && put(next))}>{l.is_active === false ? <Play aria-hidden /> : <Pause aria-hidden />}</Button>
                    <Button type="button" variant="ghost" className="size-11 px-0 text-danger" aria-label={t("deleteBox")} title={t("deleteBox")} onClick={() => setDialog({ kind: "delete", link: l })}><Trash2 aria-hidden /></Button>
                  </div>
                </SurfaceCard>
              </li>
            ))}
          </ul>
        )}
      </section>

      {links.length > 0 && (
        <section aria-labelledby="inbox" className="grid grid-cols-[minmax(0,1fr)] gap-3">
          <SectionHeading id="inbox" icon={<InboxIcon />} action={<Button type="button" variant="ghost" className="size-11 px-0" aria-label={t("refresh")} onClick={() => void load()}><RefreshCw aria-hidden /></Button>}>{t("inbox")}</SectionHeading>
          {links.length > 1 && <PillTabs size="sm" label={t("yourLinks")} value={box ?? ""} onChange={(v) => { setBox(v || null); setLimit(PAGE); }} options={[{ value: "", label: t("all") }, ...links.map((l) => ({ value: l.id, label: l.title }))]} />}
          <PillTabs<View> label={t("inbox")} value={view} onChange={(v) => { setView(v); setLimit(PAGE); }} options={VIEWS.map((v) => ({ value: v, label: t(`views.${v}`, { count: count(v) }) }))} />
          {shown.length === 0 ? (
            <EmptyState icon={<InboxIcon />} title={t(`empty.${view}`)} hint={view === "waiting" ? t("copyTheLinkAndShareIt") : undefined} />
          ) : (
            <ul className="grid grid-cols-[minmax(0,1fr)] gap-3">
              {shown.slice(0, limit).map((m) => (
                <li key={m.id}>
                  <MessageCard message={m} extras={extras} boxTitle={links.find((l) => l.id === m.link_id)?.title ?? ""} onChange={(next) => setData({ ...data, messages: messages.map((x) => (x.id === m.id ? next : x)) })} onGone={() => setData({ ...data, messages: messages.filter((x) => x.id !== m.id) })} />
                </li>
              ))}
            </ul>
          )}
          {shown.length > limit && <Button type="button" variant="outline" className="min-h-11" onClick={() => setLimit(limit + PAGE)}>{t("moreMessages")}</Button>}
          {extras && <Button type="button" variant="ghost" className="min-h-11 justify-self-start" onClick={() => void act({ action: "unblock_all" }, t("unblocked"), () => undefined)}>{t("unblockAll")}</Button>}
        </section>
      )}

      {(dialog?.kind === "new" || dialog?.kind === "edit") && <BoxDialog link={dialog.kind === "edit" ? dialog.link : undefined} onClose={() => setDialog(null)} onDone={(l) => { put(l); setDialog(null); }} />}
      {dialog?.kind === "delete" && (
        <ConfirmDialog title={t("deleteBoxTitle")} confirm={t("deleteBox")} onClose={() => setDialog(null)} onConfirm={() => act({ action: "delete_link", linkId: dialog.link.id }, t("boxDeleted"), () => { setData({ ...data, links: links.filter((l) => l.id !== dialog.link.id), messages: messages.filter((m) => m.link_id !== dialog.link.id) }); setBox(null); setDialog(null); })}>
          {t("deleteBoxHint", { count: messages.filter((m) => m.link_id === dialog.link.id).length })}
        </ConfirmDialog>
      )}
    </div>
  );
}
