"use client";
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { useSearchParams } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import { MessageSquarePlus, PanelRight, Send, Square } from "lucide-react";
import TextareaAutosize from "react-textarea-autosize";
import ActionableErrorCard from "@/components/errors/ActionableErrorCard";
import { classifyError, type ErrorCode } from "@/lib/errors/error-catalog";
import { toast } from "@/lib/toast";
import ChatMessage, { TypingDots, type ChatMessageData, type ChatSource } from "@/components/chat/ChatMessage";
import ChatWelcome from "@/components/chat/ChatWelcome";
import PersonaSelector from "@/components/chat/PersonaSelector";
import OfflineAiNotice from "@/components/OfflineAiNotice";
import PageHeader from "@/components/shell/PageHeader";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { labelFor } from "@/lib/labels";
import { getSubBotById, ORTHODOX_SUB_BOTS, type SubBotPersona } from "@/lib/orthodox-subbots";
import { supabase } from "@/lib/supabase";
import { useOnlineStatus } from "@/lib/use-stored-state";
import { cn } from "@/lib/utils";

interface Conversation {
  id: string;
  title: string;
  created_at?: string;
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

/** The refusal's code ("daily_limit", "busy") is in the body; the status says the rest (lib/errors/error-catalog.ts). */
async function refusal(response: Response): Promise<ErrorCode> {
  const body = (await response.json().catch(() => null)) as { code?: unknown } | null;
  return classifyError({ status: response.status, code: typeof body?.code === "string" ? body.code : "" }, "ai");
}

/** Conversation turns sent to the API (the server trims again; this keeps requests small). */
const HISTORY_SENT = 12;
/** The open conversation, per account, so a reload or a killed app does not lose it. */
const openChatKey = (userId: string) => `chat_open_${userId}`;
const OPEN_CHAT_MESSAGES = 60;

export default function ChatBot({ tabs }: { tabs: ReactNode }) {
  const t = useTranslations("Chat");
  const locale = useLocale();
  const searchParams = useSearchParams();
  const tAi = useTranslations("AI");
  // undefined: not known yet (neither "sign in" nor the message box should flash first).
  const [userId, setUserId] = useState<string | null | undefined>(undefined);
  const logRef = useRef<HTMLDivElement>(null);
  /** Follow the answer while it is written, unless the reader scrolled up. */
  const followRef = useRef(true);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [convId, setConvId] = useState<string | null>(null);
  const [convs, setConvs] = useState<Conversation[]>([]);

  // إدارة البوت المتخصص المختار
  const [selectedBotId, setSelectedBotId] = useState<string>("general-abona");
  const currentPersona = getSubBotById(selectedBotId);

  // إدارة الرسائل والـ Loading يدوياً لضمان الاستقرار
  const [messages, setMessages] = useState<ChatMessageData[]>([]);
  const [input, setInput] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [isStreaming, setIsStreaming] = useState(false);
  const [failure, setFailure] = useState<ErrorCode | null>(null);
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
    const known = (id: string | undefined) => {
      setUserId(id ?? null);
      if (id) void fetchConversations(id);
    };
    void supabase.auth.getSession().then(({ data: { session } }) => known(session?.user.id));
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) => known(session?.user.id));

    return () => subscription.unsubscribe();
  }, [fetchConversations]);

  const [restoredFor, setRestoredFor] = useState<string | null>(null);
  if (userId && restoredFor !== userId) {
    // Adjusting state during render (not in an effect): the first paint after sign-in already has the messages.
    setRestoredFor(userId);
    try {
      const saved = JSON.parse(localStorage.getItem(openChatKey(userId)) ?? "null") as { convId: string | null; messages: ChatMessageData[] } | null;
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
    setFailure(null);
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
      setFailure(null);
      setMessages(msgs.map((m) => ({ id: String(m.id), dbId: m.id, role: m.role, content: m.content })));
    }
    setIsLoading(false);
  };

  // --- الإرسال: يُستخدم من النموذج ومن الاقتراحات ---
  const sendText = async (raw: string, options: { botId?: string; regenerate?: boolean; again?: boolean } = {}) => {
    const text = raw.trim();
    if (!text || isLoading || !userId || sendingRef.current) return;

    if (!navigator.onLine) {
      toast.error(t("offlineTitle"), {
        description: t("offlineBody"),
        duration: 5000,
      });
      return;
    }

    sendingRef.current = true;
    setIsLoading(true);
    setFailure(null);
    const userMsg: ChatMessageData = { id: Date.now().toString(), role: "user", content: text };
    // Answering again: the question stays, only the last answer is replaced.
    const old = options.regenerate ? messages[messages.length - 1] : undefined;
    // After a failure the question is already the last message.
    const turns = old ? messages.slice(0, -1) : options.again ? messages : [...messages, userMsg];
    const history = turns.slice(-HISTORY_SENT);
    followRef.current = true;
    setMessages(turns);
    if (!old && !options.again) setInput("");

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
          .insert([{ user_id: userId, title: text.slice(0, 40) }])
          .select("id")
          .single();
        if (newConv) {
          currentCid = newConv.id;
          setConvId(currentCid);
          fetchConversations(userId);
        }
      }

      // 2. حفظ رسالة المستخدم
      if (currentCid && !old && !options.again) await supabase.from("messages").insert([{ conversation_id: currentCid, role: "user", content: text }]);

      // 3. طلب الإجابة (Streaming)
      const response = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        signal: controller.signal,
        body: JSON.stringify({
          botId: options.botId ?? selectedBotId,
          messages: history.map((m) => ({ role: m.role, content: m.content })),
        }),
      });

      if (!response.ok || !response.body) {
        setFailure(await refusal(response));
        if (old) setMessages(messages);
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
        setFailure(classifyError(err, "ai"));
        if (old && !aiContent) setMessages(messages);
      }
    } finally {
      // 5. حفظ الرد (حتى لو أوقفه المستخدم) — لا نحفظ رداً فارغاً
      if (aiContent.trim() && currentCid) {
        const { data: saved } = await supabase
          .from("messages")
          .insert([{ conversation_id: currentCid, role: "assistant", content: aiContent }])
          .select("id")
          .maybeSingle();
        if (saved) setMessages((prev) => prev.map((m) => (m.id === aiMsgId ? { ...m, dbId: saved.id } : m)));
        if (old?.dbId) await supabase.from("messages").delete().eq("id", old.dbId);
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
    const log = logRef.current;
    if (log && messages.length && followRef.current) log.scrollTop = log.scrollHeight;
  }, [messages, isLoading]);

  /** The same question again; an answer that was cut in the middle is replaced. */
  const tryAgain = () => {
    const last = messages[messages.length - 1];
    if (last?.role === "user") void sendText(last.content, { again: true });
    else regenerate();
  };

  const regenerate = () => {
    const question = messages[messages.length - 2];
    if (question?.role === "user") void sendText(question.content, { regenerate: true });
  };

  const askStarter = (question: string, bot: SubBotPersona) => {
    setSelectedBotId(bot.id);
    if (userId) void sendText(question, { botId: bot.id });
    else toast.error(t("signInFirst"));
  };

  const handleSelectPersona = (bot: SubBotPersona) => {
    setSelectedBotId(bot.id);
    toast.success(t("switchedTo", { name: labelFor(bot.name, locale) }));
  };

  const last = messages[messages.length - 1];
  const newChat = (
    <Button type="button" variant="outline" onClick={startNewChat} className="w-full">
      <MessageSquarePlus aria-hidden /> {t("newChat")}
    </Button>
  );

  return (
    <div data-page-main className="flex h-dvh flex-col bg-background text-foreground">
      <PageHeader
        width="md"
        sticky={false}
        title={tAi("chatTitle")}
        subtitle={t("subtitle")}
        actions={
          <>
            {messages.length > 0 && (
              <Button type="button" variant="ghost" size="icon" onClick={startNewChat} aria-label={t("newChat")} title={t("newChat")} className="size-11 rounded-full">
                <MessageSquarePlus aria-hidden />
              </Button>
            )}
            <Button type="button" variant="ghost" size="icon" onClick={() => setSheetOpen(true)} aria-label={t("history")} title={t("history")} aria-expanded={sheetOpen} className="size-11 rounded-full">
              <PanelRight aria-hidden />
            </Button>
          </>
        }
      >
        {tabs}
      </PageHeader>

      <Sheet open={sheetOpen} onOpenChange={setSheetOpen}>
        <SheetContent side={locale === "ar" ? "right" : "left"} className="flex w-[min(20rem,88vw)] flex-col gap-3 pb-[max(1rem,env(safe-area-inset-bottom))]">
          <SheetHeader>
            <SheetTitle>{t("previousChats")}</SheetTitle>
            <SheetDescription className="sr-only">{t("history")}</SheetDescription>
          </SheetHeader>
          {newChat}
          <ul className="-mx-2 min-h-0 flex-1 overflow-y-auto px-2">
            {convs.map((c) => (
              <li key={c.id}>
                <button
                  type="button"
                  dir="auto"
                  onClick={() => void handleSelect(c.id)}
                  aria-current={convId === c.id ? "true" : undefined}
                  className={cn("line-clamp-2 min-h-11 w-full rounded-xl px-3 py-2 text-start text-sm transition-colors hover:bg-muted", convId === c.id && "bg-primary/10 font-bold text-primary-readable")}
                >
                  {c.title}
                </button>
              </li>
            ))}
            {convs.length === 0 && <li className="px-3 py-6 text-center text-sm leading-relaxed text-muted-foreground">{userId ? t("noChats") : t("signInFirst")}</li>}
          </ul>
        </SheetContent>
      </Sheet>

      <div
        ref={logRef}
        id="chat-messages"
        role="log"
        tabIndex={0}
        aria-live="polite"
        aria-relevant="additions"
        aria-busy={isStreaming}
        aria-label={t("conversation")}
        onScroll={(e) => {
          const el = e.currentTarget;
          followRef.current = el.scrollHeight - el.scrollTop - el.clientHeight < 80;
        }}
        className="min-h-0 flex-1 overflow-y-auto overscroll-contain focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
      >
        <p className="sr-only" role="status">
          {isLoading && !isStreaming ? t("preparing") : isStreaming ? t("writing") : ""}
        </p>
        <div className="mx-auto flex min-h-full w-full max-w-3xl flex-col gap-4 px-3 py-4 sm:px-4">
          {messages.length === 0 && !isLoading && <ChatWelcome persona={currentPersona} signedOut={userId === null} onAsk={askStarter} />}
          {messages.map((m) => (
            <ChatMessage key={m.id} message={m} persona={currentPersona} streaming={isStreaming && m === last} onRegenerate={m === last && !isLoading && messages.length > 1 ? regenerate : undefined} />
          ))}
          {isLoading && !isStreaming && (
            <div className="flex w-fit items-center gap-2 rounded-2xl rounded-ss-md border border-border bg-card px-4 py-2 text-sm text-muted-foreground shadow-sm">
              <TypingDots /> {t("preparing")}
            </div>
          )}
          {failure && !isLoading && <ActionableErrorCard compact code={failure} onRetry={tryAgain} component="ChatBot" doing={`ask ${selectedBotId}`} />}
        </div>
      </div>

      <div className="flex-none border-t border-border bg-background px-3 pb-[max(0.5rem,env(safe-area-inset-bottom))] pt-2 sm:px-4">
        <form onSubmit={onFormSubmit} className="mx-auto max-w-3xl">
          <OfflineAiNotice className="mb-2" />
          <div className="rounded-3xl border border-border bg-card p-2 shadow-sm focus-within:border-primary focus-within:ring-2 focus-within:ring-ring">
            <TextareaAutosize
              value={input}
              onChange={(e) => setInput(e.target.value)}
              aria-label={t("placeholder")}
              placeholder={userId === null ? t("signInFirst") : t("placeholder")}
              dir="auto"
              className="block w-full resize-none bg-transparent px-2 py-2 text-base leading-relaxed text-foreground outline-none placeholder:text-muted-foreground"
              disabled={!userId || isLoading}
              minRows={1}
              maxRows={6}
              enterKeyHint="enter"
              onKeyDown={(e) => {
                if (e.key !== "Enter" || e.nativeEvent.isComposing || e.shiftKey) return;
                // With a real keyboard Enter sends; the on-screen one adds a line, as in other chat apps.
                if (e.ctrlKey || e.metaKey || window.matchMedia("(pointer: fine)").matches) onFormSubmit(e);
              }}
            />
            <div className="flex items-center justify-between gap-2">
              <PersonaSelector selectedBotId={selectedBotId} onSelectBot={handleSelectPersona} />
              {isStreaming ? (
                <Button type="button" variant="secondary" size="icon" onClick={stopAnswer} aria-label={t("stop")} title={t("stop")} className="size-11 rounded-full">
                  <Square aria-hidden fill="currentColor" />
                </Button>
              ) : (
                <Button type="submit" size="icon" aria-label={t("send")} title={t("send")} disabled={!userId || !input.trim() || isLoading || !online} className="size-11 rounded-full">
                  <Send aria-hidden className="rtl:-scale-x-100" />
                </Button>
              )}
            </div>
          </div>
          <p className="mt-1 text-center text-xs text-muted-foreground">{t("disclaimer")}</p>
        </form>
      </div>
    </div>
  );
}
