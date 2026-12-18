// lib/tts/providers.ts — who turns text into speech, in order. SERVER ONLY.
//
//   1. azure     Azure Speech, Egyptian neural voices: the supported service (AZURE_SPEECH_KEY + AZURE_SPEECH_REGION).
//   2. edge      the same voices through Edge's read-aloud service. Not a public API: Microsoft has refused servers (403)
//                since 2026, so one refusal skips it for half an hour.
//   3. gemini    Google's speech models with the key the AI features already use (model router, task "speech").
//   4. translate Google Translate's voice: plain, not a documented API, but it has no daily limit. TTS_PUBLIC_FALLBACK=off
//                removes it.
//
// When all of them fail the browser reads with the device's own voice (lib/audio/tts-player.ts).
import { Mp3Encoder } from "@breezystack/lamejs";
import { MsEdgeTTS, OUTPUT_FORMAT } from "msedge-tts";
import { AiOutputError, runWithFallback } from "@/lib/ai/model-router";
import { chunkTtsText, toReverentSsml, type TtsLang, type TtsVoice } from "@/lib/tts/text";

export interface SpeechRequest {
  /** Prepared text (prepareTtsText). */
  text: string;
  lang: TtsLang;
  voice: TtsVoice;
}
export type Provider = "azure" | "edge" | "gemini" | "translate";

// Reverent reading: a little slower and lower than conversational speech.
const PROSODY = { rate: "-12%", pitch: "-3Hz", volume: "+0%" } as const;
const ENGLISH_VOICE: Record<TtsVoice, string> = { "ar-EG-ShakirNeural": "en-US-GuyNeural", "ar-EG-SalmaNeural": "en-US-JennyNeural" };
const GEMINI_VOICE: Record<TtsVoice, string> = { "ar-EG-ShakirNeural": "Charon", "ar-EG-SalmaNeural": "Kore" };
const MIN_BYTES = 512;

const neural = ({ lang, voice }: SpeechRequest): string => (lang === "en" ? ENGLISH_VOICE[voice] : voice);
const audible = (buf: Buffer, who: string): Buffer => {
  if (buf.length < MIN_BYTES) throw new Error(`${who} returned no audio`);
  return buf;
};

// ---- 1. Azure Speech -----------------------------------------------------------------------------
function azureConfig(): { key: string; region: string } | null {
  const key = process.env.AZURE_SPEECH_KEY?.trim();
  const region = process.env.AZURE_SPEECH_REGION?.trim().toLowerCase();
  return key && region && /^[a-z0-9]{3,30}$/.test(region) ? { key, region } : null;
}

async function azure(req: SpeechRequest): Promise<Buffer> {
  const { key, region } = azureConfig()!;
  const voice = neural(req);
  const res = await fetch(`https://${region}.tts.speech.microsoft.com/cognitiveservices/v1`, {
    method: "POST",
    headers: {
      "Ocp-Apim-Subscription-Key": key,
      "Content-Type": "application/ssml+xml",
      "X-Microsoft-OutputFormat": "audio-24khz-48kbitrate-mono-mp3",
      "User-Agent": "tts",
    },
    body:
      `<speak version="1.0" xmlns="http://www.w3.org/2001/10/synthesis" xml:lang="${voice.slice(0, 5)}"><voice name="${voice}">` +
      `<prosody rate="${PROSODY.rate}" pitch="${PROSODY.pitch}">${toReverentSsml(req.text)}</prosody></voice></speak>`,
    signal: AbortSignal.timeout(10_000),
  });
  if (!res.ok) throw new Error(`Azure Speech answered ${res.status}`);
  return audible(Buffer.from(await res.arrayBuffer()), "Azure Speech");
}

// ---- 2. Edge read-aloud --------------------------------------------------------------------------
async function edge(req: SpeechRequest): Promise<Buffer> {
  const tts = new MsEdgeTTS({});
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error("Edge voice timed out")), 10_000);
  });
  const run = async () => {
    await tts.setMetadata(neural(req), OUTPUT_FORMAT.AUDIO_24KHZ_48KBITRATE_MONO_MP3);
    const chunks: Buffer[] = [];
    for await (const chunk of tts.toStream(toReverentSsml(req.text), PROSODY).audioStream) chunks.push(Buffer.from(chunk as Uint8Array));
    return audible(Buffer.concat(chunks), "Edge voice");
  };
  const work = run();
  work.catch(() => undefined); // it may still fail after the timeout won the race
  try {
    return await Promise.race([work, timeout]);
  } finally {
    clearTimeout(timer);
    tts.close();
  }
}

// ---- 3. Gemini speech ----------------------------------------------------------------------------
/** 16-bit mono samples and their rate out of a WAV file or raw "audio/L16;rate=24000". */
export function pcmOf(data: Buffer, mimeType: string): { samples: Int16Array; rate: number } {
  let rate = Number(/rate=(\d+)/.exec(mimeType)?.[1]) || 24_000;
  let body = data;
  if (data.length > 44 && data.toString("latin1", 0, 4) === "RIFF") {
    let at = 12;
    while (at + 8 <= data.length) {
      const id = data.toString("latin1", at, at + 4);
      const size = data.readUInt32LE(at + 4);
      if (id === "fmt ") {
        if (data.readUInt16LE(at + 8) !== 1 || data.readUInt16LE(at + 10) !== 1 || data.readUInt16LE(at + 22) !== 16) throw new Error("unexpected WAV format");
        rate = data.readUInt32LE(at + 12);
      } else if (id === "data") {
        body = data.subarray(at + 8, Math.min(data.length, at + 8 + size)); // streamed files write 0xFFFFFFFF as the size
        break;
      }
      at += 8 + size + (size % 2);
    }
  }
  const samples = new Int16Array(body.length >> 1);
  for (let i = 0; i < samples.length; i++) samples[i] = body.readInt16LE(i * 2);
  return { samples, rate };
}

