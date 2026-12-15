import { NextRequest, NextResponse } from "next/server";
import { MsEdgeTTS, OUTPUT_FORMAT } from "msedge-tts";
import { guardAiRequest, guardBodySize } from "@/lib/api-guard";
import { hasSpeakableText, prepareTtsText, toReverentSsml, ttsHash, TTS_MAX_CHARS, TTS_VOICES, type TtsVoice } from "@/lib/tts/text";

export const runtime = "nodejs";

// Reverent Egyptian reading: a little slower and lower than conversational speech.
const PROSODY = { rate: "-12%", pitch: "-3Hz", volume: "+0%" } as const;
const FALLBACK_VOICE = "ar-SA-HamedNeural";
const SYNTH_TIMEOUT_MS = 20_000;

// Per-instance cache of recent clips (the client also caches them in Cache Storage).
const CACHE_MAX = 64;
const cache = new Map<string, Buffer>();
function remember(key: string, buf: Buffer) {
  cache.set(key, buf);
  if (cache.size > CACHE_MAX) cache.delete(cache.keys().next().value as string);
}

async function synthesize(ssmlBody: string, voice: string): Promise<Buffer> {
  const tts = new MsEdgeTTS({});
  await tts.setMetadata(voice, OUTPUT_FORMAT.AUDIO_24KHZ_48KBITRATE_MONO_MP3);
  const { audioStream } = tts.toStream(ssmlBody, PROSODY);
  const chunks: Buffer[] = [];
  const done = (async () => {
    for await (const chunk of audioStream) chunks.push(Buffer.from(chunk as Uint8Array));
  })();
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error("tts timeout")), SYNTH_TIMEOUT_MS);
  });
  try {
    await Promise.race([done, timeout]);
  } finally {
    clearTimeout(timer);
    tts.close();
  }
  const buf = Buffer.concat(chunks);
  if (buf.length < 512) throw new Error("tts returned no audio");
  return buf;
}

export async function POST(req: NextRequest) {
  const rateLimited = guardAiRequest(req, "tts", { perMinute: 30, perDay: 400 });
  if (rateLimited) return rateLimited;
  const tooLarge = guardBodySize(req, 16_384);
  if (tooLarge) return tooLarge;

  let body: { text?: unknown; voice?: unknown };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid request" }, { status: 400 });
  }
  const text = typeof body.text === "string" ? prepareTtsText(body.text) : "";
  if (!hasSpeakableText(text)) return NextResponse.json({ error: "Text is required" }, { status: 400 });
  if (text.length > TTS_MAX_CHARS) return NextResponse.json({ error: "Text is too long" }, { status: 413 });
  const voice: TtsVoice = TTS_VOICES.includes(body.voice as TtsVoice) ? (body.voice as TtsVoice) : "ar-EG-ShakirNeural";

  const key = `${voice}:${ttsHash(text)}:${text.length}`;
  let audio = cache.get(key);
  if (!audio) {
    const ssml = toReverentSsml(text);
    const chain = [voice, ...TTS_VOICES.filter((v) => v !== voice), FALLBACK_VOICE];
    for (const v of chain) {
      try {
        audio = await synthesize(ssml, v);
        break;
      } catch (err) {
        console.warn(`[tts] voice ${v} failed`, err instanceof Error ? err.message : err);
      }
    }
    if (!audio) return NextResponse.json({ error: "Speech is unavailable right now" }, { status: 503 });
    remember(key, audio);
  }

  return new NextResponse(new Uint8Array(audio), {
    status: 200,
    headers: {
      "Content-Type": "audio/mpeg",
      "Content-Length": String(audio.length),
      "Accept-Ranges": "none",
      "Cache-Control": "private, max-age=31536000, immutable",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
