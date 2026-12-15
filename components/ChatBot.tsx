"use client";
import { copyText } from "@/lib/share";
import { Link } from "@/i18n/navigation";
import { labelFor } from "@/lib/labels";
import { useLocale, useTranslations } from "next-intl";
import React, { useRef, useEffect, useState, useCallback } from "react";
import { useSearchParams } from "next/navigation";
import { supabase } from "@/lib/supabase";
import { sanitizeHtml } from "@/lib/sanitize-html";
import { Send, Sparkles, Plus, PanelRight, Square, Copy, Check, BookOpen } from "lucide-react";
import { cn } from "@/lib/utils";
import { motion, AnimatePresence } from "framer-motion";
import { ScrollArea } from "@radix-ui/react-scroll-area";
import { Button } from "react-day-picker";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import TextareaAutosize from "react-textarea-autosize";
import BackButton from "@/components/navigation/BackButton";
import { toast } from "sonner";
import { ORTHODOX_SUB_BOTS, SubBotPersona, getSubBotById } from "@/lib/orthodox-subbots";
import PersonaSelector from "@/components/chat/PersonaSelector";
import OfflineAiNotice from "@/components/OfflineAiNotice";
import { useOnlineStatus } from "@/lib/use-stored-state";

const TypingIndicator = () => (
  <motion.div
    initial={{ opacity: 0, y: 10 }}
    animate={{ opacity: 1, y: 0 }}
    className="flex gap-4 p-4 bg-[#f0eded] rounded-full w-fit shadow-sm border border-[#dcc0c1]/20 mt-4"
  >
    <motion.div className="w-8 h-8 bg-[#4a0012]/40 rounded-full" animate={{ y: [0, -5, 0] }} transition={{ duration: 0.6, repeat: Infinity, delay: 0 }} />
    <motion.div className="w-8 h-8 bg-[#4a0012]/40 rounded-full" animate={{ y: [0, -5, 0] }} transition={{ duration: 0.6, repeat: Infinity, delay: 0.2 }} />
    <motion.div className="w-8 h-8 bg-[#4a0012]/40 rounded-full" animate={{ y: [0, -5, 0] }} transition={{ duration: 0.6, repeat: Infinity, delay: 0.4 }} />
  </motion.div>
);

interface UserProfile {
  id: string;
  full_name: string;
  avatar_url: string | null;
  email: string;
  updated_at: string;
}

interface Conversation {
  id: string;
  title: string;
  created_at?: string;
}

interface ChatSource {
  n: number;
  author: string;
  work: string;
  ref?: string;
  category: string;
}

interface ChatMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  sources?: ChatSource[];
}

/** Turns the route's base64 UTF-8 JSON header back into sources (ignores anything malformed). */
function decodeSources(header: string | null): ChatSource[] {
  if (!header) return [];
  try {
    const bytes = Uint8Array.from(atob(header), (c) => c.charCodeAt(0));
    const parsed: unknown = JSON.parse(new TextDecoder().decode(bytes));
    return Array.isArray(parsed) ? (parsed as ChatSource[]).filter((s) => s && typeof s.author === "string") : [];
  } catch {
    return [];
  }
}

/** The API's own error text (Arabic, shown in the Arabic UI), else a localized one by status. */
async function apiErrorText(response: Response, locale: string, fallback: { tooMany: string; failed: string }): Promise<string> {
  if (locale === "ar") try {
    const data: unknown = await response.json();
    if (data && typeof data === "object" && typeof (data as { error?: unknown }).error === "string") {
      return (data as { error: string }).error;
    }
  } catch {
    // not JSON
  }
  return response.status === 429 ? fallback.tooMany : fallback.failed;
}

function htmlToText(html: string): string {
  const doc = new DOMParser().parseFromString(html.replace(/<br\s*\/?>/gi, "\n"), "text/html");
  return doc.body.textContent ?? "";
}

/** Conversation turns sent to the API (the server trims again; this keeps requests small). */
const HISTORY_SENT = 12;
/** The open conversation, per account, so a reload or a killed app does not lose it. */
const openChatKey = (userId: string) => `chat_open_${userId}`;
const OPEN_CHAT_MESSAGES = 60;

