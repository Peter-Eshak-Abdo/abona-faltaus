"use client";
import PageSkeleton, { SectionSkeleton } from "@/components/loading/PageSkeleton";
import PageHeader from "@/components/shell/PageHeader";
import { PageShell } from "@/components/shell/PageShell";
import { EmptyState } from "@/components/shell/States";
import { useDraft } from "@/lib/use-draft";
import { serverMessage } from "@/lib/error-message";
import { fetchWithTimeout } from "@/lib/fetch-timeout";
import { sendOrQueue } from "@/lib/offline/background-sync";
import UnavailableCard from "@/components/UnavailableCard";
import { copyWithToast } from "@/lib/share";
import { dateLocale } from "@/lib/date-locale";
import { useLocale, useTranslations } from "next-intl";

import { Link } from "@/i18n/navigation";
import React, { useState, useEffect, useMemo } from "react";
import { useParams } from "next/navigation";
import { motion } from "framer-motion";
import { cn } from "@/lib/utils";
import {
  ShieldCheck,
  Send,
  Loader2,
  Lock,
  HeartHandshake,
  CheckCircle2,
  HelpCircle,
  EyeOff,
  Link as LinkIcon,
  Plus,
  Trash2,
  MessageSquare,
  Clock,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Input } from "@/components/ui/input";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { toast } from "@/lib/toast";
import { supabase } from "@/lib/supabase";
import { fetchJsonOnce, invalidateFetchOnce } from "@/lib/dedupe-fetch";
import type { User } from "@supabase/supabase-js";
import { useModalA11y } from "@/lib/use-modal-a11y";

/** saraha_links row (public view: id/slug/title/description/is_active; owner view adds user_id). */
interface SarahaLink {
  id: string;
  slug: string;
  title: string;
  description?: string | null;
  is_active?: boolean;
  user_id?: string;
}

interface SarahaMessage {
  id: string;
  content: string;
  created_at: string;
}

// Background Theme Definitions
const SARAHA_THEMES = (tx: (key: string) => string) => ([
  { id: "orthodox-parchment", name: tx("papyrus"), bgClass: "bg-[#FAF9F5] text-stone-900", cardClass: "bg-white/95 border-[#D4AF37]/40 shadow-xl", accent: "#D4AF37" },
  { id: "sacred-burgundy", name: tx("monasticBurgundy"), bgClass: "bg-radial from-[#4A0012] via-[#240008] to-stone-950 text-stone-100", cardClass: "bg-[#33000C]/90 border-amber-500/40 text-stone-100 shadow-2xl", accent: "#E5A93C" },
  { id: "monastery-candle", name: tx("candlelight"), bgClass: "bg-radial from-amber-950/60 via-stone-950 to-black text-amber-50", cardClass: "bg-stone-900/90 border-amber-600/40 text-amber-100 shadow-2xl", accent: "#F59E0B" },
  { id: "celestial-blue", name: tx("iconSkyBlue"), bgClass: "bg-radial from-sky-950 via-slate-950 to-black text-sky-50", cardClass: "bg-slate-900/90 border-sky-500/40 text-sky-100 shadow-2xl", accent: "#38BDF8" },
  { id: "ancient-mosaic", name: tx("goldenMosaic"), bgClass: "bg-radial from-stone-900 via-stone-950 to-black text-stone-100", cardClass: "bg-stone-900/90 border-[#D4AF37]/50 text-stone-100 shadow-2xl", accent: "#EAB308" }
]);

