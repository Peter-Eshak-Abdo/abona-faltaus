"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useTranslations } from "next-intl";
import { ChevronLeft, ChevronRight, LogIn, MessagesSquare, PenLine, UserPlus } from "lucide-react";
import CareCard from "@/components/community/CareCard";
import PostCard, { act } from "@/components/community/PostCard";
import PostForm from "@/components/community/PostForm";
import PillTabs from "@/components/shell/PillTabs";
import { SurfaceCard } from "@/components/shell/PageShell";
import { EmptyState, ErrorState } from "@/components/shell/States";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Link } from "@/i18n/navigation";
import { POST_KINDS, type CommunityPost, type FeedPage, type PostKind } from "@/lib/community";
import { fetchWithTimeout } from "@/lib/fetch-timeout";
import { supabase } from "@/lib/supabase";
import { toast } from "@/lib/toast";

type Filter = "all" | PostKind;
type State = "loading" | "signed-out" | "not-ready" | "failed" | "ready";

export default function CommunityClient() {
  const t = useTranslations("Community");
  const [filter, setFilter] = useState<Filter>("all");
  const [state, setState] = useState<State>("loading");
  const [data, setData] = useState<FeedPage | null>(null);
  const [writing, setWriting] = useState<true | CommunityPost | false>(false);
  const [care, setCare] = useState(false);
  const top = useRef<HTMLDivElement>(null);
  const latest = useRef(0);

  const load = useCallback(async (kind: Filter, page: number) => {
    const run = ++latest.current;
    const set = (s: State) => run === latest.current && setState(s);
    set("loading");
    try {
      const { data: auth } = await supabase.auth.getSession();
      if (!auth.session) return set("signed-out");
      const res = await fetchWithTimeout(`/api/community?page=${page}${kind === "all" ? "" : `&kind=${kind}`}`);
      if (res.status === 401) return set("signed-out");
      if (!res.ok) return set(((await res.json().catch(() => null)) as { code?: string } | null)?.code === "not_ready" ? "not-ready" : "failed");
      const feed = (await res.json()) as FeedPage;
      if (run !== latest.current) return;
      setData(feed);
      setState("ready");
    } catch {
      set("failed");
    }
  }, []);

  useEffect(() => {
    void Promise.resolve().then(() => load("all", 1));
  }, [load]);

  const show = (kind: Filter, page = 1) => {
    setFilter(kind);
    void load(kind, page);
    top.current?.scrollIntoView({ block: "start" });
  };

  if (state === "signed-out")
    return (
      <SurfaceCard className="grid gap-3">
        <p className="leading-relaxed">{t("membersOnly")}</p>
        <div className="flex flex-wrap gap-2">
          <Button asChild className="min-h-11">
            <Link href="/auth/signin?next=/community">
              <LogIn aria-hidden /> {t("signIn")}
            </Link>
          </Button>
          <Button asChild variant="outline" className="min-h-11">
            <Link href="/auth/signup">
              <UserPlus aria-hidden /> {t("signUp")}
            </Link>
          </Button>
        </div>
      </SurfaceCard>
    );
  if (state === "not-ready") return <EmptyState icon={<MessagesSquare />} title={t("notReady")} hint={t("notReadyHint")} />;

  return (
    <div ref={top} className="grid scroll-mt-20 grid-cols-[minmax(0,1fr)] gap-4">
      {care && <CareCard onClose={() => setCare(false)} />}
      {writing ? (
        <SurfaceCard>
          <PostForm
            key={writing === true ? "new" : writing.id}
            post={writing === true ? undefined : writing}
            onDone={(crisis) => {
              setWriting(false);
              setCare(crisis);
              void load(filter, 1);
            }}
            onCancel={() => setWriting(false)}
          />
        </SurfaceCard>
      ) : (
        <Button type="button" className="min-h-12 justify-self-start" onClick={() => setWriting(true)}>
          <PenLine aria-hidden /> {t("write")}
        </Button>
      )}

      <PillTabs<Filter> label={t("filter")} value={filter} onChange={(k) => show(k)} options={[{ value: "all", label: t("all") }, ...POST_KINDS.map((k) => ({ value: k, label: t(`kinds.${k}`) }))]} />

      {state === "failed" ? (
        <ErrorState onRetry={() => void load(filter, data?.page ?? 1)} />
      ) : state === "loading" ? (
        <ul aria-busy className="grid gap-3">
          {[0, 1, 2].map((i) => (
            <li key={i}>
              <Skeleton className="h-40 w-full rounded-2xl" />
            </li>
          ))}
        </ul>
      ) : data?.posts.length ? (
        <ul className="grid grid-cols-[minmax(0,1fr)] gap-3" data-testid="community-feed">
          {data.posts.map((p) => (
            <li key={p.id}>
              <PostCard post={p} onDeleted={() => void load(filter, data.page)} onCare={() => setCare(true)} onEdit={() => { setWriting(p); top.current?.scrollIntoView({ block: "start" }); }} />
            </li>
          ))}
        </ul>
      ) : (
        <EmptyState icon={<MessagesSquare />} title={t("none")} hint={t("noneHint")} />
      )}

      {state === "ready" && !!data?.muted && (
        <p className="flex flex-wrap items-center justify-center gap-x-2 text-sm text-muted-foreground">
          {t("hiddenMembers", { count: data.muted })}
          <Button type="button" variant="ghost" className="min-h-11" onClick={() => void act({ action: "unmute_all" }).then((res) => void (res.ok ? load(filter, 1) : toast.error(t("notSent"))), () => toast.error(t("notSent")))}>{t("unmuteAll")}</Button>
        </p>
      )}
      {state === "ready" && data && data.pages > 1 && (
        <nav aria-label={t("pages")} className="flex items-center justify-center gap-3">
          <Button type="button" variant="outline" className="min-h-11 min-w-11" disabled={data.page <= 1} onClick={() => show(filter, data.page - 1)} aria-label={t("newer")}>
            <ChevronRight aria-hidden className="ltr:rotate-180" />
          </Button>
          <span className="text-sm font-bold" aria-live="polite">{t("pageOf", { page: data.page, pages: data.pages })}</span>
          <Button type="button" variant="outline" className="min-h-11 min-w-11" disabled={data.page >= data.pages} onClick={() => show(filter, data.page + 1)} aria-label={t("older")}>
            <ChevronLeft aria-hidden className="ltr:rotate-180" />
          </Button>
        </nav>
      )}
    </div>
  );
}
