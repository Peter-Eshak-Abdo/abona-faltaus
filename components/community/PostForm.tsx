"use client";

import { useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { useCommunityError } from "@/components/community/use-community-error";
import PillTabs from "@/components/shell/PillTabs";
import { SectionHeading } from "@/components/shell/PageShell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { Link } from "@/i18n/navigation";
import { act } from "@/components/community/PostCard";
import { fits, LIMITS, POST_KINDS, type CommunityPost, type PostKind } from "@/lib/community";
import { sendOrQueue } from "@/lib/offline/background-sync";
import { toast } from "@/lib/toast";
import { useDraft } from "@/lib/use-draft";

type Draft = { kind: PostKind; title: string; body: string; anonymous: boolean };
const NOTHING: Draft = { kind: "discussion", title: "", body: "", anonymous: false };

/** A new post, or a change to one of the writer's own (which then waits for an admin again). */
export default function PostForm({ post, onDone, onCancel }: { post?: CommunityPost; onDone: (crisis: boolean) => void; onCancel: () => void }) {
  const t = useTranslations("Community");
  const locale = useLocale();
  const fail = useCommunityError();
  const [written, setDraft, clearDraft] = useDraft<Draft>(post ? `community-post-${post.id}` : "community-post", NOTHING);
  // The post as it stands until something is changed.
  const draft: Draft = post && !written.title && !written.body ? { kind: post.kind, title: post.title, body: post.body, anonymous: post.anonymous } : written;
  const [tried, setTried] = useState(false);
  const [busy, setBusy] = useState(false);
  const wrong = (field: "title" | "body") => tried && !fits(draft[field], LIMITS[field]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setTried(true);
    if (!fits(draft.title, LIMITS.title) || !fits(draft.body, LIMITS.body) || busy) return;
    setBusy(true);
    try {
      if (post) {
        const res = await act({ action: "edit", id: post.id, title: draft.title, body: draft.body });
        if (!res.ok) return await fail("edit post", res);
        clearDraft();
        toast.success(t("sentForReview"));
        return onDone(((await res.json()) as { crisis?: boolean }).crisis === true);
      }
      const result = await sendOrQueue({ kind: "community", url: "/api/community", body: { ...draft } });
      if (result.status === "refused") return await fail("send post", result.response);
      clearDraft();
      if (result.status === "queued") {
        toast.info(t("queued"));
        return onDone(false);
      }
      const { crisis } = (await result.response.json()) as { crisis?: boolean };
      toast.success(t("sentForReview"));
      onDone(crisis === true);
    } catch (err) {
      await fail("send post", err);
    } finally {
      setBusy(false);
    }
  };

  return (
    <form onSubmit={submit} noValidate className="grid grid-cols-[minmax(0,1fr)] gap-4">
      <SectionHeading hint={t("reviewNotice")}>{t(post ? "editPost" : "write")}</SectionHeading>
      {!post && <PillTabs<PostKind> label={t("kind")} value={draft.kind} onChange={(kind) => setDraft({ ...draft, kind, anonymous: kind === "prayer" ? draft.anonymous : false })} options={POST_KINDS.map((k) => ({ value: k, label: t(`kindsOne.${k}`) }))} />}
      <div className="grid gap-1">
        <label htmlFor="post-title" className="text-sm font-bold">{t("postTitle")}</label>
        <Input id="post-title" dir="auto" className="min-h-11 text-base" maxLength={LIMITS.title[1]} value={draft.title} onChange={(e) => setDraft({ ...draft, title: e.target.value })} aria-invalid={wrong("title")} aria-describedby={wrong("title") ? "post-title-error" : undefined} />
        {wrong("title") && <p id="post-title-error" role="alert" className="text-sm text-danger">{t("titleShort")}</p>}
      </div>
      <div className="grid gap-1">
        <label htmlFor="post-body" className="text-sm font-bold">{t("postBody")}</label>
        <textarea
          id="post-body"
          dir="auto"
          rows={6}
          maxLength={LIMITS.body[1]}
          value={draft.body}
          onChange={(e) => setDraft({ ...draft, body: e.target.value })}
          placeholder={t(`placeholders.${draft.kind}`)}
          aria-invalid={wrong("body")}
          aria-describedby="post-count"
          className="min-h-36 w-full rounded-xl border border-border bg-background p-3 text-base leading-relaxed text-foreground placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        />
        <p id="post-count" className="text-xs text-muted-foreground">{t("characters", { n: draft.body.length.toLocaleString(locale), max: LIMITS.body[1].toLocaleString(locale) })}</p>
        {wrong("body") && <p role="alert" className="text-sm text-danger">{t("bodyShort")}</p>}
      </div>
      {draft.kind === "prayer" && !post && (
        <label className="flex min-h-11 items-center gap-3 text-sm leading-relaxed">
          <Switch checked={draft.anonymous} onCheckedChange={(anonymous) => setDraft({ ...draft, anonymous })} />
          <span>{t("anonymous")}</span>
        </label>
      )}
      <p className="text-xs leading-relaxed text-muted-foreground">
        {t("privacyNotice")}{" "}
        <Link href="/community/guidelines" className="font-bold text-primary-readable underline underline-offset-4">{t("guidelines")}</Link>
      </p>
      <div className="flex flex-wrap gap-2">
        <Button type="submit" className="min-h-11" disabled={busy}>{busy ? t("sending") : t("send")}</Button>
        <Button type="button" variant="outline" className="min-h-11" onClick={() => { if (post) clearDraft(); onCancel(); }}>{t("cancel")}</Button>
      </div>
    </form>
  );
}