export default function SarahaPage() {
  const tx = useTranslations("Saraha");
  const tr = useTranslations("Resilience");
  const tOutbox = useTranslations("Outbox");
  const locale = useLocale();
  const params = useParams();
  const slug = params?.slug as string | undefined;

  const [user, setUser] = useState<User | null>(null);
  const [authLoading, setAuthLoading] = useState(true);

  // حالة صفحة المخدوم (إرسال سؤال)
  const [linkData, setLinkData] = useState<SarahaLink | null>(null);
  const [loadingLink, setLoadingLink] = useState(false);
  const [questionText, setQuestionText, clearQuestion] = useDraft(`saraha_${slug ?? ""}`, "");
  const [linkFailed, setLinkFailed] = useState(false);
  const [linkAttempt, setLinkAttempt] = useState(0);
  const [isSending, setIsSending] = useState(false);
  const [isSentSuccess, setIsSentSuccess] = useState(false);
  // Honeypot: hidden from people (and from assistive tech); bots that fill every field get ignored.
  const [honeypot, setHoneypot] = useState("");

  // حالة لوحة تحكم الخادم (Dashboard)
  const [myLinks, setMyLinks] = useState<SarahaLink[]>([]);
  const [messages, setMessages] = useState<SarahaMessage[]>([]);
  const [selectedLinkId, setSelectedLinkId] = useState<string | null>(null);
  const [loadingDashboard, setLoadingDashboard] = useState(false);
  const [newSlug, setNewSlug] = useState("");
  const [newTitle, setNewTitle] = useState("");
  const [newDescription, setNewDescription] = useState("");
  const [selectedBgTheme, setSelectedBgTheme] = useState("orthodox-parchment");
  const [customThankYouMessage, setCustomThankYouMessage] = useState(tx("prayForOurServiceGodBless"));
  const [isCreatingLink, setIsCreatingLink] = useState(false);
  const [showCreateModal, setShowCreateModal] = useState(false);
  const createDialogRef = useModalA11y(() => setShowCreateModal(false), tx("createAQuestionsLink"));


  useEffect(() => {
    supabase.auth.getSession().then(({ data: { session } }) => {
      setUser(session?.user || null);
      setAuthLoading(false);
    });
  }, []);

  // جلب بيانات الرابط إذا كان هناك slug
  useEffect(() => {
    if (!slug) return;
    const controller = new AbortController();
    setLoadingLink(true);
    fetchWithTimeout(`/api/saraha?slug=${encodeURIComponent(slug)}`, { signal: controller.signal })
      .then((res) => res.json())
      .then((data) => {
        setLinkFailed(false);
        if (data.success && data.link) setLinkData(data.link);
      })
      .catch(() => {
        if (!controller.signal.aborted) setLinkFailed(true);
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoadingLink(false);
      });
    return () => controller.abort();
  }, [slug, linkAttempt]);

  // جلب بيانات الخادم إذا كان مسجلاً وبدون slug
  const fetchServantDashboard = async (userId: string, targetLinkId?: string | null) => {
    setLoadingDashboard(true);
    try {
      // The server derives the inbox owner from the session; userId only keys the client cache.
      const queryParam = targetLinkId ? `&linkId=${encodeURIComponent(targetLinkId)}` : "";
      const data = await fetchJsonOnce<{ success?: boolean; links?: SarahaLink[]; messages?: SarahaMessage[] }>(
        `/api/saraha?mine=1${queryParam}#${userId}`,
      );
      if (data.success) {
        setMyLinks(data.links || []);
        setMessages(data.messages || []);
      }
    } catch (err) {
      console.error("Dashboard error:", err);
    } finally {
      setLoadingDashboard(false);
    }
  };

  useEffect(() => {
    if (!slug && user?.id) {
      fetchServantDashboard(user.id, selectedLinkId);
    }
  }, [slug, user?.id, selectedLinkId]);

  // إرسال السؤال السري المجهول
  const handleSendQuestion = async (e?: React.FormEvent) => {
    e?.preventDefault();
    if (isSending) return;
    if (!questionText.trim()) {
      toast.error(tx("pleaseWriteYourQuestionFirst"));
      return;
    }

    if (!linkData) return;

    setIsSending(true);
    try {
      const result = await sendOrQueue({ kind: "saraha", url: "/api/saraha", body: { action: "send_message", linkId: linkData.id, content: questionText.trim(), website: honeypot } });
      if (result.status === "queued") {
        setIsSentSuccess(true);
        clearQuestion();
        toast.success(tOutbox("queued"));
        return;
      }
      const data = await result.response.json();
      if (result.status === "sent" && data.success) {
        setIsSentSuccess(true);
        clearQuestion();
        toast.success(tx("yourQuestionWasSentAnonymously"));
      } else {
        toast.error(serverMessage(data.error, tx("theQuestionCouldNotBeSent")));
      }
    } catch {
      toast.error(tr("keptDraft"), { duration: 15_000, action: { label: tr("retry"), onClick: () => void handleSendQuestion() } });
    } finally {
      setIsSending(false);
    }
  };

  // إنشاء رابط صراحة جديد للخادم
  const handleCreateLink = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newSlug.trim()) {
      toast.error(tx("pleaseWriteTheLinkNameIn"));
      return;
    }

    if (!user) {
      toast.error(tx("signInAsAServantTo"));
      return;
    }

    setIsCreatingLink(true);
    try {
      const metaPayload = JSON.stringify({
        bgTheme: selectedBgTheme,
        thankYou: customThankYouMessage.trim() || tx("prayForOurServiceGodBless"),
      });
      const combinedDesc = `${newDescription.trim() || tx("writeYourQuestionFreelyYourIdentity")}:::meta:${metaPayload}`;

      const res = await fetchWithTimeout("/api/saraha", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "create_link",
          slug: newSlug.trim(),
          title: newTitle.trim() || tx("serviceQuestionsBox"),
          description: combinedDesc,
        }),
      });

      const data = await res.json();
      if (res.ok && data.success) {
        toast.success(tx("yourLinkWasCreated"));
        setShowCreateModal(false);
        setNewSlug("");
        setNewTitle("");
        setNewDescription("");
        invalidateFetchOnce("/api/saraha?mine=1");
        fetchServantDashboard(user.id);
      } else {
        toast.error(serverMessage(data.error, tx("theLinkCouldNotBeCreated")));
      }
    } catch {
      toast.error(tx("somethingWentWrongWhileCreatingThe"));
    } finally {
      setIsCreatingLink(false);
    }
  };

  const copyShareLink = (s: string) => {
    const fullUrl = `${window.location.origin}/saraha/${s}`;
    void copyWithToast(fullUrl, tx("linkCopiedReadyToShare"));
  };

  const handleDeleteMessage = async (messageId: string) => {
    if (!user) return;
    if (!confirm(tx("deleteThisQuestion"))) return;
    try {
      const res = await fetchWithTimeout("/api/saraha", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "delete_message",
          messageId,
        }),
      });
      if (res.ok) {
        invalidateFetchOnce("/api/saraha?mine=1");
        setMessages((prev) => prev.filter((m) => m.id !== messageId));
        toast.success(tx("questionDeleted"));
      }
    } catch {
      toast.error(tx("itCouldNotBeDeleted"));
    }
  };

  const respondentMeta = useMemo(() => {
    let desc = linkData?.description || "";
    let themeId = "orthodox-parchment";
    let thankYou = tx("prayForOurServiceGodBless");
    if (desc.includes(":::meta:")) {
      const parts = desc.split(":::meta:");
      desc = parts[0].trim();
      try {
        const meta = JSON.parse(parts[1]);
        if (meta.bgTheme) themeId = meta.bgTheme;
        if (meta.thankYou) thankYou = meta.thankYou;
      } catch {}
    }
    const themeObj = SARAHA_THEMES(tx).find((t) => t.id === themeId) || SARAHA_THEMES(tx)[0];
    return { desc, themeObj, thankYou };
  }, [linkData, tx]);

  // ==========================================
  // 1. عرض صفحة المخدوم (إرسال السؤال السري)
  // ==========================================
  if (slug) {
    if (loadingLink) {
      return <PageSkeleton variant="form" width="sm" title={tx("openingTheQuestionsBox")} />;
    }

    if (!linkData) {
      return <UnavailableCard what="question" reason={linkFailed ? "offline" : "missing"} onRetry={() => setLinkAttempt((n) => n + 1)} />;
    }

    return (
      <div className={cn("min-h-screen py-4 px-2 flex flex-col items-center justify-center relative transition-colors duration-500", respondentMeta.themeObj.bgClass)}>
        {/* Background ambient glow */}
        <div className="absolute inset-0 bg-radial via-transparent to-transparent pointer-events-none" />

        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          className="relative z-10 w-full max-w-lg"
        >
          {/* Header Card */}
          <Card className={cn("rounded-2xl shadow-sm overflow-hidden text-center transition-all", respondentMeta.themeObj.cardClass)}>
            <CardHeader className="px-4 pb-2 pt-5">
              <div className="mx-auto w-12 h-12 rounded-2xl bg-primary/10 text-primary-readable flex items-center justify-center mb-3">
                <ShieldCheck className="size-5" />
              </div>
              <CardTitle className="text-xl font-bold tracking-tight">
                {linkData.title}
              </CardTitle>
              <CardDescription className="mt-2 text-sm leading-relaxed text-inherit">
                {respondentMeta.desc}
              </CardDescription>

              {/* Privacy Guarantee Badge */}
              <div className="mt-2 inline-flex items-center gap-2 px-4 py-2 rounded-full bg-success/10 border border-success/30 text-success text-xs font-semibold">
                <EyeOff className="size-6" />
                <span>{tx("youAreAnonymousTheServantNever")}</span>
              </div>
            </CardHeader>

            <CardContent className="p-6">
              {isSentSuccess ? (
                <motion.div
                  initial={{ scale: 0.9, opacity: 0 }}
                  animate={{ scale: 1, opacity: 1 }}
                  className="py-8 space-y-4 text-center"
                >
                  <div className="w-20 h-20 mx-auto rounded-full bg-success/10 text-success flex items-center justify-center shadow-sm">
                    <CheckCircle2 className="size-5" />
                  </div>
                  <h3 className="text-lg font-bold">
                    {tx("yourQuestionHasReachedTheServant")}
                  </h3>

                  {/* Servant Custom Thank You / Blessing */}
                  <div className="p-2 rounded-2xl bg-primary/10 border border-primary/30 text-xs leading-relaxed font-semibold max-w-sm mx-auto text-primary-readable shadow-xs">
                    <p className="mb-4 text-xs font-black uppercase opacity-75">{tx("aMessageFromTheServant")}</p>
                    <p className="text-sm font-serif">"{respondentMeta.thankYou}"</p>
                  </div>

                  <p className="text-xs text-muted-foreground max-w-xs mx-auto">
                    {tx("thankYouForYourTrustThe")}
                  </p>
                  <Button
                    onClick={() => setIsSentSuccess(false)}
                    variant="outline"
                    className="rounded-xl text-xs font-bold mt-4 border-border"
                  >
                    {tx("sendAnotherQuestion")}
                  </Button>
                </motion.div>
              ) : (
                <form onSubmit={handleSendQuestion} className="space-y-4 text-start">
                  <input
                    type="text"
                    name="website"
                    tabIndex={-1}
                    autoComplete="off"
                    aria-hidden="true"
                    value={honeypot}
                    onChange={(e) => setHoneypot(e.target.value)}
                    className="absolute -start-[9999px] h-px w-px opacity-0"
                  />
                  <div>
                    <label htmlFor="saraha-question" className="block text-xs font-bold mb-2">
                      {tx("writeYourQuestionHere")}
                    </label>
                    <Textarea
                      id="saraha-question"
                      value={questionText}
                      onChange={(e) => setQuestionText(e.target.value)}
                      placeholder={tx("writeWhateverIsOnYourHeart")}
                      className="min-h-36 rounded-2xl p-4 leading-relaxed"
                    />
                  </div>

                  <div className="flex items-center justify-between text-xs text-muted-foreground pt-2">
                    <span className="flex items-center gap-1">
                      <Lock className="size-6" />
                      {tx("anonymous")}
                    </span>
                    <span>{tx("charsN", { count: questionText.length })}</span>
                  </div>

                  <Button
                    type="submit"
                    disabled={isSending || !questionText.trim()}
                    className="w-full bg-primary hover:bg-primary/90 text-primary-foreground "
                  >
                    {isSending ? (
                      <>
                        <Loader2 className="size-5 animate-spin" />
                        <span>{tx("sending")}</span>
                      </>
                    ) : (
                      <>
                        <Send className="size-5" />
                        <span>{tx("sendAnonymously")}</span>
                      </>
                    )}
                  </Button>
                </form>
              )}
            </CardContent>
          </Card>
        </motion.div>
      </div>
    );
  }

  // ==========================================
  // 2. عرض لوحة تحكم الخادم (إنشاء الروابط والاطلاع على الأسئلة)
  // ==========================================
  if (authLoading) {
    return <PageSkeleton variant="list" title={tx("anonymousQuestionsDashboard")} />;
  }

  if (!user) {
    return (
      <>
        <PageHeader title={tx("anAnonymousBoxForYourClass")} width="md" />
        <PageShell width="md">
          <EmptyState
            icon={<HeartHandshake />}
            title={tx("anAnonymousBoxForYourClass")}
            hint={tx("createYourOwnLinkAndShare")}
            action={
              <Button asChild>
                <Link href="/auth/signin">{tx("signInAsAServantTo2")}</Link>
              </Button>
            }
          />
        </PageShell>
      </>
    );
  }

  return (
    <>
      <PageHeader
        title={tx("anonymousQuestionsDashboard")}
        subtitle={tx("receiveYourClassSQuestionsWithout")}
        actions={
          <Button onClick={() => setShowCreateModal(true)} aria-label={tx("newQuestionsLink")} className="size-11 rounded-full px-0 sm:w-auto sm:px-4">
            <Plus aria-hidden /> <span className="hidden sm:inline">{tx("newQuestionsLink")}</span>
          </Button>
        }
      />
      <PageShell>
      {/* Grid: Left Links, Right Received Questions */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        {/* Active Links Box */}
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold text-foreground flex items-center gap-2">
              <LinkIcon className="size-5 text-primary-readable" />
              <span>{tx("yourLinks")}</span>
            </h2>
            {myLinks.length > 0 && (
              <button
                onClick={() => setSelectedLinkId(null)}
                className={`text-xs font-bold px-1.5 py-0.5 rounded-lg transition ${selectedLinkId === null
                    ? "bg-primary text-primary-foreground"
                    : "bg-muted text-muted-foreground"
                  }`}
              >
                {tx("all")}
              </button>
            )}
          </div>

          {myLinks.length === 0 ? (
            <EmptyState
              icon={<LinkIcon />}
              title={tx("youHaveNoLinksYet")}
              action={<Button onClick={() => setShowCreateModal(true)}>{tx("createYourFirstLink")}</Button>}
            />
          ) : (
            <div className="space-y-2">
              {myLinks.map((lnk) => {
                const isSelected = selectedLinkId === lnk.id;
                return (
                  <Card
                    key={lnk.id}
                    onClick={() => setSelectedLinkId(lnk.id)}
                    className={`rounded-2xl p-3 transition cursor-pointer border ${isSelected
                        ? "border-primary bg-primary/10 ring-1 ring-ring"
                        : "border-border bg-card hover:border-primary"
                      } shadow-xs`}
                  >
                    <div className="flex items-center justify-between mb-2">
                      <h3 className="text-xs font-bold text-primary-readable truncate">{lnk.title}</h3>
                      <Badge variant="outline" className={`text-xs ${isSelected ? "text-primary-readable border-primary" : "text-success border-success/30"}`}>
                        {isSelected ? tx("selected") : tx("active")}
                      </Badge>
                    </div>
                    <p className="text-xs font-mono text-muted-foreground bg-muted p-2 rounded-lg truncate mb-2">
                      /saraha/{lnk.slug}
                    </p>
                    <div className="flex gap-2" onClick={(e) => e.stopPropagation()}>
                      <Button
                        onClick={() => copyShareLink(lnk.slug)}
                        className="w-full bg-muted hover:bg-primary/15 text-foreground rounded-xl text-xs font-bold"
                      >
                        {tx("copyLinkToShare")}
                      </Button>
                    </div>
                  </Card>
                );
              })}
            </div>
          )}
        </div>

        {/* Received Questions Stream */}
        <div className="md:col-span-2 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold text-foreground flex items-center gap-2">
              <MessageSquare className="size-5 text-primary-readable" />
              <span>{tx("inboxN", { count: messages.length })}</span>
            </h2>
          </div>

          {loadingDashboard ? (
            <SectionSkeleton variant="list" count={4} label={tx("loadingQuestions")} />
          ) : messages.length === 0 ? (
            <EmptyState icon={<HelpCircle />} title={tx("noQuestionsYet")} hint={tx("copyTheLinkAndShareIt")} />
          ) : (
            <div className="space-y-4">
              {messages.map((msg) => (
                <Card key={msg.id} className="rounded-2xl border-border bg-card shadow-xs overflow-hidden">
                  <div className="p-4 border-b border-border flex items-center justify-between bg-primary/10 text-xs">
                    <span className="flex items-center gap-1 text-muted-foreground">
                      <Clock className="size-6" />
                      {new Date(msg.created_at).toLocaleString(dateLocale(locale), {
                        day: "numeric",
                        month: "short",
                        year: "numeric",
                        hour: "2-digit",
                        minute: "2-digit",
                      })}
                    </span>
                    <button
                      onClick={() => handleDeleteMessage(msg.id)}
                      className="text-muted-foreground hover:text-danger p-1 transition"
                      title={tx("deleteMessage")}
                    >
                      <Trash2 className="size-5" />
                    </button>
                  </div>
                  <div className="p-6">
                    <p className="text-sm leading-relaxed text-foreground font-sans">
                      {msg.content}
                    </p>
                  </div>
                </Card>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Modal: Create New Saraha Link */}
      {showCreateModal && (
        <div ref={createDialogRef} className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-card rounded-2xl max-w-md w-full p-6 shadow-sm border border-border space-y-4">
            <h3 className="text-base font-bold text-primary-readable">
              {tx("createANewQuestionsLink")}
            </h3>

            <form onSubmit={handleCreateLink} className="space-y-4 text-right">
              <div>
                <label className="block text-xs font-bold text-foreground mb-1">
                  {tx("boxTitle")}
                </label>
                <Input
                  value={newTitle}
                  onChange={(e) => setNewTitle(e.target.value)}
                  placeholder={tx("eGSecondaryClassQuestions")}
                  className="rounded-xl text-xs"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-foreground mb-1">
                  {tx("uniqueLinkNameSlugInEnglish")}
                </label>
                <Input
                  value={newSlug}
                  onChange={(e) => setNewSlug(e.target.value)}
                  placeholder={tx("eGYouthQnaOrAbona")}
                  className="rounded-xl text-xs font-mono text-left"
                  dir="ltr"
                />
                <p className="text-xs text-muted-foreground mt-4 bg-primary/10 p-6 rounded-xl border border-primary/30 leading-relaxed">
                  💡 <strong>{tx("whatIsTheSlugUniqueName")}</strong><br />
                  {tx("slugHelp", { example: "/saraha/shabab" })}
                </p>
              </div>

              <div>
                <label className="block text-xs font-bold text-foreground mb-2">
                  {tx("messageToYourClassOptional")}
                </label>
                <Textarea
                  value={newDescription}
                  onChange={(e) => setNewDescription(e.target.value)}
                  placeholder={tx("writeYourQuestionFreelyTheServant")}
                  className="rounded-xl text-xs resize-none min-h-[50px]"
                />
              </div>

              {/* Orthodox Background Theme Selector */}
              <div>
                <label className="block text-xs font-bold text-foreground mb-4">
                  {tx("chooseThePageSLook")}
                </label>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                  {SARAHA_THEMES(tx).map((theme) => (
                    <button
                      key={theme.id}
                      type="button"
                      onClick={() => setSelectedBgTheme(theme.id)}
                      className={cn(
                        "p-4 rounded-xl text-right text-xs font-bold border transition flex flex-col justify-between h-16",
                        selectedBgTheme === theme.id
                          ? "border-primary bg-primary/10 ring-2 ring-ring"
                          : "border-border hover:bg-muted"
                      )}
                    >
                      <span className="text-xs leading-tight">{theme.name}</span>
                      <div className="flex items-center gap-4">
                        <span className="w-12 h-12 rounded-full border border-border" style={{ backgroundColor: theme.accent }} />
                        {selectedBgTheme === theme.id && <span className="text-xs text-primary-readable font-bold">{tx("chosen")}</span>}
                      </div>
                    </button>
                  ))}
                </div>
              </div>

              {/* Custom Thank You / Blessing after submission */}
              <div>
                <label className="block text-xs font-bold text-foreground mb-2">
                  {tx("messageShownAfterAQuestionIs")}
                </label>
                <Input
                  value={customThankYouMessage}
                  onChange={(e) => setCustomThankYouMessage(e.target.value)}
                  placeholder={tx("eGPrayForOurService")}
                  className="rounded-xl text-xs"
                />
              </div>

              <div className="flex gap-2 pt-2">
                <Button
                  type="submit"
                  disabled={isCreatingLink || !newSlug.trim()}
                  className="w-full bg-primary hover:bg-primary/90 text-primary-foreground rounded-xl text-xs font-bold"
                >
                  {isCreatingLink ? tx("creating") : tx("createTheLink")}
                </Button>
                <Button
                  type="button"
                  onClick={() => setShowCreateModal(false)}
                  variant="outline"
                  className="w-auto rounded-xl text-xs"
                >
                  {tx("cancel")}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}
      </PageShell>
    </>
  );
}
