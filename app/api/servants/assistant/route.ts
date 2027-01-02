import { NextResponse } from "next/server";
import { extractJsonObject, generateTextRouted } from "@/lib/ai/generate";
import { failureStatus } from "@/lib/ai/model-router";
import { guardAiRequest, guardBodySize } from "@/lib/api-guard";
import { sanitizePromptFields, userData } from "@/lib/prompt-safety";
import { AGES, GENDERS, topicById, verseOf, type Age, type Gender } from "@/lib/servant-library";
import { readPlan, type ServantPlan } from "@/lib/servant-prompts";

export const runtime = "nodejs";
export const maxDuration = 60;

const AGE_AR: Record<Age, string> = { angels: "ملايكة (حضانة)", primary: "ابتدائي", prep: "إعدادي", secondary: "ثانوي", university: "جامعيين", graduates: "خريجين وشباب", congregation: "شعب الكنيسة", elders: "كبار السن" };
const GENDER_AR: Record<Gender, string> = { both: "بنين وبنات", boys: "بنين", girls: "بنات" };

/**
 * How to use an illustration in one lesson: an idea, steps, questions, an activity. It names no link and quotes no verse of its
 * own: the page adds those from the checked library and from the site's Bible. When this fails the page has its own plan.
 */
export async function POST(request: Request) {
  const refused = guardAiRequest(request, "servant-assistant", { perMinute: 6, perDay: 30 }) ?? guardBodySize(request, 8192);
  if (refused) return refused;
  try {
    const body = sanitizePromptFields(await request.json().catch(() => null), { text: 300, topic: 40, age: 20, gender: 10 });
    const topic = topicById(body.topic);
    const text: string = body.text || topic?.name.ar || "";
    if (text.length < 2) return NextResponse.json({ error: "اكتب موضوع الدرس الأول." }, { status: 400 });
    const age: Age = AGES.includes(body.age) ? body.age : "primary";
    const gender: Gender = GENDERS.includes(body.gender) ? body.gender : "both";
    const verse = topic && verseOf(topic);
    const routed = await generateTextRouted<ServantPlan>(
      "preparation",
      {
        system: `أنت خادم قبطي أرثوذكسي خبير في وسائل الإيضاح لمدارس الأحد واجتماعات الكنيسة.
ساعد خادماً يجهّز وسيلة إيضاح لهذه الفئة: ${AGE_AR[age]} — ${GENDER_AR[gender]}.
${verse ? `آية الدرس (استخدم الشاهد فقط): ${verse.ref}` : ""}
القواعد:
- عربية بسيطة وواضحة، وأفكار تتنفذ بإمكانيات كنيسة عادية.
- التزم بالإيمان الأرثوذكسي القبطي. لا تكتب نص آية ولا قولاً لأب من عندك، ولا تذكر روابط أو أسماء فيديوهات.
- لو الموضوع لا يصلح للخدمة، اقترح أقرب موضوع روحي مناسب.
- أجب بكائن JSON فقط بهذا الشكل: {"idea":"فكرة الوسيلة في جملتين","steps":["4 إلى 6 خطوات"],"questions":["3 أسئلة مناقشة مناسبة للسن"],"activity":"نشاط واحد"}`,
        prompt: userData("topic", text),
        temperature: 0.7,
        maxOutputTokens: 1500,
        parse: (answer) => readPlan(extractJsonObject(answer)),
      },
      { budgetMs: 40_000, signal: request.signal },
    );
    if (!routed.ok) return NextResponse.json({ error: "المساعد مشغول دلوقتي.", code: routed.kind === "rate_limit" ? "busy" : "unavailable" }, { status: failureStatus(routed.kind) });
    return NextResponse.json({ plan: routed.value });
  } catch (err) {
    console.error("Servant assistant error:", err);
    return NextResponse.json({ error: "تعذر تجهيز الفكرة حالياً." }, { status: 500 });
  }
}
