import { NextResponse } from "next/server";
import { generateTextRouted } from "@/lib/ai/generate";
import { failureStatus } from "@/lib/ai/model-router";
import { guardAiRequest, guardBodySize } from "@/lib/api-guard";
import { sanitizePromptFields, userData } from "@/lib/prompt-safety";

export const runtime = "nodejs";
export const maxDuration = 60;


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

    const routed = await generateTextRouted(
      "preparation",
      { system: systemPrompt, prompt: "قم بصياغة التحضير الآن بأعلى مستوى من الاحترافية والعمق الروحي والتربوي.", temperature: 0.7 },
      { budgetMs: 55_000, signal: request.signal },
    );
    if (!routed.ok) {
      return NextResponse.json(
        { error: "تعذر توليد التحضير حالياً. يرجى المحاولة مرة أخرى.", code: routed.kind === "rate_limit" ? "busy" : "unavailable" },
        { status: failureStatus(routed.kind) },
      );
    }
    const generatedText = routed.value;

    return NextResponse.json({ result: generatedText });
  } catch (error) {
    console.error("Prep AI generate error:", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
