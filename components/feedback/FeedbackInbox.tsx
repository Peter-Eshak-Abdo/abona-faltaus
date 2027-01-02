"use client";

import { useCallback, useEffect, useState } from "react";
import Image from "next/image";
import { Check, Inbox, ImageIcon, RotateCcw, ShieldAlert, Trash2 } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import ConfirmDialog from "@/components/shell/ConfirmDialog";
import { Select } from "@/components/shell/Field";
import { SurfaceCard } from "@/components/shell/PageShell";
import PillTabs from "@/components/shell/PillTabs";
import { EmptyState, ErrorState } from "@/components/shell/States";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { dateLocale } from "@/lib/date-locale";
import { errorMessage } from "@/lib/error-message";
import { fetchWithTimeout } from "@/lib/fetch-timeout";
import { CONTEXT_KEYS, FEEDBACK_KINDS, FEEDBACK_STATUSES, type FeedbackItem, type FeedbackKind, type FeedbackStatus } from "@/lib/site-feedback";
import { toast } from "@/lib/toast";

type View = { status: FeedbackStatus; category: FeedbackKind | "all"; page: number };
type Loaded = { items: FeedbackItem[]; more: boolean; count: number };

export default function FeedbackInbox() {
  const t = useTranslations("Feedback");
  const [view, setView] = useState<View>({ status: "new", category: "all", page: 0 });
  const [data, setData] = useState<Loaded | null>(null);
  const [state, setState] = useState<"ready" | "failed" | "not_ready">("ready");

  const load = useCallback(async (v: View) => {
    setState("ready");
    try {
      const query = new URLSearchParams({ status: v.status, page: String(v.page), ...(v.category !== "all" && { category: v.category }) });
      const res = await fetchWithTimeout(`/api/admin/site-feedback?${query}`);
      const body = (await res.json()) as Loaded & { code?: string };
      if (body.code === "not_ready") return setState("not_ready");
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      setData((d) => (v.page && d ? { ...body, items: [...d.items, ...body.items] } : body));
    } catch {
      setState("failed");
    }
  }, []);
  useEffect(() => {
    void Promise.resolve().then(() => load({ status: "new", category: "all", page: 0 }));
  }, [load]);
  const show = (change: Partial<View>) => {
    const next = { ...view, page: 0, ...change };
    setView(next);
    if (!next.page) setData(null);
    void load(next);
  };
  const gone = (id: string) => setData((d) => d && { ...d, count: d.count - 1, items: d.items.filter((x) => x.id !== id) });

  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-4">
      <div className="flex flex-wrap items-center gap-3">
        <PillTabs label={t("status")} value={view.status} onChange={(status) => show({ status })} options={FEEDBACK_STATUSES.map((value) => ({ value, label: t(`statuses.${value}`) }))} />
        <Select aria-label={t("about")} className="w-auto" value={view.category} onChange={(e) => show({ category: e.target.value as View["category"] })}>
          <option value="all">{t("allKinds")}</option>
          {FEEDBACK_KINDS.map((k) => <option key={k} value={k}>{t(`kinds.${k}`)}</option>)}
        </Select>
        {data && <span className="text-sm text-muted-foreground">{t("count", { count: data.count })}</span>}
      </div>
      {state === "not_ready" ? (
        <EmptyState icon={<Inbox />} title={t("notReady")} hint={t("migrationHint")} />
      ) : state === "failed" ? (
        <ErrorState onRetry={() => void load(view)} />
      ) : !data ? (
        <Skeleton className="h-48 w-full rounded-2xl" />
      ) : data.items.length === 0 ? (
        <EmptyState icon={<Inbox />} title={t("empty")} />
      ) : (
        <>
          <ul className="grid grid-cols-[minmax(0,1fr)] gap-3" data-testid="feedback-inbox">
            {data.items.map((item) => <li key={item.id}><Item item={item} onGone={() => gone(item.id)} /></li>)}
          </ul>
          {data.more && <Button type="button" variant="outline" className="min-h-11" onClick={() => show({ page: view.page + 1 })}>{t("more")}</Button>}
        </>
      )}
    </div>
  );
}

