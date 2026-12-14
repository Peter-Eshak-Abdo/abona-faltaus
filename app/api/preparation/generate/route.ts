import { NextResponse } from "next/server";
import { google } from "@ai-sdk/google";
import { generateText } from "ai";
import { temperatureFor, thinkingFor } from "@/lib/ai-models";
import { guardAiRequest, guardBodySize, createAiBudget } from "@/lib/api-guard";
import { errorMessage } from "@/lib/error-message";
import { PROMPT_GUARDRAIL, sanitizePromptFields, userData } from "@/lib/prompt-safety";

export const runtime = "nodejs";
export const maxDuration = 60;

const MODELS = [
  "gemini-3.6-flash",
  "gemini-2.5-flash-lite",
  "gemini-3.1-flash-lite",
  "gemini-2.5-flash",
  "gemini-3-pro-preview",
  "gemini-2.5-pro",
  "gemini-3.1-pro",
];

export async function POST(request: Request) {
  const rateLimited = guardAiRequest(request, "prep-generate", { perMinute: 8, perDay: 30 });
  if (rateLimited) return rateLimited;
  const tooLarge = guardBodySize(request, 262144);
  if (tooLarge) return tooLarge;
  try {
    const body = sanitizePromptFields(await request.json(), {
      draftContent: 20_000, audience: 100, duration: 50, style: 100, topic: 300, mainGoal: 500,
    });
    const { draftContent, audience, duration, style, topic, mainGoal } = body;

    const systemPrompt = `أنت مساعد وخبير أرثوذكسي قبطي لتحضير الدروس والعظات واللقاءات الروحية.
مهمتك استلام محتوى النوتة والمسودة المبدئية مع المعايير المطلوبة، وصياغة وتوليد تحضير درس متكامل وشامل ومفصل.

المعايير المحددة:
- الموضوع الرئيسي: ${topic || "مستخرج من المسودة"}
- المرحلة والسن المستهدف: ${audience || "شباب جامعي"}
- مدة الشرح التقريبية: ${duration || "30 دقيقة"}
- أسلوب وطريقة الشرح: ${style || "تفاعلي وروحي"}
- الهدف المنشود من الدرس: ${mainGoal || "غير محدد"}

محتوى مسودة المستخدم الحالية:
${userData("draft", draftContent || "لا توجد مسودة مسبقة، يرجى إنشاء الدرس بالكامل.")}

المطلوب منك توليد تحضير درس احترافي باللغة العربية، منظم بدقة في أقسام واضحة:
1. **عنوان الدرس والفكرة المركزية**
2. **الهدف الروحي والسلوكي (ماذا يتعلم المخدوم؟)**
3. **الآيات والشواهد الكتابية المناسبة (مع النص والشاهد بدقة)**
4. **مقدمة مشوقة لجذب الانتباه (Story/Icebreaker)**
5. **عناصر وشرح الدرس الرئيسي (مقسم إلى نقاط واضحة ومناسبة للمدة والمرحلة)**
6. **أقوال وتأملات الآباء القديسين وتفسير روحي**
7. **الوسائل التوضيحية والأنشطة المقترحة**
8. **التطبيق العملي والتداريب الروحية للأسبوع**
9. **صلاة ختامية مرتبطة بالدرس**
10. **ملخص للشرائح (Slides Outline) جاهز للعرض التقديمي**

اكتب الرد بتنسيق Markdown غني وجميل، مباشر ومريح للقراءة والتعديل والتصدير.`;

    let generatedText = "";
    let lastError: unknown = null;

    const budget = createAiBudget(55000);
    for (const modelName of MODELS) {
      if (budget.expired()) break;
      try {
        const response = await generateText({
          abortSignal: budget.signal(),
          model: google(modelName),
          providerOptions: thinkingFor(modelName),
          system: systemPrompt + PROMPT_GUARDRAIL,
          prompt: "قم بصياغة التحضير الآن بأعلى مستوى من الاحترافية والعمق الروحي والتربوي.",
          temperature: temperatureFor(modelName, 0.7),
        });

        if (response.text) {
          generatedText = response.text;
          break;
        }
      } catch (err) {
        console.warn(`Model ${modelName} in prep assistant failed:`, errorMessage(err) || err);
        lastError = err;
      }
    }

    if (!generatedText) {
      console.error("preparation/generate: all models failed:", lastError);
      return NextResponse.json(
        { error: "تعذر توليد التحضير حالياً. يرجى المحاولة مرة أخرى." },
        { status: 503 }
      );
    }

    return NextResponse.json({ result: generatedText });
  } catch (error) {
    console.error("Prep AI generate error:", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
