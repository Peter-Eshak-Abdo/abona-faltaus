import { AiOutputError, runWithFallback } from "@/lib/ai/model-router";
import { NextResponse } from "next/server";
import { GoogleGenAI } from "@google/genai";
import { buildEnhancedOrthodoxPrompt, IconStyleType, AspectRatioType, ICON_STYLES } from "@/lib/orthodox-prompts";
import { lookupSaintIcon } from "@/lib/coptic-saints-database";
import Replicate from "replicate";
import { aiQuota, guardAiRequest, guardBodySize, guardRateLimit } from "@/lib/api-guard";
import { errorMessage } from "@/lib/error-message";
import { sanitizePromptFields } from "@/lib/prompt-safety";

export const runtime = "nodejs";
export const maxDuration = 60;

interface GenerateIconRequest {
  prompt: string;
  style: IconStyleType;
  aspectRatio?: AspectRatioType;
}

const replicate = new Replicate({
  auth: process.env.REPLICATE_API_TOKEN,
});

// 1. ترجمة وتحسين وصف الأيقونة بالإنجليزية + البحث المباشر في المصادر الأرثوذكسية للقديسين غير المسجلين
async function preparePromptAndInsight(
  geminiKey: string,
  userPrompt: string,
  style: IconStyleType
): Promise<{ englishPrompt: string; theologicalInsight: string; copticInscription?: string }> {
  const styleDef = Object.hasOwn(ICON_STYLES, style) ? ICON_STYLES[style] : ICON_STYLES.coptic;
  const saintMatch = lookupSaintIcon(userPrompt);

  let saintHint = "";
  if (saintMatch) {
    saintHint = `
    - Pre-indexed Saint: "${saintMatch.arabicName}"
    - Exact Coptic Inscription: "${saintMatch.copticTitleInscription}" (${saintMatch.copticName})
    - Liturgical Colors: Tunic: ${saintMatch.canonicalColors.tunic}, Mantle: ${saintMatch.canonicalColors.mantle}
    - Key Canonical Attributes: ${saintMatch.keyAttributes.join("; ")}
    - Canonical Specifics: ${saintMatch.copticPromptGuidance}
    `;
  }

  if (!geminiKey) {
    const built = buildEnhancedOrthodoxPrompt(userPrompt, style);
    return {
      englishPrompt: built.finalPrompt,
      theologicalInsight: saintMatch?.theologicalSignificance || "",
      copticInscription: saintMatch?.copticTitleInscription,
    };
  }

  try {
    const ai = new GoogleGenAI({ apiKey: geminiKey });
    const promptEngineeringQuery = [
      "You are a master Coptic Orthodox Synaxarium scholar, canonical iconographer, and elite AI art prompt engineer.",
      `The user requested an authentic sacred icon for: "${userPrompt}".`,
      `Art Style: "${styleDef.title}" (${style}).`,
      "",
      saintMatch
        ? `Known Saint Data:\n${saintHint}`
        : "RESEARCH INSTRUCTION: If the requested saint, martyr, or biblical scene is not in your immediate standard library, USE GOOGLE SEARCH to look up authentic Coptic Orthodox Synaxarium records (e.g. st-takla, copticchurch.net, OrthodoxWiki, Coptic Encyclopedia) to find: 1) The exact historic ecclesiastical Coptic name/spelling (in Coptic Unicode e.g., Ⲁⲡⲁ / Ⲡⲓⲁⲅⲓⲟⲥ / Ϯⲁⲅⲓⲁ), 2) Canonical vestments (monastic hood with 12 crosses, episcopal sakkos, soldier armor, martyr palm), 3) Historic attributes and holy martyrdom symbols.",
      "",
      "STRICT ICONOGRAPHY CANONICAL RULES:",
      "- If Coptic: Must strictly be a 2D Coptic egg tempera icon panel in the Dr. Isaac Fanous (neo-Coptic) school: frontal hieratic figures on a geometric grid, bold dark contours, flat unmodelled colour fields in an earthen ochre palette with lapis blue and cinnabar red, large almond eyes, small closed mouth, flat gold disc halo, symbolic scale, little or no landscape.",
      "- HALOS: only Christ's halo contains a cross (cruciform nimbus); the Theotokos, angels and saints have a plain gold disc halo.",
      "- If Byzantine: Must strictly be Mount Athos iconostasis style, gold leaf background, assist gold lines, ascetic features, authentic monograms.",
      "- If Realistic: Dignified 19th-century Eastern Orthodox sacred church art, glowing halos, radiant warm light.",
      "- NEVER ask the image to contain letters, names or inscriptions (image models draw gibberish): the Coptic title goes ONLY in copticInscription, which the app overlays as real Coptic text.",
      "- NEVER allow 3D CGI, grotesque horror, western renaissance naked figures, modern clothing, or corrupted anatomy.",
      "",
      "IMPORTANT: You MUST respond with ONLY a valid JSON code block enclosed in ```json ... ``` containing exactly these keys:",
      '1. "englishPrompt": The final ready-to-use image prompt combining canonical subject details, vestments, halo, colors, and art medium.',
      '2. "theologicalInsight": A reverent 3-4 line spiritual and theological commentary in Arabic explaining the saint/scene iconography symbols for the faithful.',
      '3. "copticInscription": The exact Coptic title/name inscription in Coptic script (e.g., "ⲠⲒⲀⲄⲒⲞⲤ ⲪⲒⲖⲞⲐⲈⲞⲤ" or "ϮⲐⲈⲞⲦⲞⲔⲞⲤ ⲘⲀⲢⲒⲀ").'
    ].join("\n");

    // Flash with Google Search grounding (live Synaxarium records for unlisted saints); Flash-Lite when Flash is
    // over quota, so the image model still gets an English prompt instead of the raw Arabic request.
    const routed = await runWithFallback(
      "icon-prompt",
      async (model, signal) => {
        const response = await ai.models.generateContent({
          model,
          contents: promptEngineeringQuery,
          config: { tools: [{ googleSearch: {} }], abortSignal: signal },
        });
        if (!response.text) throw new AiOutputError("empty");
        return response.text;
      },
      { budgetMs: 25_000, attemptMs: 15_000 },
    );
    if (!routed.ok) throw new Error(`icon prompt prep: ${routed.kind}`);
    const textOutput = routed.value;
    let parsed: { englishPrompt?: string; theologicalInsight?: string; copticInscription?: string } = {};
    try {
      const jsonMatch = textOutput.match(/```(?:json)?\s*([\s\S]*?)\s*```/) || textOutput.match(/\{[\s\S]*\}/);
      if (jsonMatch) {
        parsed = JSON.parse(jsonMatch[1] || jsonMatch[0]);
      } else {
        parsed = JSON.parse(textOutput);
      }
    } catch {
      parsed = {};
    }

    const rawEnglish = parsed.englishPrompt || `${userPrompt}, ${styleDef.systemDirective}`;
    const finalPrompt = `${styleDef.systemDirective}\n\nCanonical Details: ${rawEnglish}`;

    return {
      englishPrompt: finalPrompt,
      theologicalInsight: parsed.theologicalInsight || saintMatch?.theologicalSignificance || "",
      copticInscription: parsed.copticInscription || saintMatch?.copticTitleInscription || "",
    };
  } catch (err) {
    console.warn("Prompt prep with search grounding error:", err);
    const built = buildEnhancedOrthodoxPrompt(userPrompt, style);
    return {
      englishPrompt: built.finalPrompt,
      theologicalInsight: saintMatch?.theologicalSignificance || "",
      copticInscription: saintMatch?.copticTitleInscription || "",
    };
  }
}


