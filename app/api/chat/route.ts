import { NextResponse } from "next/server";
import { google } from "@ai-sdk/google";
import { streamText } from "ai";
import { CopticSystemPrompt } from "@/lib/prompt";
import quotesCacheData from "@/public/quotes.json";
import topicsCacheData from "@/public/verses_topics.json";
import { messageText, toCoreMessages, type IncomingMessage } from "@/lib/chat-messages";
import { searchOrthodoxCorpus, buildOrthodoxRAGPrompt } from "@/lib/orthodox-rag";
import { temperatureFor, thinkingFor } from "@/lib/ai-models";
import { extractKeywords, findVerses, matchByKeywords, todayInTheChurch } from "@/lib/chat-context";

export const runtime = "nodejs";
export const maxDuration = 30;
const RAG_BUDGET_MS = 2500;

// Tried in order: a model that fails (unknown, overloaded, rate-limited) hands over to the next one.
const MODELS = [
  "gemini-3.6-flash",
  "gemini-2.5-flash",
  "gemini-3.1-flash-lite",
  "gemini-2.5-flash-lite",
  "gemini-3-pro-preview",
  "gemini-2.5-pro",
  "gemini-3.1-pro",
];

import { getSubBotById } from "@/lib/orthodox-subbots";
import { guardAiRequest, guardBodySize } from "@/lib/api-guard";
import { errorMessage } from "@/lib/error-message";

type TopicVerse = { topic: string; verse: string; ref: string };
type FatherQuote = { quote: string; author: string; topic?: string };

export async function POST(request: Request) {
  const rateLimited = guardAiRequest(request, "chat", { perMinute: 15, perDay: 150 });
  if (rateLimited) return rateLimited;
  const tooLarge = guardBodySize(request, 262144);
  if (tooLarge) return tooLarge;
  // 1. التحقق من صحة الطلب (Request Validation)
  let messages: IncomingMessage[];
  let botId: string | undefined;
  try {
    const body = await request.json();
    messages = body?.messages;
    botId = body?.botId;
    if (!Array.isArray(messages) || messages.length === 0) {
      return NextResponse.json(
        { error: "Invalid messages format. An array of messages is required." },
        { status: 400 }
      );
    }
  } catch {
    return NextResponse.json(
      { error: "Invalid JSON body" },
      { status: 400 }
    );
  }

  // 2. استخراج نص آخر رسالة للمستخدم مع التحقق من الحجم
  const lastMsg = messages[messages.length - 1];
  const userText = messageText(lastMsg);

  if (!userText.trim()) {
    return NextResponse.json({ error: "Empty message provided" }, { status: 400 });
  }

  if (userText.length > 2500) {
    return NextResponse.json(
      { error: "Message is too long (maximum 2500 characters)" },
      { status: 400 }
    );
  }

  const currentBot = getSubBotById(botId);

  // 3. Grounding: verses and fathers' sayings for the question's keywords (local, instant), the patristic corpus
  // (pgvector, given at most RAG_BUDGET_MS so a slow database never holds the answer back), and today's date.
  const keywords = extractKeywords(userText);
  const topicVerses = matchByKeywords(topicsCacheData as TopicVerse[], (v) => [v.topic], keywords, 4).map((v) => ({ text: v.verse, ref: v.ref }));
  let bibleVerses: Array<{ text: string; ref: string }> = [];
  try {
    bibleVerses = findVerses(keywords, 7 - topicVerses.length);
  } catch (err) {
    console.warn("Chat verse lookup failed:", errorMessage(err));
  }
  const finalVerses = [...topicVerses, ...bibleVerses].slice(0, 7);
  const finalQuotes = matchByKeywords(quotesCacheData as FatherQuote[], (q) => [q.quote, q.topic || ""], keywords, 3);
  const finalRagDocs = await Promise.race([
    searchOrthodoxCorpus(userText, { limit: 4, threshold: 0.4, category: currentBot.ragCategory }).catch(() => []),
    new Promise<[]>((resolve) => setTimeout(() => resolve([]), RAG_BUDGET_MS)),
  ]);
  const ragContext = buildOrthodoxRAGPrompt(userText, finalRagDocs);

  const systemPrompt = `${CopticSystemPrompt}

=== اليوم في الكنيسة ===
${todayInTheChurch()}
استخدم هذه المعلومة فقط إذا سأل المستخدم عن اليوم أو الصوم أو المناسبة الحالية.

=== هوية وتخصص البوت الحالي (${currentBot.name} - ${currentBot.title}) ===
${currentBot.systemPrompt}

المراجع المتاحة لسؤال المستخدم:
الآيات: ${finalVerses.map((v) => `${v.text} (${v.ref})`).join(" | ") || "لا يوجد"}
الأقوال: ${finalQuotes.map((q) => `"${q.quote}" - ${q.author}`).join(" | ") || "لا يوجد"}

${ragContext}
`;

  const coreMessages = toCoreMessages(messages);

  // 4. تجربة النماذج بالترتيب مع Fallback تلقائي ومعالجة الأخطاء
  let lastError: unknown = null;
  for (const modelName of MODELS) {
    try {
      // A failing model does not throw here: its text stream just ends empty and the error goes to onError.
      // So read the first chunk before answering, and move on to the next model when there is none.
      let failure: unknown = null;
      const result = streamText({
        model: google(modelName),
        system: systemPrompt,
        messages: coreMessages,
        maxOutputTokens: 4096,
        // A quota or overload error moves straight to the next model (the SDK's own 2 retries with backoff
        // held the first word back ~9 s).
        maxRetries: 0,
        temperature: temperatureFor(modelName, 0.4),
        providerOptions: thinkingFor(modelName),
        onError: ({ error }) => {
          failure = error;
        },
      });
      const chunks = result.textStream[Symbol.asyncIterator]();
      const first = await chunks.next();
      if (first.done) throw failure ?? new Error("empty response");

      const encoder = new TextEncoder();
      const body = new ReadableStream<Uint8Array>({
        start(controller) {
          controller.enqueue(encoder.encode(first.value));
        },
        async pull(controller) {
          try {
            const next = await chunks.next();
            if (next.done) controller.close();
            else controller.enqueue(encoder.encode(next.value));
          } catch (err) {
            console.error(`Model ${modelName} failed mid-answer:`, errorMessage(err));
            controller.error(err);
          }
        },
        async cancel() {
          await chunks.return?.();
        },
      });
      return new Response(body, { headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store" } });
    } catch (err) {
      // Expected when a model is overloaded/rate-limited: fall through to the next model.
      console.warn(`Model ${modelName} encountered an error:`, errorMessage(err));
      lastError = err;
    }
  }

  console.error("All AI models failed in /api/chat:", lastError);
  return NextResponse.json(
    {
      error: "الخدمة مشغولة أو تواجه ضغطاً حالياً، يرجى المحاولة بعد لحظات.",
    },
    { status: 503 }
  );
}
