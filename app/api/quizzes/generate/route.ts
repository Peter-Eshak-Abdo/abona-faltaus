import { NextResponse } from "next/server";
import { extractJsonObject, generateTextRouted } from "@/lib/ai/generate";
import { failureStatus } from "@/lib/ai/model-router";
import { guardAiRequest, guardBodySize } from "@/lib/api-guard";
import { sanitizePromptFields } from "@/lib/prompt-safety";

export const runtime = "nodejs";
export const maxDuration = 45;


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

    type GeneratedQuiz = { title?: string; description?: string; questions: unknown[] };
    // Keep only well-formed questions: 2-4 options and a correctAnswer that points at one of them.
    // A model whose answer has none is treated as a failure, and the next model is tried.
    const parseQuiz = (text: string): GeneratedQuiz | null => {
      const quiz = extractJsonObject<{ title?: string; description?: string; questions?: unknown }>(text);
      if (!quiz || !Array.isArray(quiz.questions)) return null;
      const questions = quiz.questions.filter((q: unknown) => {
        if (!q || typeof q !== "object") return false;
        const { title, options, correctAnswer } = q as { title?: unknown; options?: unknown; correctAnswer?: unknown };
        return (
          typeof title === "string" && title.trim() !== "" &&
          Array.isArray(options) && options.length >= 2 && options.length <= 4 && options.every((o) => typeof o === "string" && o.trim() !== "") &&
          Number.isInteger(correctAnswer) && (correctAnswer as number) >= 1 && (correctAnswer as number) <= options.length
        );
      });
      return questions.length ? { ...quiz, questions } : null;
    };

    const routed = await generateTextRouted(
      "quiz",
      { system: systemPrompt, prompt: `قم بتوليد مسابقة متكاملة عن: ${topic}`, temperature: 0.7, parse: parseQuiz },
      { budgetMs: 50_000, attemptMs: 20_000, signal: request.signal },
    );
    if (!routed.ok) {
      return NextResponse.json(
        { error: "فشل توليد المسابقة بالذكاء الاصطناعي، يرجى المحاولة مرة أخرى.", code: routed.kind === "rate_limit" ? "busy" : "unavailable" },
        { status: failureStatus(routed.kind) },
      );
    }
    const generatedQuiz = routed.value;

    return NextResponse.json({ success: true, quiz: generatedQuiz });
  } catch (err) {
    console.error("Quiz generate API error:", err);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