// دالة مساعدة لاستخراج رابط الصورة من مخرجات Replicate
// (string | URL | FileOutput{ url(): URL } | { url: string | URL }, possibly wrapped in an array)
function extractImageUrl(output: unknown): string | null {
  const rawItem: unknown = Array.isArray(output) ? output[0] : output;
  if (!rawItem) return null;
  let resultUrl = "";

  if (typeof rawItem === "string") {
    resultUrl = rawItem;
  } else if (typeof rawItem === "object") {
    const item = rawItem as { href?: unknown; url?: unknown };
    const url = item.url;
    if (item.href) {
      resultUrl = String(item.href);
    } else if (typeof url === "function") {
      resultUrl = String((url as () => unknown).call(item));
    } else if (url && typeof url === "object" && "href" in url) {
      resultUrl = String((url as { href: unknown }).href);
    } else if (url) {
      resultUrl = String(url);
    } else {
      resultUrl = String(rawItem);
    }
  } else {
    resultUrl = String(rawItem);
  }

  resultUrl = resultUrl.trim();
  return resultUrl.startsWith("http") ? resultUrl : null;
}

// 2. المحرك الأول: Replicate Fine-Tuned LoRA Model
async function generateWithPrimaryLoRA(
  promptText: string,
  style: IconStyleType,
  aspectRatio: AspectRatioType
): Promise<{ imageUrl: string; engine: string } | null> {
  const token = process.env.REPLICATE_API_TOKEN;
  if (!token) return null;

  const styleDef = Object.hasOwn(ICON_STYLES, style) ? ICON_STYLES[style] : ICON_STYLES.coptic;

  try {
    let styleTrigger = "";
    if (style === "coptic") {
      styleTrigger = `coptic_icon_style, traditional 2D Coptic Orthodox icon, Isaac Fanous neo-coptic style, egg tempera on wood, flat gold disc halo, bold dark outlines, flat earthen colours, frontal hieratic figure, authentic Coptic iconography`;
    } else if (style === "byzantine") {
      styleTrigger = `sweet_publishing_style, traditional byzantine icon, Mount Athos iconostasis style, gold chrysography assist lines, sacred orthodox christian icon`;
    } else if (style === "realistic") {
      styleTrigger = `lumo_film_style, cinematic historical biblical drama, realistic 35mm film still, The LUMO Project, authentic first century biblical scene, natural lighting, dramatic film photography`;
    }

    const fullPrompt = `${styleTrigger}, ${promptText}`;
    const modelIdentifier = "peter-eshak-abdo/biblical-multistyle-lora:d22e4f4de382abffbf614bd2052de1cdafde707ee0a1115e237a3d22996a65fb";

    const output = await replicate.run(
      modelIdentifier as `${string}/${string}`,
      {
        signal: AbortSignal.timeout(25_000),
        input: {
          prompt: fullPrompt,
          negative_prompt: styleDef.negativePrompt,
          num_outputs: 1,
          aspect_ratio: aspectRatio || "1:1",
          output_format: "webp",
          output_quality: 95,
        },
      }
    );

    const imageUrl = extractImageUrl(output);
    if (imageUrl) {
      return { imageUrl, engine: "Replicate Coptic LoRA" };
    }
  } catch (err) {
    console.warn("Primary LoRA generation failed, switching to Fallback:", errorMessage(err) || err);
  }
  return null;
}