function Item({ item, onGone }: { item: FeedbackItem; onGone: () => void }) {
  const t = useTranslations("Feedback");
  const locale = useLocale();
  const [picture, setPicture] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const call = async (run: () => Promise<Response>, then: (res: Response) => void | Promise<void>) => {
    setBusy(true);
    try {
      const res = await run();
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      await then(res);
    } catch (err) {
      toast.error(t("notSaved"), { report: { summary: errorMessage(err), component: "FeedbackInbox" } });
    } finally {
      setBusy(false);
    }
  };
  const mark = (status: FeedbackStatus) =>
    call(() => fetchWithTimeout("/api/admin/site-feedback", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id: item.id, status }) }), () => {
      toast.success(t(`marked.${status}`));
      onGone();
    });
  const route = item.context.route;

  return (
    <SurfaceCard className="grid grid-cols-[minmax(0,1fr)] gap-2">
      <div className="flex flex-wrap items-center gap-2 text-sm">
        <span className="rounded-full bg-primary/10 px-3 py-1 font-bold text-primary-readable">{t(`kinds.${item.category}`)}</span>
        <time dateTime={item.created_at} className="text-muted-foreground">{new Date(item.created_at).toLocaleString(dateLocale(locale), { dateStyle: "medium", timeStyle: "short" })}</time>
      </div>
      <p dir="auto" className="whitespace-pre-wrap break-words leading-relaxed">{item.message}</p>
      {item.context.selection && <blockquote dir="auto" className="border-s-4 border-primary ps-3 text-sm text-muted-foreground">{item.context.selection}</blockquote>}
      {item.contact && <p className="text-sm"><b>{t("contact")}:</b> <bdi>{item.contact}</bdi></p>}
      {/* The address was cleaned to a path of this site (safeRoute). */}
      {route?.startsWith("/") && !route.startsWith("//") && <a href={route} target="_blank" rel="noopener" className="break-all text-sm text-primary-readable underline" dir="ltr">{route}</a>}
      <details className="text-sm">
        <summary className="min-h-8 cursor-pointer text-muted-foreground">{t("details")}</summary>
        <dl className="space-y-1 text-xs">
          {CONTEXT_KEYS.filter((k) => item.context[k] && k !== "selection").map((k) => (
            <div key={k} className="flex gap-2"><dt className="w-24 shrink-0 text-muted-foreground">{t(`context.${k}`)}</dt><dd dir="auto" className="min-w-0 break-words">{item.context[k]}</dd></div>
          ))}
        </dl>
      </details>
      {picture && <Image src={picture} alt={t("picture")} width={1200} height={800} unoptimized className="h-auto max-h-[70dvh] w-full rounded-xl border border-border object-contain" />}
      <div className="flex flex-wrap gap-2">
        {item.status !== "resolved" && <Button type="button" className="min-h-11" disabled={busy} onClick={() => void mark("resolved")}><Check aria-hidden /> {t("resolve")}</Button>}
        {item.status !== "new" && <Button type="button" variant="outline" className="min-h-11" disabled={busy} onClick={() => void mark("new")}><RotateCcw aria-hidden /> {t("reopen")}</Button>}
        {item.status === "new" && <Button type="button" variant="outline" className="min-h-11" disabled={busy} onClick={() => void mark("spam")}><ShieldAlert aria-hidden /> {t("spam")}</Button>}
        {item.has_screenshot && !picture && (
          <Button type="button" variant="outline" className="min-h-11" disabled={busy} onClick={() => void call(() => fetchWithTimeout(`/api/admin/site-feedback?picture=${item.id}`), async (res) => setPicture(((await res.json()) as { screenshot: string | null }).screenshot))}>
            <ImageIcon aria-hidden /> {t("showPicture")}
          </Button>
        )}
        <Button type="button" variant="ghost" className="min-h-11 text-danger" disabled={busy} onClick={() => setDeleting(true)}><Trash2 aria-hidden /> {t("delete")}</Button>
      </div>
      {deleting && <ConfirmDialog title={t("deleteTitle")} confirm={t("delete")} onClose={() => setDeleting(false)} onConfirm={() => call(() => fetchWithTimeout(`/api/admin/site-feedback?id=${item.id}`, { method: "DELETE" }), onGone)} />}
    </SurfaceCard>
  );
}
