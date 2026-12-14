import { NextResponse } from "next/server";
import { google } from "@ai-sdk/google";
import { generateText } from "ai";
import { temperatureFor, thinkingFor } from "@/lib/ai-models";
import { guardAiRequest, guardBodySize } from "@/lib/api-guard";
import { errorMessage } from "@/lib/error-message";
import { PROMPT_GUARDRAIL, sanitizePromptFields } from "@/lib/prompt-safety";

export const runtime = "nodejs";
export const maxDuration = 45;

const MODELS = [
  "gemini-2.5-flash",
  "gemini-2.5-flash-lite",
  "gemini-3.6-flash",
  "gemini-3.1-flash-lite",
  "gemini-2.5-pro",
];

export async function POST(request: Request) {
  const rateLimited = guardAiRequest(request, "quiz-generate", { perMinute: 6, perDay: 30 });
  if (rateLimited) return rateLimited;
  const tooLarge = guardBodySize(request, 32768);
  if (tooLarge) return tooLarge;
  try {
    const body = sanitizePromptFields(await request.json(), { topic: 300, audience: 100, difficulty: 20, type: 10 });
    const { audience = "عام", type = "mixed", difficulty = "medium" } = body;
    const topic: string = body.topic ?? "";
    // Bounded: the count goes into the prompt and decides the cost of the call.
    const count = Math.min(Math.max(Math.round(Number(body?.count) || 5), 1), 30);

    if (!topic) {
      return NextResponse.json({ error: "الموضوع مطلوب" }, { status: 400 });
    }

    const systemPrompt = `أنت خبير كنسي ولاهوتي في صياغة أسئلة المسابقات التفاعلية للأقباط الأرثوذكس.
المطلوب منك توليد مسابقة بأسلوب كاهوت (Kahoot) بناءً على المعايير التالية:
- الموضوع: ${topic}
- عدد الأسئلة: ${count}
- الفئة المستهدفة: ${audience}
- نوع الأسئلة: ${type === "choice" ? "اختيار من متعدد فقط" : type === "tf" ? "صح أو خطأ فقط" : "ميكس متنوع بين صح وخطأ واختيار من متعدد"}
- مستوى الصعوبة: ${difficulty}

شروط وقواعد الأسئلة:
1. السؤال يجب أن يكون واضحاً ومباشراً ودقيقاً أرثوذكسياً وكتابياً.
2. لكل سؤال 4 خيارات (أو خيارين للصح والخطأ: "صح" و "خطأ").
3. حدد رقم الخيار الصحيح (1-based index: 1, 2, 3, أو 4).
4. حدد وقت الإجابة بالثواني (افتراضياً 20 أو 30 ثانية).
5. اكتب تفسيراً أو مرجعاً كتابياً مختصراً في حقل 'explanation'.

يجب أن يكون الرد عبارة عن JSON صالح فقط بدون أي كود ماركداون إضافي أو نصوص قبل وبعد JSON، على الشكل التالي:
{
  "title": "عنوان المسابقة المقترح",
  "description": "وصف قصير للمسابقة",
  "questions": [
    {
      "title": "نص السؤال هنا؟",
      "type": "multiple-choice", // أو "true-false"
      "timeLimit": 20,
      "points": 1000,
      "options": ["الخيار 1", "الخيار 2", "الخيار 3", "الخيار 4"],
      "correctAnswer": 1, // رقم الخيار الصحيح (1, 2, 3, أو 4)
      "explanation": "شاهد كتابي أو توضيح"
    }
  ]
}`;

    let generatedQuiz: { title?: string; description?: string; questions?: unknown } | null = null;
    let lastError: unknown = null;

    for (const modelName of MODELS) {
      try {
        const controller = new AbortController();
        const timeout = setTimeout(() => controller.abort(), 12000); // 12s timeout per model to failover immediately

        const response = await generateText({
          model: google(modelName),
          providerOptions: thinkingFor(modelName),
          system: systemPrompt + PROMPT_GUARDRAIL,
          prompt: `قم بتوليد مسابقة متكاملة عن: ${topic}`,
          temperature: temperatureFor(modelName, 0.7),
          abortSignal: controller.signal,
        });

        clearTimeout(timeout);

        const rawText = response.text.trim();
        const jsonMatch = rawText.match(/\{[\s\S]*\}/);
        if (jsonMatch) {
          generatedQuiz = JSON.parse(jsonMatch[0]);
          break;
        }
      } catch (err) {
        console.warn(`Quiz generation model ${modelName} error:`, errorMessage(err) || err);
        lastError = err;
      }
    }

    // Keep only well-formed questions: 2-4 options and a correctAnswer that points at one of them.
    if (generatedQuiz && Array.isArray(generatedQuiz.questions)) {
      generatedQuiz.questions = generatedQuiz.questions.filter((q: unknown) => {
        if (!q || typeof q !== "object") return false;
        const { title, options, correctAnswer } = q as { title?: unknown; options?: unknown; correctAnswer?: unknown };
        return (
          typeof title === "string" && title.trim() !== "" &&
          Array.isArray(options) && options.length >= 2 && options.length <= 4 && options.every((o) => typeof o === "string" && o.trim() !== "") &&
          Number.isInteger(correctAnswer) && (correctAnswer as number) >= 1 && (correctAnswer as number) <= options.length
        );
      });
    }

    if (!generatedQuiz || !Array.isArray(generatedQuiz.questions) || generatedQuiz.questions.length === 0) {
      console.error("quizzes/generate: all models failed:", lastError);
      return NextResponse.json(
        { error: "فشل توليد المسابقة بالذكاء الاصطناعي، يرجى المحاولة مرة أخرى." },
        { status: 500 }
      );
    }

    return NextResponse.json({ success: true, quiz: generatedQuiz });
  } catch (err) {
    console.error("Quiz generate API error:", err);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