// 3. المحرك البديل الأول (Fallback 1): Black Forest Labs FLUX.1 Schnell
async function generateWithFluxSchnell(
  promptText: string,
  aspectRatio: AspectRatioType
): Promise<{ imageUrl: string; engine: string } | null> {
  const token = process.env.REPLICATE_API_TOKEN;
  if (!token) return null;

  try {
    const output = await replicate.run(
      "black-forest-labs/flux-schnell",
      {
        signal: AbortSignal.timeout(20_000),
        input: {
          prompt: promptText,
          aspect_ratio: aspectRatio || "1:1",
          output_format: "webp",
          output_quality: 90,
        },
      }
    );

    const imageUrl = extractImageUrl(output);
    if (imageUrl) {
      return { imageUrl, engine: "FLUX.1 Schnell" };
    }
  } catch (err) {
    console.warn("FLUX.1 Schnell fallback failed:", errorMessage(err) || err);
  }
  return null;
}

// 4. المحرك البديل الثاني (Fallback 2): Stability AI SDXL Lightning
async function generateWithSdxl(
  promptText: string,
  style: IconStyleType
): Promise<{ imageUrl: string; engine: string } | null> {
  const token = process.env.REPLICATE_API_TOKEN;
  if (!token) return null;

  const styleDef = Object.hasOwn(ICON_STYLES, style) ? ICON_STYLES[style] : ICON_STYLES.coptic;

  try {
    const output = await replicate.run(
      "bytedance/sdxl-lightning-4step:5599ed30703defd1d160a25a63321b4dec97101d98b467d6ac78b211e2d7334c",
      {
        signal: AbortSignal.timeout(20_000),
        input: {
          prompt: promptText,
          negative_prompt: styleDef.negativePrompt,
          width: 1024,
          height: 1024,
          num_outputs: 1,
        },
      }
    );

    const imageUrl = extractImageUrl(output);
    if (imageUrl) {
      return { imageUrl, engine: "SDXL Lightning" };
    }
  } catch (err) {
    console.warn("SDXL Lightning fallback failed:", errorMessage(err) || err);
  }
  return null;
}

// 5. Gemini image models through the model router (Imagen was shut down on the Gemini API in August 2026).
async function generateWithGemini(
  promptText: string,
  geminiKey: string,
  aspectRatio: AspectRatioType
): Promise<{ imageUrl: string; engine: string } | null> {
  if (!geminiKey) return null;
  const ai = new GoogleGenAI({ apiKey: geminiKey });
  const routed = await runWithFallback(
    "icon-image",
    async (model, signal) => {
      const response = await ai.models.generateContent({
        model,
        contents: promptText,
        config: { responseModalities: ["IMAGE"], imageConfig: { aspectRatio }, abortSignal: signal },
      });
      const image = response.candidates?.[0]?.content?.parts?.find((p) => p.inlineData?.data)?.inlineData;
      if (!image?.data) throw new AiOutputError("empty");
      return { data: image.data, mimeType: image.mimeType || "image/png" };
    },
    { budgetMs: 30_000, attemptMs: 20_000 },
  );
  if (!routed.ok) return null;
  return { imageUrl: `data:${routed.value.mimeType};base64,${routed.value.data}`, engine: "Google Gemini" };
}