/** A minute of speech is 2.9 MB as samples and 0.36 MB as MP3, which every browser plays and can be kept offline. */
export function toMp3({ samples, rate }: { samples: Int16Array; rate: number }, kbps = 48): Buffer {
  const encoder = new Mp3Encoder(1, rate, kbps);
  const out: Uint8Array[] = [];
  for (let i = 0; i < samples.length; i += 1152) {
    const part = encoder.encodeBuffer(samples.subarray(i, i + 1152));
    if (part.length) out.push(Uint8Array.from(part));
  }
  const tail = encoder.flush();
  if (tail.length) out.push(Uint8Array.from(tail));
  return Buffer.concat(out);
}

const geminiKey = () => process.env.GOOGLE_GENERATIVE_AI_API_KEY || process.env.GEMINI_API_KEY;

async function gemini(req: SpeechRequest): Promise<Buffer> {
  const result = await runWithFallback(
    "speech",
    async (model, signal) => {
      const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-goog-api-key": geminiKey() as string },
        body: JSON.stringify({
          contents: [{ parts: [{ text: req.text }] }],
          generationConfig: { responseModalities: ["AUDIO"], speechConfig: { voiceConfig: { prebuiltVoiceConfig: { voiceName: GEMINI_VOICE[req.voice] } } } },
        }),
        signal,
      });
      if (!res.ok) throw Object.assign(new Error(`speech model answered ${res.status}`), { status: res.status });
      const body = (await res.json()) as { candidates?: { content?: { parts?: { inlineData?: { mimeType?: string; data?: string } }[] } }[] };
      const clip = body.candidates?.[0]?.content?.parts?.find((p) => p.inlineData?.data)?.inlineData;
      if (!clip?.data) throw new AiOutputError("empty");
      const pcm = pcmOf(Buffer.from(clip.data, "base64"), clip.mimeType ?? "");
      if (pcm.samples.length < pcm.rate / 4) throw new AiOutputError("empty");
      return toMp3(pcm);
    },
    // A free key allows only a few clips a minute: move on soon instead of keeping the listener waiting.
    { budgetMs: 13_000, attemptMs: 10_000 },
  );
  if (!result.ok) throw new Error(`speech models: ${result.kind}`);
  return audible(result.value, "speech model");
}

// ---- 4. Google Translate's voice -----------------------------------------------------------------
async function translate(req: SpeechRequest): Promise<Buffer> {
  // At most 200 characters a request; MP3 frames of one format can be joined.
  const parts = chunkTtsText(req.text, 190);
  const clips = await Promise.all(
    parts.map(async (text) => {
      const query = new URLSearchParams({ ie: "UTF-8", client: "tw-ob", tl: req.lang, q: text });
      const res = await fetch(`https://translate.google.com/translate_tts?${query}`, { signal: AbortSignal.timeout(8_000) });
      if (!res.ok || !res.headers.get("content-type")?.includes("audio")) throw new Error(`public voice answered ${res.status}`);
      return Buffer.from(await res.arrayBuffer());
    }),
  );
  return audible(Buffer.concat(clips), "public voice");
}

// ---- The chain -----------------------------------------------------------------------------------
const RUN: Record<Provider, (req: SpeechRequest) => Promise<Buffer>> = { azure, edge, gemini, translate };
const REST_MS: Record<Provider, number> = { azure: 60_000, edge: 30 * 60_000, gemini: 2 * 60_000, translate: 20_000 };
const restingUntil = new Map<Provider, number>();

export function configuredProviders(env: Record<string, string | undefined> = process.env): Provider[] {
  return [
    ...(azureConfig() ? (["azure"] as const) : []),
    "edge",
    ...(env.GOOGLE_GENERATIVE_AI_API_KEY || env.GEMINI_API_KEY ? (["gemini"] as const) : []),
    ...(env.TTS_PUBLIC_FALLBACK?.toLowerCase() === "off" ? [] : (["translate"] as const)),
  ];
}

/** An MP3 from the first provider that answers, or null when none does. */
export async function synthesize(req: SpeechRequest, now = Date.now()): Promise<{ audio: Buffer; provider: Provider } | null> {
  for (const provider of configuredProviders()) {
    if ((restingUntil.get(provider) ?? 0) > now) continue;
    try {
      return { audio: await RUN[provider](req), provider };
    } catch (err) {
      console.warn(`[tts] ${provider} failed:`, err instanceof Error ? err.message : err);
      restingUntil.set(provider, now + REST_MS[provider]);
    }
  }
  return null;
}

export function __resetSpeechForTests(): void {
  restingUntil.clear();
}

