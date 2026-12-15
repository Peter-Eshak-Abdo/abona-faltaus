import { NextResponse } from "next/server";
import Replicate from "replicate";
import { guardAiRequest, guardBodySize } from "@/lib/api-guard";

const replicate = new Replicate({
  auth: process.env.REPLICATE_API_TOKEN,
});

export async function POST(req: Request) {
  const rateLimited = guardAiRequest(req, "generate-image", { perMinute: 3, perDay: 15 });
  if (rateLimited) return rateLimited;
  const tooLarge = guardBodySize(req, 32768);
  if (tooLarge) return tooLarge;
  try {
    const { prompt, style = "coptic_icon" } = await req.json();

    if (!prompt) {
      return NextResponse.json(
        { error: "Prompt is required" },
        { status: 400 },
      );
    }

    let fullPrompt = "";

    // توجيه البرومبت حسب الأسلوب المختار
    switch (style) {
      case "sweet_publishing":
        fullPrompt = `sweet_publishing_style, ${prompt}, classic bible story illustration, vintage watercolor comic storybook art, Jim Padgett style`;
        break;
      case "lumo_film":
        fullPrompt = `lumo_film_style, ${prompt}, cinematic historical biblical drama, realistic 35mm film still, The LUMO Project, authentic first century biblical scene, natural lighting, dramatic film photography`;
        break;
      case "coptic_icon":
      default:
        fullPrompt = `coptic_icon_style, ${prompt}, traditional 2D Coptic Orthodox icon, Isaac Fanous neo-coptic style, egg tempera, golden halo, authentic Coptic iconography`;
        break;
    }

    // اسم الموديل الذي تم تدريبه على Replicate
    const modelIdentifier = "peter-eshak-abdo/biblical-multistyle-lora";

    const output: unknown = await replicate.run(
      modelIdentifier as `${string}/${string}`,
      {
        signal: AbortSignal.timeout(50_000),
        input: {
          prompt: fullPrompt,
          num_outputs: 1,
          aspect_ratio: "1:1",
          output_format: "webp",
          output_quality: 90,
        },
      },
    );

    // Replicate returns a URL string or a FileOutput (whose toString() is its URL), maybe in an array.
    const first: unknown = Array.isArray(output) ? output[0] : output;
    const imageUrl = first == null ? null : String(first);

    return NextResponse.json({ imageUrl }, { status: 200 });
  } catch (error) {
    console.error("Generation Error:", error);
    return NextResponse.json(
      { error: "Failed to generate image" },
      { status: 500 },
    );
  }
}
