import { NextResponse } from "next/server";
import { generateTextRouted } from "@/lib/ai/generate";
import { failureStatus } from "@/lib/ai/model-router";
import { NotesSystemPrompt } from "@/lib/notes-prompt";
import { guardAiRequest, guardBodySize } from "@/lib/api-guard";
import { sanitizePromptFields } from "@/lib/prompt-safety";

export const runtime = "nodejs";
export const maxDuration = 60;


function cleanAIResponse(text: string): string {
  // إزالة أي مقدمات شائعة بالذكاء الاصطناعي
  const intros = [
    /^(بالتأكيد[!،.]?\s*)/i,
    /^(إليك[^:\n]*[:.]\s*)/i,
    /^(حسناً[،.]\s*)/i,
    /^(سأقدم لك[^:\n]*[:.]\s*)/i,
    /^(فيما يلي[^:\n]*[:.]\s*)/i,
    /^(هذا هو[^:\n]*[:.]\s*)/i,
    /^(مرحباً[^:\n]*[:.]\s*)/i,
    /^(سلام ونعمة[^:\n]*[:.]\s*)/i,
    /^(أهلاً بك[^:\n]*[:.]\s*)/i,
  ];

  // إزالة أي خواتم شائعة
  const outros = [
    /(\s*أتمنى[^.\n]*[.!]?)$/i,
    /(\s*نسأل الله[^.\n]*[.!]?)$/i,
    /(\s*في حال احتجت[^.\n]*[.!]?)$/i,
    /(\s*يسعدني مساعدتك[^.\n]*[.!]?)$/i,
    /(\s*لا تتردد[^.\n]*[.!]?)$/i,
    /(\s*دمت في سلام المسيح[.!]?)$/i,
  ];

  let cleaned = text.trim();
  intros.forEach((r) => {
    cleaned = cleaned.replace(r, "");
  });
  outros.forEach((r) => {
    cleaned = cleaned.replace(r, "");
  });

  return cleaned.trim();
}

export async function POST(request: Request) {
  const rateLimited = guardAiRequest(request, "notes-generate", { perMinute: 8, perDay: 40 });
  if (rateLimited) return rateLimited;
  const tooLarge = guardBodySize(request, 524288);
  if (tooLarge) return tooLarge;
  try {
    const rawBody = await request.json();
    const body = sanitizePromptFields(rawBody, { noteText: 30_000, extraDetails: 3_000, format: 10 });
    body.requirements = sanitizePromptFields(rawBody?.requirements, {
      topic: 300, audience: 100, duration: 50, style: 100, mainGoal: 500,
    });
    const {
      noteText,
      requirements = {},
      options = {},
      extraDetails = "",
      extraSources = [],
      format = "word", // "word" | "pptx" | "full"
    } = body;

    const { topic, audience, duration, style, mainGoal } = requirements;

    const optionsInstructions = `
[عناصر الدرس المطلوب تضمينها وفقاً لاختيار الخادم]:
${options.includeVerses ? "✅ آيات كتابية — أضف آيات ذات صلة مع شواهدها الدقيقة (السفر والإصحاح والعدد)." : "❌ بدون آيات كتابية."}
${options.includeFatherQuotes ? "✅ أقوال آباء — أضف قولاً أو اثنين موثقين من آباء الكنيسة الأرثوذكسية." : "❌ بدون أقوال آباء."}
${options.includePrayer ? "✅ صلاة — أضف صلاة قصيرة روحية نابعة من فكرة الدرس." : "❌ بدون صلاة."}
${options.includeActivity ? "✅ نشاط / تطبيق — أضف نشاطاً تفاعلياً وتطبيقاً عملياً مناسباً للمرحلة العمرية." : "❌ بدون نشاط تطبيقي."}
${options.includeSummary ? "✅ خلاصة — أختم بخلاصة وتركيز للدرس في 3 نقاط محددة." : "❌ بدون خلاصة."}
`;

    const extraDetailsSection = extraDetails?.trim()
      ? `\n\n[تفاصيل وملاحظات إضافية خاصة من الخادم — يجب مراعاتها والتركيز عليها]:\n${extraDetails}`
      : "";

    const cleanSources = Array.isArray(extraSources)
      ? extraSources.filter((s: string) => s && s.trim())
      : [];

    const extraSourcesSection =
      cleanSources.length > 0
        ? `\n\n[مصادر ومراجع إضافية مخصصة استند عليها]:\n${cleanSources.map((s: string, idx: number) => `${idx + 1}. ${s}`).join("\n")}`
        : "";

    let formatSpecificInstruction = "";
    if (format === "pptx") {
      formatSpecificInstruction = `
[صيغة المخرجات الخاصة بالـ PowerPoint]:
حوّل هذه الأفكار إلى شرائح عرض (Slides). كل شريحة فكرة واحدة واضحة.
التنسيق الدقيق لكل شريحة:
SLIDE_TITLE: [عنوان مختصر]
SLIDE_POINTS:
- نقطة مختصرة
- نقطة مختصرة
SLIDE_VERSE: [آية واحدة فقط إن وجدت]
---
`;
    } else {
      formatSpecificInstruction = `
[صيغة المخرجات للدرس المقروء / Word]:
اكتب شرحاً تفصيلياً كاملاً متكاملاً للخادم بناءً على هذه النوتة والمعايير.
يجب أن يكون الشرح فقرات واضحة وثرية تصلح للقراءة الكاملة والشرح للمخدومين مباشرة.
`;
    }

    const systemPrompt = `
${NotesSystemPrompt}

[المعايير المحددة للدرس]:
- الموضوع أو العنوان: ${topic || "مستخرج من النوتة"}
- المرحلة والسن المستهدف: ${audience || "إعدادي وثانوي"}
- المدة المقترحة للشرح: ${duration || "30 دقيقة"}
- أسلوب وطريقة التقديم: ${style || "تفاعلي وروحي"}
- الهدف الأساسي: ${mainGoal || "غير محدد"}

${optionsInstructions}
${extraDetailsSection}
${extraSourcesSection}
${formatSpecificInstruction}

[تعليمات نهائية حرجة]:
- ابدأ ردك بالحرف الأول من المحتوى مباشرة، لا تكتب أي كلمة قبله مطلقاً.
- انتهِ بالكلمة الأخيرة من المحتوى مباشرة، لا تكتب أي كلمة بعده.
- ممنوع كتابة أي مقدمات أو تحيات أو عبارات توديعية.
`;

    const userPrompt = `
محتوى نوتة وأفكار الخادم:
"""
${noteText || "يرجى تحضير الدرس بالكامل بناءً على الموضوع والمعايير المحددة أعلاه."}
"""
`;

    const routed = await generateTextRouted("notes", { system: systemPrompt, prompt: userPrompt, temperature: 0.6 }, { budgetMs: 55_000, signal: request.signal });
    if (!routed.ok) {
      return NextResponse.json(
        { error: "تعذر توليد الدرس حالياً. يرجى المحاولة مرة أخرى.", code: routed.kind === "rate_limit" ? "busy" : "unavailable" },
        { status: failureStatus(routed.kind) },
      );
    }
    const generatedText = routed.value;

    const cleanedResult = cleanAIResponse(generatedText);

    return NextResponse.json({
      result: cleanedResult,
      content: cleanedResult,
    });
  } catch (error) {
    console.error("Notes generate route error:", error);
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 },
    );
  }
}