function CopyButton({ html }: { html: string }) {
  const t = useTranslations("Chat");
  const [copied, setCopied] = useState(false);
  return (
    <button
      type="button"
      onClick={async () => {
        if (!(await copyText(htmlToText(html)))) {
          toast.error(t("copyFailed"));
          return;
        }
        setCopied(true);
        setTimeout(() => setCopied(false), 1500);
      }}
      className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs text-stone-600 hover:bg-stone-100 dark:text-zinc-300 dark:hover:bg-zinc-800"
      aria-label={t("copyAnswer")}
    >
      {copied ? <Check size={14} /> : <Copy size={14} />}
      <span>{copied ? t("copied") : t("copy")}</span>
    </button>
  );
}

export default function ChatBot() {
  const t = useTranslations("Chat");
  const locale = useLocale();
  const searchParams = useSearchParams();
  const [user, setUser] = useState<UserProfile | null>(null);
  const endRef = useRef<HTMLDivElement>(null);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [convId, setConvId] = useState<string | null>(null);
  const [convs, setConvs] = useState<Conversation[]>([]);

  // إدارة البوت المتخصص المختار
  const [selectedBotId, setSelectedBotId] = useState<string>("general-abona");
  const currentPersona = getSubBotById(selectedBotId);

  // إدارة الرسائل والـ Loading يدوياً لضمان الاستقرار
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [isStreaming, setIsStreaming] = useState(false);
  const abortRef = useRef<AbortController | null>(null);
  const sendingRef = useRef(false);
  const online = useOnlineStatus();

  // مراقبة الـ query param لو جاي من صفحة ثانية زي الكتاب المقدس أو الرابط لبوت معين
  useEffect(() => {
    const promptParam = searchParams.get("prompt");
    const botParam = searchParams.get("bot");
    if (promptParam) {
      setInput(promptParam);
    }
    if (botParam && ORTHODOX_SUB_BOTS.some((b) => b.id === botParam)) {
      setSelectedBotId(botParam);
    }
  }, [searchParams]);

  // جلب المحادثات مع كاش محلي للأوفلاين
  const fetchConversations = useCallback(async (userId: string) => {
    const CACHE_KEY = `chat_convs_${userId}`;
    try {
      if (!navigator.onLine) {
        // أوفلاين: قراءة من localStorage
        const cached = localStorage.getItem(CACHE_KEY);
        if (cached) setConvs(JSON.parse(cached));
        return;
      }
      const { data } = await supabase
        .from("conversations")
        .select("*")
        .eq("user_id", userId)
        .order("created_at", { ascending: false })
        .limit(100);
      if (data) {
        setConvs(data);
        localStorage.setItem(CACHE_KEY, JSON.stringify(data)); // حفظ للأوفلاين
      }
    } catch {
      // fallback للكاش
      const cached = localStorage.getItem(CACHE_KEY);
      if (cached) setConvs(JSON.parse(cached));
    }
  }, []);

  useEffect(() => {
    supabase.auth.getSession().then(({ data: { session } }) => {
      if (session?.user) {
        setUser({
          id: session.user.id,
          full_name: session.user.user_metadata?.full_name || "",
          avatar_url: session.user.user_metadata?.avatar_url || null,
          email: session.user.email || "",
          updated_at: session.user.updated_at || "",
        });
        fetchConversations(session.user.id);
      } else {
        setUser(null);
      }
    });

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) => {
      if (session?.user) {
        setUser({
          id: session.user.id,
          full_name: session.user.user_metadata?.full_name || "",
          avatar_url: session.user.user_metadata?.avatar_url || null,
          email: session.user.email || "",
          updated_at: session.user.updated_at || "",
        });
        fetchConversations(session.user.id);
      } else {
        setUser(null);
      }
    });

    return () => subscription.unsubscribe();
  }, [fetchConversations]);

  const userId = user?.id ?? null;
  const [restoredFor, setRestoredFor] = useState<string | null>(null);
  if (userId && restoredFor !== userId) {
    // Adjusting state during render (not in an effect): the first paint after sign-in already has the messages.
    setRestoredFor(userId);
    try {
      const saved = JSON.parse(localStorage.getItem(openChatKey(userId)) ?? "null") as { convId: string | null; messages: ChatMessage[] } | null;
      if (saved && Array.isArray(saved.messages) && messages.length === 0) {
        setMessages(saved.messages);
        setConvId(saved.convId ?? null);
      }
    } catch {
      // corrupt entry: start with an empty chat
    }
  }
  useEffect(() => {
    if (!userId || restoredFor !== userId || isLoading || isStreaming) return;
    try {
      if (messages.length === 0) localStorage.removeItem(openChatKey(userId));
      else localStorage.setItem(openChatKey(userId), JSON.stringify({ convId, messages: messages.slice(-OPEN_CHAT_MESSAGES) }));
    } catch {
      // storage full: the server copy remains
    }
  }, [userId, restoredFor, convId, messages, isLoading, isStreaming]);

  const startNewChat = () => {
    abortRef.current?.abort();
    setMessages([]);
    setConvId(null);
    setSheetOpen(false);
  };

  const handleSelect = async (id: string) => {
    setConvId(id);
    setSheetOpen(false);
    setIsLoading(true);
    const { data: msgs } = await supabase
      .from("messages")
      .select("*")
      .eq("conversation_id", id)
      .order("created_at", { ascending: true })
      .limit(500);

    if (msgs) {
      setMessages(msgs.map((m) => ({ id: m.id, role: m.role, content: m.content })));
    }
    setIsLoading(false);
  };

  // --- الإرسال: يُستخدم من النموذج ومن الاقتراحات ---
  const sendText = async (raw: string) => {
    const text = raw.trim();
    if (!text || isLoading || !user || sendingRef.current) return;

    if (!navigator.onLine) {
      toast.error(t("offlineTitle"), {
        description: t("offlineBody"),
        duration: 5000,
      });
      return;
    }

    sendingRef.current = true;
    setIsLoading(true);
    const userMsg: ChatMessage = { id: Date.now().toString(), role: "user", content: text };
    const history = [...messages, userMsg].slice(-HISTORY_SENT);
    setMessages((prev) => [...prev, userMsg]);
    setInput("");

    const controller = new AbortController();
    abortRef.current = controller;
    const aiMsgId = (Date.now() + 1).toString();
    let aiContent = "";
    let currentCid = convId;

    try {
      // 1. محادثة جديدة في Supabase
      if (!currentCid) {
        const { data: newConv } = await supabase
          .from("conversations")
          .insert([{ user_id: user.id, title: text.slice(0, 40) }])
          .select("id")
          .single();
        if (newConv) {
          currentCid = newConv.id;
          setConvId(currentCid);
          fetchConversations(user.id);
        }
      }

      // 2. حفظ رسالة المستخدم
      if (currentCid) await supabase.from("messages").insert([{ conversation_id: currentCid, role: "user", content: text }]);

      // 3. طلب الإجابة (Streaming)
      const response = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        signal: controller.signal,
        body: JSON.stringify({
          botId: selectedBotId,
          messages: history.map((m) => ({ role: m.role, content: m.content })),
        }),
      });

      if (!response.ok || !response.body) {
        toast.error(await apiErrorText(response, locale, { tooMany: t("tooMany"), failed: t("answerFailed") }));
        return;
      }

      const sources = decodeSources(response.headers.get("X-Chat-Sources"));
      setMessages((prev) => [...prev, { id: aiMsgId, role: "assistant", content: "", sources }]);
      setIsStreaming(true);

      // 4. قراءة الـ Stream (stream: true يحافظ على الحروف العربية المقسومة بين دفعتين)
      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        aiContent += decoder.decode(value, { stream: true });
        setMessages((prev) => prev.map((m) => (m.id === aiMsgId ? { ...m, content: aiContent } : m)));
      }
      aiContent += decoder.decode();
    } catch (err) {
      if ((err as { name?: string })?.name !== "AbortError") {
        toast.error(t("interrupted"));
      }
    } finally {
      // 5. حفظ الرد (حتى لو أوقفه المستخدم) — لا نحفظ رداً فارغاً
      if (aiContent.trim() && currentCid) {
        await supabase.from("messages").insert([{ conversation_id: currentCid, role: "assistant", content: aiContent }]);
      }
      abortRef.current = null;
      sendingRef.current = false;
      setIsStreaming(false);
      setIsLoading(false);
    }
  };

  const onFormSubmit = (e: { preventDefault: () => void }) => {
    e.preventDefault();
    void sendText(input);
  };

  const stopAnswer = () => abortRef.current?.abort();

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  const handleSuggestionClick = (suggestion: string) => {
    if (!user) {
      toast.error(t("signInFirst"));
      return;
    }
    void sendText(suggestion);
  };

  const handleSelectPersona = (bot: SubBotPersona) => {
    setSelectedBotId(bot.id);
    toast.success(t("switchedTo", { name: labelFor(bot.name, locale) }));
  };

  return (
    <div className="flex flex-col h-full w-full relative overflow-hidden bg-[#fcf9f850]" style={{ fontFamily: "'Plus Jakarta Sans', sans-serif" }}>

      {/* --- Sidebar المحادثات (Sheet) --- */}
      <Sheet open={sheetOpen} onOpenChange={setSheetOpen}>
        <SheetContent side="right" className="w-64 p-0 flex flex-col">
          <SheetHeader className="p-3 border-b bg-amber-50">
            <SheetTitle className="text-right text-amber-900 font-bold pb-4">{t("previousChats")}</SheetTitle>
            <Button onClick={startNewChat} className="w-full mt-4 border-amber-200 text-amber-800 float-end">
              <Plus size={5} className="ml-4" /> {t("newChat")}
            </Button>
          </SheetHeader>
          <ScrollArea className="flex-1">
            {convs.map((c) => (
              <button type="button" key={c.id} onClick={() => handleSelect(c.id)} aria-current={convId === c.id ? "true" : undefined} className={cn("block w-full p-4 border-b cursor-pointer text-start text-sm hover:bg-gray-50 transition-colors", convId === c.id && "bg-amber-100")}>
                {c.title}
              </button>
            ))}
          </ScrollArea>
        </SheetContent>
      </Sheet>

      {/* --- Header المحادثة --- */}
      <div className="flex-none border-b border-[#dcc0c1]/40 bg-[#fbf9f6]/95 dark:bg-zinc-950/90 backdrop-blur-md px-2 sm:px-4 py-2 flex items-center justify-between z-10 shadow-xs gap-2">
        <div className="flex items-center gap-2">
          <BackButton iconSize={18} title={t("back")} />
          <PersonaSelector
            selectedBotId={selectedBotId}
            onSelectBot={handleSelectPersona}
          />
        </div>

        <div className="flex items-center gap-2">
          <Link
            href="/icon-generator"
            className="flex items-center gap-2 bg-amber-500/10 hover:bg-amber-500/20 text-amber-900 dark:text-amber-200 border border-amber-500/30 px-2 py-2 rounded-xl text-xs font-bold transition-all shadow-2xs"
            title={t("iconTitle")}
          >
            <Sparkles size={14} className="text-amber-600 dark:text-amber-400" />
            <span className="hidden sm:inline">{t("icons")}</span>
          </Link>
          <button
            onClick={() => setSheetOpen(true)}
            className="p-2 flex items-center justify-center rounded-xl text-[#564243] dark:text-zinc-400 hover:bg-stone-200/60 dark:hover:bg-zinc-800 transition-colors"
            title={t("history")}
          >
            <PanelRight size={18} />
          </button>
        </div>
      </div>

      {/* --- منطقة الرسائل --- */}
      <div
        data-page-main
        className="flex-1 overflow-y-auto px-4 sm:px-6 md:px-8 py-4 flex flex-col gap-4 relative z-10"
        id="chat-messages"
        role="log"
        aria-live="polite"
        aria-relevant="additions"
        aria-busy={isStreaming}
        aria-label={t("conversation")}
      >
        <p className="sr-only" role="status" aria-live="polite">
          {isLoading && !isStreaming ? t("preparing") : isStreaming ? t("writing") : ""}
        </p>
        {/* خلفية مزخرفة شفافة */}
        <div className="absolute inset-0 pointer-events-none overflow-hidden z-[-1] opacity-30 mix-blend-multiply">
          <div className="absolute -top-10 -right-10 w-64 h-64 bg-amber-200/30 rounded-full blur-3xl"></div>
          <div className="absolute top-1/3 -left-10 w-48 h-48 bg-[#4a0012]/10 rounded-full blur-3xl"></div>
        </div>

        <AnimatePresence>
          {!user && (
            <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="my-2 mx-auto p-4 bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800/50 rounded-2xl text-center max-w-md shadow-sm z-20">
              <p className="text-amber-900 dark:text-amber-200 font-bold text-sm mb-2">{t("signInIntro")}</p>
              <Link href="/auth/signin" className="inline-block bg-[#4a0012] hover:bg-[#6b1124] text-white font-bold px-4 py-2 rounded-xl text-xs transition-all shadow-md">
                {t("signIn")}
              </Link>
            </motion.div>
          )}

          {messages.length === 0 && user && (
            // رسالة ترحيب أولية مخصصة للشخصية المختارة
            <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="flex flex-col items-center justify-center p-6 max-w-xl mx-auto text-center mt-4">
              <div className={cn("p-12 rounded-2xl mb-12 shadow-md", currentPersona.badgeBg)}>
                <Sparkles size={28} className="text-amber-800 dark:text-amber-200" />
              </div>
              <h2 className="text-xl font-bold text-stone-900 dark:text-stone-100 mb-2">
                {labelFor(currentPersona.name, locale)}
              </h2>
              <p className="text-xs font-semibold text-amber-800 dark:text-amber-300 mb-2">
                {labelFor(currentPersona.title, locale)}
              </p>
              <p className="text-sm text-stone-600 dark:text-stone-300 leading-relaxed max-w-md mb-2">
                {locale === "ar" && currentPersona.description}
              </p>
            </motion.div>
          )}

          {messages.map((m) => (
            <motion.div
              key={m.id}
              initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} layout
              className={cn("flex items-end gap-2 w-full", m.role === "user" ? "self-end justify-end max-w-2xl" : "self-start max-w-3xl")}
            >
              {/* صورة الـ AI */}
              {m.role !== "user" && (
                <div className="w-8 h-8 rounded-full bg-amber-100/80 dark:bg-stone-800 border border-amber-300/60 dark:border-stone-700 hidden sm:flex items-center justify-center shrink-0 shadow-2xs">
                  <span className="text-sm">📿</span>
                </div>
              )}

              <div className={cn(
                "p-2 sm:p-4 shadow-2xs relative",
                m.role === "user"
                  ? "bg-[#4a0012] text-white rounded-2xl rounded-tr-xs shadow-sm"
                  : "bg-white dark:bg-zinc-900 text-stone-900 dark:text-zinc-100 rounded-2xl rounded-tl-xs border border-amber-900/10 dark:border-zinc-800"
              )}>
                {m.role === "user" ? (
                  <p className="text-[15px] leading-relaxed font-medium">{m.content}</p>
                ) : (
                  <>
                    <div className="prose prose-sm md:prose-base prose-p:leading-relaxed max-w-none prose-strong:text-[#4a0012] dark:prose-strong:text-amber-400 prose-blockquote:border-r-4 prose-blockquote:border-amber-400 prose-blockquote:bg-amber-50/50 dark:prose-blockquote:bg-amber-950/20 prose-blockquote:p-8 prose-blockquote:rounded-l-lg" dangerouslySetInnerHTML={{ __html: sanitizeHtml(m.content) }} />
                    {m.sources && m.sources.length > 0 && (
                      <details className="mt-2 rounded-xl border border-amber-900/10 bg-amber-50/60 p-2 text-xs dark:border-zinc-800 dark:bg-zinc-950/40" data-testid="chat-sources">
                        <summary className="flex cursor-pointer items-center gap-1 font-bold text-stone-700 dark:text-zinc-200">
                          <BookOpen size={14} /> {t("sources", { count: m.sources.length })}
                        </summary>
                        <ol className="mt-1 list-none space-y-1 ps-0">
                          {m.sources.map((src) => (
                            <li key={src.n} className="text-stone-700 dark:text-zinc-300">
                              <span className="font-bold">{t("sourceN", { n: src.n })}</span> {src.author} — {src.work}
                              {src.ref ? ` (${src.ref})` : ""}
                            </li>
                          ))}
                        </ol>
                      </details>
                    )}
                    {m.content && !(isStreaming && m.id === messages[messages.length - 1]?.id) && (
                      <div className="mt-1 flex justify-end">
                        <CopyButton html={m.content} />
                      </div>
                    )}
                  </>
                )}
              </div>
            </motion.div>
          ))}

          {/* ظهور اللودينج */}
          {isLoading && messages[messages.length - 1]?.role === 'user' && (
            <TypingIndicator />
          )}
        </AnimatePresence>
        <div ref={endRef} />
      </div>

      {/* --- Quick Suggestions (Chips) --- */}
      <div className="flex-none px-2 py-2 overflow-x-auto whitespace-nowrap hide-scrollbar border-t border-[#dcc0c1]/20 bg-linear-to-t from-[#fcf9f8] dark:from-zinc-950 to-transparent z-10">
        <div className="flex gap-2 max-w-4xl mx-auto">
          {currentPersona.defaultSuggestions.map((s) => labelFor(s, locale)).map((item, idx) => (
            <button
              key={idx}
              type="button"
              disabled={isLoading}
              onClick={() => handleSuggestionClick(item)}
              className={cn(
                "inline-flex items-center gap-2 px-2 py-2 transition-all duration-300 rounded-full border text-xs font-semibold shadow-2xs shrink-0",
                !user
                  ? "bg-gray-300 dark:bg-gray-800 text-gray-500 border-gray-400 cursor-not-allowed grayscale opacity-75"
                  : "bg-white/90 dark:bg-zinc-800/90 hover:bg-amber-50 dark:hover:bg-zinc-700 text-[#564243] dark:text-zinc-200 hover:text-[#4a0012] border-amber-900/15 dark:border-zinc-700"
              )}
            >
              <Sparkles size={13} className="text-amber-700 dark:text-amber-400" />
              <span>{item}</span>
            </button>
          ))}
        </div>
      </div>

      {/* --- منطقة الإدخال (Input Area) --- */}
      <footer className="flex-none bg-[#f6f3f2] dark:bg-zinc-950 px-2 sm:px-4 py-2 border-t border-[#dcc0c1]/30 dark:border-zinc-800 shadow-[0_-4px_20px_rgba(31,31,31,0.02)] z-20 pb-safe">
        <form onSubmit={onFormSubmit} className="max-w-4xl mx-auto">
          <OfflineAiNotice className="mb-2" />
          <div
            onClickCapture={() => {
              if (!user) {
                toast.error(t("signInFirst"));
              }
            }}
            className={cn(
              "relative flex items-end gap-2 rounded-2xl border transition-all p-4 sm:p-6",
              !user
                ? "bg-gray-300/60 dark:bg-zinc-800/80 border-gray-400/60 cursor-not-allowed opacity-75 grayscale"
                : "bg-white dark:bg-zinc-900 border-amber-900/20 dark:border-zinc-700 shadow-xs focus-within:border-[#4a0012]/60 focus-within:ring-2 focus-within:ring-[#4a0012]/10"
            )}
          >
            <TextareaAutosize
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder={user ? t("placeholder") : t("signInFirst")}
              className="flex-1 resize-none bg-transparent outline-none pe-8 text-[15px] leading-relaxed overflow-y-auto text-stone-900 dark:text-zinc-100 placeholder:text-stone-400"
              disabled={!user || isLoading}
              minRows={1}
              maxRows={6}
              onKeyDown={(e) => {
                if (
                  e.key === "Enter" &&
                  !e.nativeEvent.isComposing &&
                  (e.ctrlKey || e.metaKey)
                ) {
                  e.preventDefault();
                  onFormSubmit(e);
                }
              }}
            />

            <div className="flex items-center gap-4 shrink-0">
              {isStreaming ? (
              <button
                type="button"
                onClick={stopAnswer}
                aria-label={t("stop")}
                title={t("stop")}
                className="w-12 h-12 flex-none rounded-xl flex items-center justify-center bg-stone-700 text-white shadow-md transition-all hover:bg-stone-800 active:scale-95"
              >
                <Square size={16} fill="currentColor" />
              </button>
              ) : (
              <button
                type={user ? "submit" : "button"}
                aria-label={t("send")}
                onClick={(e) => {
                  if (!user) {
                    e.preventDefault();
                    toast.error(t("signInFirst"));
                  }
                }}
                className={cn(
                  "w-12 h-12 flex-none rounded-xl flex items-center justify-center text-white transition-all shadow-md",
                  !user
                    ? "bg-gray-400 dark:bg-gray-600 text-gray-200 cursor-not-allowed grayscale opacity-75"
                    : "bg-[#4a0012] hover:bg-[#6b1124] active:scale-95 disabled:opacity-40 disabled:pointer-events-none"
                )}
                disabled={user ? (!input.trim() || isLoading || !online) : false}
              >
                <Send size={18} className="rtl:rotate-270" />
              </button>
              )}
            </div>
          </div>
          <div className="text-center mt-2">
            <span className="text-[11px] text-stone-500 dark:text-zinc-400">{t("disclaimer")}</span>
          </div>
        </form>
      </footer>

    </div >
  );
}
