"use client";

import { useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { Archive, ArchiveRestore, Ban, Ellipsis, Flag, Globe, Image as ImageIcon, Lock, Reply, Trash2 } from "lucide-react";
import { sarahaAction, SarahaError } from "@/components/saraha/api";
import ConfirmDialog from "@/components/shell/ConfirmDialog";
import { SurfaceCard } from "@/components/shell/PageShell";
import StudioDialog from "@/components/studio/StudioDialog";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Textarea } from "@/components/ui/textarea";
import { dateLocale } from "@/lib/date-locale";
import { serverMessage } from "@/lib/error-message";
import type { SarahaMessage } from "@/lib/saraha";
import { toast } from "@/lib/toast";
import { useDraft } from "@/lib/use-draft";
import { cn } from "@/lib/utils";

const isArabic = (s: string) => /[\u0600-\u06ff]/.test(s);

/** One message of the inbox and everything its owner may do with it. */
export default function MessageCard({ message: m, boxTitle, extras, onChange, onGone }: { message: SarahaMessage; boxTitle: string; extras: boolean; onChange: (next: SarahaMessage) => void; onGone: () => void }) {
  const t = useTranslations("Saraha");
  const locale = useLocale();
  const [writing, setWriting] = useState(false);
  const [draft, setDraft, clearDraft] = useDraft(`saraha-reply-${m.id}`, "", { warn: false });
  const [dialog, setDialog] = useState<"delete" | "block" | "report" | "picture" | null>(null);
  const [busy, setBusy] = useState(false);
  const text = draft || (m.reply_text ?? "");

  const run = async (body: Record<string, unknown>, after: () => void, done?: string) => {
    setBusy(true);
    try {
      await sarahaAction({ messageId: m.id, ...body });
      if (done) toast.success(done);
      setDialog(null);
      after();
    } catch (err) {
      const code = err instanceof SarahaError ? err.code : undefined;
      toast.error(code === "not_ready" ? t("notReady") : code === "no_sender" ? t("noSender") : code === "blocked" ? t("blockedWords") : serverMessage(err instanceof SarahaError ? err.message : "", t("notChanged")));
    } finally {
      setBusy(false);
    }
  };
  const answer = (inPublic: boolean) =>
    run(
      { action: "update_message", reply: text, ...(extras && { public: inPublic }) },
      () => {
        onChange({ ...m, reply_text: text.trim(), replied_at: new Date().toISOString(), is_read: true, ...(extras && { is_public: inPublic }) });
        clearDraft();
        setWriting(false);
      },
      t(inPublic ? "answeredPublic" : "answeredPrivate"),
    );
  const set = (change: Partial<SarahaMessage>, body: Record<string, unknown>, done?: string) => run({ action: "update_message", ...body }, () => onChange({ ...m, ...change }), done);

  return (
    <SurfaceCard className={cn("grid grid-cols-[minmax(0,1fr)] gap-3", !m.is_read && "border-primary")} data-testid="saraha-message">
      <div className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
        {!m.is_read && <span className="rounded-full bg-primary px-3 py-0.5 text-xs font-bold text-primary-foreground">{t("new")}</span>}
        <bdi className="font-bold">{m.sender_name || t("unnamed")}</bdi>
        <time dateTime={m.created_at}>{new Date(m.created_at).toLocaleString(dateLocale(locale), { dateStyle: "medium", timeStyle: "short" })}</time>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button type="button" variant="ghost" className="-my-2 ms-auto size-11 rounded-full px-0" aria-label={t("moreActions")}><Ellipsis aria-hidden /></Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="min-w-52">
            <DropdownMenuItem className="min-h-11" onSelect={() => void set({ is_read: !m.is_read }, { read: !m.is_read })}>{t(m.is_read ? "markUnread" : "markRead")}</DropdownMenuItem>
            <DropdownMenuItem className="min-h-11" onSelect={() => void set({ is_archived: !m.is_archived, is_read: true }, { archived: !m.is_archived, read: true }, t(m.is_archived ? "restored" : "archived"))}>{m.is_archived ? <ArchiveRestore aria-hidden /> : <Archive aria-hidden />} {t(m.is_archived ? "restore" : "archive")}</DropdownMenuItem>
            {extras && <DropdownMenuItem className="min-h-11" onSelect={() => setDialog("block")}><Ban aria-hidden /> {t("blockSender")}</DropdownMenuItem>}
            <DropdownMenuItem className="min-h-11" onSelect={() => setDialog("report")}><Flag aria-hidden /> {t("report")}</DropdownMenuItem>
            <DropdownMenuItem className="min-h-11 text-danger" onSelect={() => setDialog("delete")}><Trash2 aria-hidden /> {t("deleteMessage")}</DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
      <p dir="auto" className="whitespace-pre-line break-words text-start text-lg leading-relaxed">{m.content}</p>
      {m.reply_text && !writing && (
        <div className="border-s-4 border-primary ps-3">
          <p className="flex items-center gap-1 text-xs font-bold text-primary-readable">{m.is_public ? <Globe aria-hidden className="size-3.5" /> : <Lock aria-hidden className="size-3.5" />} {t(m.is_public ? "answerPublic" : "answerPrivate")}</p>
          <p dir="auto" className="whitespace-pre-line break-words text-start leading-relaxed">{m.reply_text}</p>
        </div>
      )}
      {writing ? (
        <div className="grid gap-2">
          <Textarea autoFocus aria-label={t("yourAnswer")} dir="auto" className="min-h-28 leading-relaxed" maxLength={2000} value={text} onChange={(e) => setDraft(e.target.value)} placeholder={t("yourAnswer")} />
          <div className="flex flex-wrap gap-2">
            <Button type="button" className="min-h-11" disabled={busy || !text.trim()} onClick={() => void answer(false)}><Lock aria-hidden /> {t("answerInPrivate")}</Button>
            {extras && <Button type="button" variant="outline" className="min-h-11" disabled={busy || !text.trim()} onClick={() => void answer(true)}><Globe aria-hidden /> {t("answerInPublic")}</Button>}
            <Button type="button" variant="ghost" className="min-h-11" onClick={() => setWriting(false)}>{t("cancel")}</Button>
          </div>
          <p className="text-sm leading-relaxed text-muted-foreground">{t(extras ? "answerHint" : "answerHintOld")}</p>
        </div>
      ) : (
        <div className="flex flex-wrap gap-2 border-t border-border pt-3">
          <Button type="button" className="min-h-11" variant={m.reply_text ? "outline" : "default"} onClick={() => setWriting(true)}><Reply aria-hidden className="ltr:-scale-x-100" /> {t(m.reply_text ? "changeAnswer" : "answer")}</Button>
          {m.reply_text && <Button type="button" variant="outline" className="min-h-11" onClick={() => setDialog("picture")}><ImageIcon aria-hidden /> {t("asPicture")}</Button>}
          {m.reply_text && m.is_public && <Button type="button" variant="ghost" className="min-h-11" disabled={busy} onClick={() => void set({ is_public: false }, { public: false }, t("hidden"))}>{t("hideFromPublic")}</Button>}
        </div>
      )}
      {dialog === "delete" && <ConfirmDialog title={t("deleteThisQuestion")} confirm={t("deleteMessage")} onClose={() => setDialog(null)} onConfirm={() => run({ action: "delete_message" }, onGone, t("questionDeleted"))} />}
      {dialog === "block" && <ConfirmDialog title={t("blockTitle")} confirm={t("blockSender")} onClose={() => setDialog(null)} onConfirm={() => run({ action: "block_sender" }, () => undefined, t("blocked"))}>{t("blockHint")}</ConfirmDialog>}
      {dialog === "report" && <ConfirmDialog title={t("reportTitle")} confirm={t("report")} onClose={() => setDialog(null)} onConfirm={() => run({ action: "report_message" }, () => onChange({ ...m, is_archived: true, is_read: true }), t("reported"))}>{t("reportHint")}</ConfirmDialog>}
      {dialog === "picture" && <StudioDialog fileName="saraha" onClose={() => setDialog(null)} texts={[{ lang: isArabic(m.content + m.reply_text) ? "ar" : "en", text: `«${m.content}»\n${m.reply_text}`, ref: boxTitle }]} />}
    </SurfaceCard>
  );
}
