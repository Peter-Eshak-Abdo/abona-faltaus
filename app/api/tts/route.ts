import { NextResponse } from "next/server";
import { guardAiRequest, guardBodySize } from "@/lib/api-guard";
import { audioResponse } from "@/lib/tts/audio-response";
import { synthesize } from "@/lib/tts/providers";
import { hasSpeakableText, prepareTtsText, ttsHash, TTS_MAX_CHARS, TTS_VOICES, type TtsLang, type TtsVoice } from "@/lib/tts/text";

// Node: the MP3 encoder and the Edge voice (a WebSocket with headers) do not run on the edge runtime.
export const runtime = "nodejs";
export const maxDuration = 60;

// Recent clips of this instance. The browser keeps its own copies (Cache Storage), and the CDN keeps GET answers.
const CACHE_MAX = 64;
const recent = new Map<string, Buffer>();
function remember(key: string, audio: Buffer) {
  recent.set(key, audio);
  if (recent.size > CACHE_MAX) recent.delete(recent.keys().next().value as string);
}

async function answer(request: Request, input: { text?: unknown; voice?: unknown; lang?: unknown }, cacheControl: string): Promise<NextResponse> {
  const lang: TtsLang = input.lang === "en" ? "en" : "ar";
  const text = typeof input.text === "string" ? prepareTtsText(input.text, lang) : "";
  if (!hasSpeakableText(text)) return NextResponse.json({ error: "Text is required" }, { status: 400 });
  if (text.length > TTS_MAX_CHARS) return NextResponse.json({ error: "Text is too long" }, { status: 413 });
  const voice: TtsVoice = TTS_VOICES.includes(input.voice as TtsVoice) ? (input.voice as TtsVoice) : TTS_VOICES[0];

  const key = `${lang}:${voice}:${ttsHash(text)}:${text.length}`;
  let audio = recent.get(key);
  if (!audio) {
    const made = await synthesize({ text, lang, voice });
    if (!made) return NextResponse.json({ error: "Speech is unavailable right now", code: "tts_unavailable" }, { status: 503, headers: { "Cache-Control": "no-store", "Retry-After": "30" } });
    audio = made.audio;
    remember(key, audio);
  }
  return audioResponse(request, audio, cacheControl);
}

const LIMITS = { perMinute: 30, perDay: 400 };

/** Scripture and prayers: the same for everyone, so the CDN keeps the clip and the voice service is asked once. */
export async function GET(request: Request) {
  const limited = guardAiRequest(request, "tts", LIMITS);
  if (limited) return limited;
  const { searchParams } = new URL(request.url);
  return answer(request, { text: searchParams.get("text"), voice: searchParams.get("voice"), lang: searchParams.get("lang") }, "public, max-age=31536000, s-maxage=31536000, immutable");
}

/** Personal or long text: not in the address, not in a shared cache. */
export async function POST(request: Request) {
  const refused = guardAiRequest(request, "tts", LIMITS) ?? guardBodySize(request, 16_384);
  if (refused) return refused;
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid request" }, { status: 400 });
  }
  return answer(request, body && typeof body === "object" ? body : {}, "private, max-age=31536000, immutable");
}