const PER_DAY = 15;

/** How many icons this visitor can still create today (shown beside the button). */
export function GET(request: Request) {
  return guardRateLimit(request, "generate-icon-quota", 60) ?? NextResponse.json(aiQuota(request, "generate-icon", PER_DAY), { headers: { "Cache-Control": "no-store" } });
}

export async function POST(request: Request) {
  const startedAt = Date.now();
  const rateLimited = guardAiRequest(request, "generate-icon", { perMinute: 3, perDay: PER_DAY });
  if (rateLimited) return rateLimited;
  const tooLarge = guardBodySize(request, 32768);
  if (tooLarge) return tooLarge;
  try {
    const body: GenerateIconRequest = sanitizePromptFields(await request.json(), { prompt: 1000, style: 30, aspectRatio: 10 });
    const { prompt, style = "coptic" } = body;
    // Only ratios the image engines accept; anything else falls back to square.
    const ratios: readonly AspectRatioType[] = ["1:1", "3:4", "9:16", "16:9"];
    const aspectRatio: AspectRatioType = ratios.find((r) => r === body.aspectRatio) ?? "1:1";

    if (!prompt || typeof prompt !== "string" || !prompt.trim()) {
      return NextResponse.json(
        { error: "برجاء كتابة وصف الأيقونة أو الصورة المطلوبة" },
        { status: 400 }
      );
    }

    if (prompt.trim().length > 1000) {
      return NextResponse.json(
        { error: "النص طويل جداً، يرجى كتابة وصف في حدود 1000 حرف" },
        { status: 400 }
      );
    }

    const apiKey = process.env.GEMINI_API_KEY || process.env.GOOGLE_GENERATIVE_AI_API_KEY || "";
    const styleDetails = Object.hasOwn(ICON_STYLES, style) ? ICON_STYLES[style] : ICON_STYLES.coptic;

    // 1. ترجمة وهندسة البرومبت وتحضير التأمل اللاهوتي مع الحروف القبطية
    const { englishPrompt, theologicalInsight, copticInscription } = await preparePromptAndInsight(apiKey, prompt, style);

    // 2. خطة التوليد المتسلسلة (Multi-Engine Fallback Pipeline). A fallback only starts while
    //    there is time for it to finish, so the route answers itself instead of a platform 504.
    let imageResult: { imageUrl: string; engine: string } | null = null;
    const hasTimeFor = (ms: number) => Date.now() - startedAt + ms < maxDuration * 1000 - 3_000;

    // المحاولة 1: نماذج الصور من Gemini
    imageResult = await generateWithGemini(englishPrompt, apiKey, aspectRatio);

    // المحاولة 2: Replicate LoRA مخصص
    if (!imageResult && hasTimeFor(25_000)) {
      imageResult = await generateWithPrimaryLoRA(englishPrompt, style, aspectRatio);
    }

    // المحاولة 3: FLUX.1 Schnell
    if (!imageResult && hasTimeFor(20_000)) {
      imageResult = await generateWithFluxSchnell(englishPrompt, aspectRatio);
    }

    // المحاولة 4: SDXL Lightning
    if (!imageResult && hasTimeFor(20_000)) {
      imageResult = await generateWithSdxl(englishPrompt, style);
    }

    if (!imageResult?.imageUrl) {
      return NextResponse.json(
        { error: "تعذر توليد الصورة عبر محركات الرسم في الوقت الحالي، يرجى المحاولة مرة أخرى أو تعديل الوصف." },
        { status: 503 }
      );
    }

    return NextResponse.json({
      success: true,
      quota: aiQuota(request, "generate-icon", PER_DAY),
      imageUrl: imageResult.imageUrl,
      engine: imageResult.engine,
      mimeType: "image/webp",
      prompt: prompt.trim(),
      style,
      styleTitle: styleDetails.title,
      aspectRatio,
      copticInscription: copticInscription || "",
      theologicalInsight: theologicalInsight || `أيقونة مباركة تجسد ${prompt} بـ ${styleDetails.title}. شفاعة القديسين وبركتهم تكون معك ومعنا جميعاً آمين.`,
      createdAt: new Date().toISOString(),
    });
  } catch (error) {
    console.error("API /api/generate-icon error:", error);
    return NextResponse.json(
      { error: "حدث خطأ غير متوقع أثناء توليد الأيقونة" },
      { status: 500 }
    );
  }
}


