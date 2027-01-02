"use client";

import { useCallback, useEffect, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { Ban, Check, ShieldCheck, Trash2, X } from "lucide-react";
import { DeleteDialog, langOf } from "@/components/community/PostCard";
import PillTabs from "@/components/shell/PillTabs";
import { SurfaceCard } from "@/components/shell/PageShell";
import { EmptyState, ErrorState } from "@/components/shell/States";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { LIMITS, type AuditEntry, type QueueItem } from "@/lib/community";
import { dateLocale } from "@/lib/date-locale";
import { errorMessage } from "@/lib/error-message";
import { fetchWithTimeout } from "@/lib/fetch-timeout";
import { toast } from "@/lib/toast";

const VIEWS = ["pending", "reported", "approved", "rejected", "log"] as const;
type View = (typeof VIEWS)[number];
const BAN_DAYS = 30;

export default function ModerationQueue() {
  const t = useTranslations("Community");
  const [view, setView] = useState<View>("pending");
  const [items, setItems] = useState<QueueItem[] | null>(null);
  const [log, setLog] = useState<AuditEntry[]>([]);
  const [state, setState] = useState<"ready" | "failed" | "not-ready">("ready");

  const load = useCallback(async (v: View) => {
    setItems(null);
    setState("ready");
    try {
      const res = await fetchWithTimeout(`/api/admin/community?status=${v}`);
      const body = (await res.json()) as { items?: QueueItem[]; log?: AuditEntry[]; code?: string };
      if (body.code === "not_ready") return setState("not-ready");
      if (res.ok && body.log) {
        setLog(body.log);
        return setItems([]);
      }
      if (!res.ok || !body.items) throw new Error(`HTTP ${res.status}`);
      setItems(body.items);
    } catch {
      setState("failed");
    }
  }, []);
  useEffect(() => {
    void Promise.resolve().then(() => load("pending"));
  }, [load]);

  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-4">
      <PillTabs<View>
        label={t("filter")}
        value={view}
        onChange={(v) => {
          setView(v);
          void load(v);
        }}
        options={VIEWS.map((v) => ({ value: v, label: t(`views.${v}`) }))}
      />
      {state === "not-ready" ? (
        <EmptyState icon={<ShieldCheck />} title={t("notReady")} hint={t("migrationHint")} />
      ) : state === "failed" ? (
        <ErrorState onRetry={() => void load(view)} />
      ) : !items ? (
        <Skeleton className="h-48 w-full rounded-2xl" />
      ) : view === "log" && log.length ? (
        <Log entries={log} />
      ) : items.length === 0 ? (
        <EmptyState icon={<ShieldCheck />} title={t(view === "log" ? "logEmpty" : "queueEmpty")} />
      ) : (
        <ul className="grid grid-cols-[minmax(0,1fr)] gap-3" data-testid="moderation-queue">
          {items.map((item) => (
            <li key={item.id}>
              <Item item={item} onChange={() => void load(view)} />
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/** Every decision, the newest first. It cannot be changed from the site. */
function Log({ entries }: { entries: AuditEntry[] }) {
  const t = useTranslations("Community");
  const locale = useLocale();
  return (
    <ol className="grid grid-cols-[minmax(0,1fr)] gap-2" data-testid="moderation-log">
      {entries.map((e) => (
        <li key={e.id} className="rounded-xl border border-border bg-card p-3 text-sm leading-relaxed">
          <b>{t(`logActions.${e.action}`)}</b> <time dateTime={e.created_at} className="text-muted-foreground">{new Date(e.created_at).toLocaleString(dateLocale(locale), { dateStyle: "medium", timeStyle: "short" })}</time>
          {e.excerpt && <p dir="auto" lang={langOf(e.excerpt)} className="break-words text-start">{e.excerpt}</p>}
          {e.note && <p dir="auto" className="break-words text-start text-muted-foreground">{e.note}</p>}
        </li>
      ))}
    </ol>
  );
}

function Item({ item, onChange }: { item: QueueItem; onChange: () => void }) {
  const t = useTranslations("Community");
  const locale = useLocale();
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const name = item.display_name ?? t("member");

  const send = async (body: Record<string, unknown>, done: string) => {
    setBusy(true);
    try {
      const res = await fetchWithTimeout("/api/admin/community", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ...body, ...(note.trim() && { note }) }) });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      toast.success(done);
      onChange();
    } catch (err) {
      toast.error(t("notSent"), { report: { summary: errorMessage(err), component: "ModerationQueue", action: String(body.action) } });
    } finally {
      setBusy(false);
    }
  };
  const decide = (action: "approved" | "rejected") => send({ action, target: item.target, id: item.id }, t(`decided.${action}`));

  return (
    <SurfaceCard className="grid grid-cols-[minmax(0,1fr)] gap-3">
      <div className="flex flex-wrap items-center gap-2 text-xs">
        <span className="rounded-full bg-primary/10 px-3 py-1 font-bold text-primary-readable">{item.target === "post" ? t(`kindsOne.${item.kind}`) : t("comment")}</span>
        {item.flags.map((f) => (
          <span key={f} className="rounded-full border border-danger/30 bg-danger/10 px-3 py-1 font-bold text-danger">{t(`flags.${f}`)}</span>
        ))}
        <time dateTime={item.created_at} className="text-muted-foreground">{new Date(item.created_at).toLocaleString(dateLocale(locale), { dateStyle: "medium", timeStyle: "short" })}</time>
      </div>
      <h2 dir="auto" lang={langOf(item.title)} className="font-heading break-words text-lg font-bold leading-snug">{item.title}</h2>
      <p dir="auto" lang={langOf(item.body)} className="whitespace-pre-line break-words text-start leading-relaxed">{item.body}</p>
      <p className="text-sm text-muted-foreground">
        <bdi lang={langOf(name)} className="font-bold">{name}</bdi>
        {item.anonymous && ` · ${t("askedAnonymous")}`} · {t("history", { approved: item.approved.toLocaleString(locale), rejected: item.rejected.toLocaleString(locale) })}
      </p>
      {item.reports.length > 0 && (
        <ul className="grid gap-1 rounded-xl bg-muted p-3 text-sm">
          {item.reports.map((r) => (
            <li key={r.at}>
              <span className="font-bold">{t(`reasons.${r.reason}`)}</span> {r.note && <bdi>{r.note}</bdi>}
            </li>
          ))}
        </ul>
      )}
      <label className="grid gap-1 text-sm font-bold">
        {t("noteToAuthor")}
        <Input dir="auto" className="min-h-11 text-base font-normal" maxLength={LIMITS.note[1]} value={note} onChange={(e) => setNote(e.target.value)} />
      </label>
      <div className="flex flex-wrap gap-2">
        {(item.status !== "approved" || item.reports.length > 0) && (
          <Button type="button" className="min-h-11" disabled={busy} onClick={() => void decide("approved")}>
            <Check aria-hidden /> {item.status === "approved" ? t("keep") : t("approve")}
          </Button>
        )}
        {item.status !== "rejected" && (
          <Button type="button" variant="destructive" className="min-h-11" disabled={busy} onClick={() => void decide("rejected")}>
            <X aria-hidden /> {t("reject")}
          </Button>
        )}
        <Button type="button" variant="ghost" className="ms-auto min-h-11 text-danger" disabled={busy} onClick={() => setDeleting(true)}>
          <Trash2 aria-hidden /> {t("delete")}
        </Button>
        <Button type="button" variant="outline" className="min-h-11" disabled={busy} onClick={() => void send({ action: "ban", user: item.user_id, days: item.banned_until ? 0 : BAN_DAYS }, item.banned_until ? t("unbanned") : t("banned"))}>
          <Ban aria-hidden /> {item.banned_until ? t("unban") : t("ban", { days: BAN_DAYS.toLocaleString(locale) })}
        </Button>
      </div>
      {deleting && <DeleteDialog onClose={() => setDeleting(false)} onDelete={() => send({ action: "deleted", target: item.target, id: item.id }, t("deleted"))} />}
    </SurfaceCard>
  );
}
