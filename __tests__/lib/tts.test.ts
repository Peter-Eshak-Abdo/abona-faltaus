/**
 * Reverent Arabic read-aloud: text preparation (tashkeel kept, markup/emoji/invisible characters
 * removed, references spoken), SSML escaping (EC-23), chunking of long and unbroken text (EC-18),
 * the /api/tts route (voice fallback, length limits, audio/mpeg + Content-Length, no error text) and
 * the global audio coordinator (EC-06: read-aloud and hymns never play together).
 *
 * @jest-environment node
 */
import { NextRequest } from "next/server";
import {
  capTtsText,
  chunkTtsText,
  escapeSsml,
  listeningChunks,
  prepareTtsText,
  stripMarkup,
  toReverentSsml,
  TTS_CHUNK_CHARS,
  TTS_MAX_CHARS,
  ttsHash,
} from "@/lib/tts/text";
import { claimAudio, currentAudioOwner, releaseAudio, stopAllAudio } from "@/lib/audio/coordinator";
import { __resetModelRouterForTests, setAiTelemetrySink } from "@/lib/ai/model-router";
import { __resetRateLimitsForTests } from "@/lib/rate-limit";

const ssmlSeen: string[] = [];
let failVoices = new Set<string>();
jest.mock("msedge-tts", () => {
  const { Readable } = jest.requireActual("node:stream");
  class MsEdgeTTS {
    voice = "";
    async setMetadata(voice: string) {
      this.voice = voice;
    }
    toStream(input: string) {
      ssmlSeen.push(input);
      if (failVoices.has(this.voice)) {
        const audioStream = new Readable({ read() {} });
        process.nextTick(() => audioStream.destroy(new Error("ws closed")));
        return { audioStream, metadataStream: null };
      }
      return { audioStream: Readable.from([Buffer.alloc(2048, 7)]), metadataStream: null };
    }
    close() {}
  }
  return { MsEdgeTTS, OUTPUT_FORMAT: { AUDIO_24KHZ_48KBITRATE_MONO_MP3: "mp3" } };
});

// Imported after the mock is registered.
// eslint-disable-next-line @typescript-eslint/no-require-imports
const { GET, POST } = require("@/app/api/tts/route") as typeof import("@/app/api/tts/route");
// eslint-disable-next-line @typescript-eslint/no-require-imports
const { __resetSpeechForTests, pcmOf, toMp3 } = require("@/lib/tts/providers") as typeof import("@/lib/tts/providers");

const post = (body: unknown) =>
  new NextRequest("http://localhost/api/tts", {
    method: "POST",
    headers: { "content-type": "application/json", "x-forwarded-for": "198.51.100.7", origin: "http://localhost", host: "localhost" },
    body: JSON.stringify(body),
  });

describe("prepareTtsText", () => {
  it("keeps تشكيل and drops markup, emoji, invisible characters and verse numbers", () => {
    const out = prepareTtsText("<p>**لأَنَّهُ** هكَذَا (16) أَحَبَّ اللهُ 🙏‏ الْعَالَمَ</p>");
    expect(out).toBe("لأَنَّهُ هكَذَا أَحَبَّ اللهُ الْعَالَمَ.");
    expect(out).toMatch(/[ً-ْ]/);
  });

  it("reads references and Arabic-Indic digits as chapter and verse", () => {
    expect(prepareTtsText("(يوحنا ٣: ١٦)")).toBe("يوحنا، الأصحاح 3، الآية 16");
    expect(prepareTtsText("مز 23:1-3")).toBe("مز، الأصحاح 23، الآيات من 1 إلى 3");
  });

  it("normalizes Latin punctuation and runs of dots", () => {
    expect(prepareTtsText("سلام , نعمة ; محبة?..")).toBe("سلام، نعمة؛ محبة؟.");
  });

  it("strips Markdown links, headings and code", () => {
    expect(stripMarkup("# عنوان\n- [المزيد](https://x.y) `code`")).not.toMatch(/[#[\]()`]|https/);
  });
});

describe("entities and English", () => {
  it("decodes entities once only", () => {
    expect(stripMarkup("a &amp;lt;b&amp;gt; &lt; &amp;quot;")).toBe("a &lt;b&gt; < &quot;");
  });
  it("reads an English reference in English", () => {
    expect(prepareTtsText("<b>God is love</b> (1 John 4:8-9)", "en")).toBe("God is love 1 John, chapter 4, verses 8 to 9");
  });
  it("starts with a short piece, then long ones, and loses nothing", () => {
    const text = "الرب راعي فلا يعوزني شيء، في مراع خضر يربضني. ".repeat(40).trim();
    const chunks = listeningChunks(text);
    expect(chunks[0].length).toBeLessThanOrEqual(170);
    expect(Math.max(...chunks.slice(1).map((c) => c.length))).toBeGreaterThan(250);
    expect(chunks.join(" ")).toBe(text);
    expect(listeningChunks("")).toEqual([]);
  });
});

describe("SSML safety (EC-23)", () => {
  it("escapes XML so text can never become markup", () => {
    expect(escapeSsml(`a < b & "c" 'd' >`)).toBe("a &lt; b &amp; &quot;c&quot; &apos;d&apos; &gt;");
    const ssml = toReverentSsml(prepareTtsText('نعم & لا </prosody><voice name="evil">'));
    expect(ssml).not.toMatch(/<\/prosody>|<voice/);
    expect(ssml).toContain("&amp;");
  });

  it("adds calm pauses only as <break> elements", () => {
    expect(toReverentSsml("سلام. نعمة، محبة")).toBe('سلام.<break time="550ms"/> نعمة،<break time="200ms"/> محبة');
  });
});

describe("chunking (EC-18)", () => {
  it("cuts at sentence ends and never exceeds the chunk size", () => {
    const text = Array.from({ length: 40 }, (_, i) => `هذه هي الجملة رقم ${i} في النص الطويل.`).join(" ");
    const chunks = chunkTtsText(text);
    expect(chunks.length).toBeGreaterThan(1);
    for (const c of chunks) expect(c.length).toBeLessThanOrEqual(TTS_CHUNK_CHARS);
    expect(chunks.every((c) => c.endsWith("."))).toBe(true);
    expect(chunks.join(" ")).toBe(text);
  });

  it("hard-cuts one unbroken run and terminates", () => {
    const run = "ا".repeat(TTS_CHUNK_CHARS * 3 + 7);
    const chunks = chunkTtsText(run);
    expect(chunks.join("")).toBe(run);
    expect(Math.max(...chunks.map((c) => c.length))).toBeLessThanOrEqual(TTS_CHUNK_CHARS);
  });

  it("caps a very long reading at a sentence end", () => {
    const capped = capTtsText("جملة أولى. ".repeat(3000), 1000);
    expect(capped.length).toBeLessThanOrEqual(1000);
    expect(capped.endsWith(".")).toBe(true);
  });

  it("hashes deterministically", () => {
    expect(ttsHash("سلام")).toBe(ttsHash("سلام"));
    expect(ttsHash("سلام")).not.toBe(ttsHash("سلام."));
  });
});

describe("speech samples", () => {
  it("reads raw samples and WAV files, and refuses other formats", () => {
    const samples = Int16Array.from([1, -2, 300, 4]);
    const raw = Buffer.from(samples.buffer);
    expect(pcmOf(raw, "audio/L16;codec=pcm;rate=16000")).toEqual({ samples, rate: 16000 });
    const wav = (channels: number) => {
      const h = Buffer.alloc(44);
      h.write("RIFF", 0); h.write("WAVEfmt ", 8); h.writeUInt32LE(16, 16); h.writeUInt16LE(1, 20); h.writeUInt16LE(channels, 22);
      h.writeUInt32LE(24000, 24); h.writeUInt16LE(16, 34); h.write("data", 36); h.writeUInt32LE(0xffffffff, 40);
      return Buffer.concat([h, raw]);
    };
    expect(pcmOf(wav(1), "audio/wav")).toEqual({ samples, rate: 24000 });
    expect(() => pcmOf(wav(2), "audio/wav")).toThrow();
  });
  it("encodes one second into about 6 kB", () => {
    const mp3 = toMp3({ samples: new Int16Array(24000).map((_, i) => Math.sin(i / 8) * 9000), rate: 24000 });
    expect(mp3.length).toBeGreaterThan(5000);
    expect(mp3.length).toBeLessThan(8000);
  });
});

describe("POST /api/tts", () => {
  const realFetch = global.fetch;
  afterEach(() => {
    global.fetch = realFetch;
  });
  beforeEach(() => {
    ssmlSeen.length = 0;
    failVoices = new Set();
    __resetRateLimitsForTests();
    __resetSpeechForTests();
    __resetModelRouterForTests();
    setAiTelemetrySink(() => {});
    delete process.env.GOOGLE_GENERATIVE_AI_API_KEY;
    delete process.env.GEMINI_API_KEY;
    jest.spyOn(console, "warn").mockImplementation(() => {});
  });

  it("returns audio/mpeg with Content-Length, an Egyptian voice and escaped SSML", async () => {
    const res = await POST(post({ text: "أبانا الذي في السموات & <b>ليتقدس</b> اسمك" }));
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toBe("audio/mpeg");
    const body = new Uint8Array(await res.arrayBuffer());
    expect(res.headers.get("content-length")).toBe(String(body.byteLength));
    expect(body.byteLength).toBeGreaterThan(512);
    expect(ssmlSeen[0]).toContain("&amp;");
    expect(ssmlSeen[0]).not.toContain("<b>");
  });

  // ---- Provider chain: Edge (refused) → Gemini → Google Translate → 503
  const pcm = Buffer.from(Int16Array.from({ length: 24_000 }, (_, i) => Math.sin(i / 10) * 8000).buffer).toString("base64");
  const gemini = () => Response.json({ candidates: [{ content: { parts: [{ inlineData: { mimeType: "audio/l16; rate=24000", data: pcm } }] } }] });
  const net = (answers: Record<string, () => Response>) => {
    const seen: string[] = [];
    global.fetch = jest.fn(async (input: unknown) => {
      const host = new URL(String(input)).hostname;
      seen.push(host);
      const reply = answers[host];
      if (!reply) throw new TypeError("fetch failed");
      return reply();
    }) as never;
    return seen;
  };
  const GEMINI = "generativelanguage.googleapis.com";
  const PUBLIC = "translate.google.com";
  const isMp3 = (b: Uint8Array) => b[0] === 0xff && (b[1] & 0xe0) === 0xe0;

  it("uses the Gemini speech model when Microsoft refuses, as a real MP3", async () => {
    failVoices = new Set(["ar-EG-ShakirNeural"]);
    process.env.GOOGLE_GENERATIVE_AI_API_KEY = "test";
    const seen = net({ [GEMINI]: gemini });
    const res = await POST(post({ text: "نص مختلف للتجربة الثانية" }));
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toBe("audio/mpeg");
    expect(isMp3(new Uint8Array(await res.arrayBuffer()))).toBe(true);
    expect(seen).toEqual([GEMINI]);
    // Refused once: not asked again for a while, so the next text does not wait for it.
    await POST(post({ text: "نص آخر بعد الرفض" }));
    expect(ssmlSeen).toHaveLength(1);
  });

  it("then the public voice, in pieces of at most 200 characters", async () => {
    failVoices = new Set(["ar-EG-ShakirNeural"]);
    process.env.GOOGLE_GENERATIVE_AI_API_KEY = "test";
    const seen = net({ [GEMINI]: () => new Response("{}", { status: 429 }), [PUBLIC]: () => new Response(new Uint8Array(1000).fill(255), { headers: { "content-type": "audio/mpeg" } }) });
    const res = await POST(post({ text: "كلمة طيبة. ".repeat(40) }));
    expect(res.status).toBe(200);
    expect(res.headers.get("content-length")).toBe("3000");
    expect(seen.filter((h) => h === PUBLIC)).toHaveLength(3);
  });

  it("reads English with an English voice", async () => {
    expect((await POST(post({ text: "In the beginning was the Word (1) — John 1:1", lang: "en" }))).status).toBe(200);
    expect(ssmlSeen[0]).toContain("John,<break");
    expect(ssmlSeen[0]).toContain("chapter 1");
    expect(ssmlSeen[0]).not.toMatch(/[ء-ي]/);
  });

  it("GET: the same clip for everyone, with byte ranges for Safari", async () => {
    const get = (range?: string) => GET(new Request(`http://localhost/api/tts?${new URLSearchParams({ text: "الله محبة" })}`, { headers: range ? { range } : {} }));
    const whole = await get();
    const size = Number(whole.headers.get("content-length"));
    expect([whole.status, whole.headers.get("accept-ranges"), size]).toEqual([200, "bytes", 2048]);
    expect(whole.headers.get("cache-control")).toMatch(/^public/);
    const first = await get("bytes=0-1");
    expect([first.status, first.headers.get("content-range"), (await first.arrayBuffer()).byteLength]).toEqual([206, "bytes 0-1/2048", 2]);
    const tail = await get("bytes=-100");
    expect([tail.status, tail.headers.get("content-range")]).toEqual([206, "bytes 1948-2047/2048"]);
    expect((await get("bytes=2048-")).status).toBe(416);
    expect((await get("lines=1")).status).toBe(200);
  });

  it("answers 503 with a generic message when every voice fails", async () => {
    failVoices = new Set(["ar-EG-ShakirNeural"]);
    net({});
    const res = await POST(post({ text: "نص ثالث لن يُنطق" }));
    expect(res.status).toBe(503);
    expect(JSON.stringify(await res.json())).not.toMatch(/ws closed|Error/);
  });

  it("uses Azure Speech when it is configured, and Edge only when Azure fails", async () => {
    const realFetch = global.fetch;
    const fetchMock = jest.fn(async (..._args: [string, RequestInit]) => new Response(new Uint8Array(2048)));
    global.fetch = fetchMock as unknown as typeof fetch;
    process.env.AZURE_SPEECH_KEY = "k";
    process.env.AZURE_SPEECH_REGION = "westeurope";
    try {
      expect((await POST(post({ text: "سلام & نعمة" }))).status).toBe(200);
      const [url, init] = fetchMock.mock.calls[0];
      expect(url).toBe("https://westeurope.tts.speech.microsoft.com/cognitiveservices/v1");
      expect(init.body).toContain('<voice name="ar-EG-ShakirNeural"><prosody rate="-12%" pitch="-3Hz">سلام &amp; نعمة');
      expect(ssmlSeen).toHaveLength(0);

      fetchMock.mockResolvedValueOnce(new Response("no", { status: 401 }));
      expect((await POST(post({ text: "نص آخر بعد فشل الخدمة" }))).status).toBe(200);
      expect(ssmlSeen).toHaveLength(1);

      process.env.AZURE_SPEECH_REGION = "evil.example/"; // never becomes part of a host name
      fetchMock.mockClear();
      await POST(post({ text: "نص ثالث مختلف" }));
      expect(fetchMock).not.toHaveBeenCalled();
    } finally {
      global.fetch = realFetch;
      delete process.env.AZURE_SPEECH_KEY;
      delete process.env.AZURE_SPEECH_REGION;
    }
  });

  it("rejects empty and over-long text", async () => {
    expect((await POST(post({ text: "  <br/> " }))).status).toBe(400);
    expect((await POST(post({ text: "كلمة ".repeat(TTS_MAX_CHARS) }))).status).toBe(413);
    expect((await POST(post({ text: 42 }))).status).toBe(400);
  });
});

describe("audio coordinator (EC-06)", () => {
  afterEach(() => stopAllAudio());

  it("pauses the previous source when another one starts", () => {
    const hymn = jest.fn();
    const tts = jest.fn();
    claimAudio("hymn", hymn);
    claimAudio("tts", tts);
    expect(hymn).toHaveBeenCalledTimes(1);
    expect(currentAudioOwner()).toBe("tts");
    claimAudio("hymn", hymn);
    expect(tts).toHaveBeenCalledTimes(1);
    releaseAudio("hymn");
    expect(currentAudioOwner()).toBeNull();
  });

  it("re-claiming by the same source does not pause it", () => {
    const tts = jest.fn();
    claimAudio("tts", tts);
    claimAudio("tts", tts);
    expect(tts).not.toHaveBeenCalled();
  });
});

describe("hostile markup", () => {
  it("drops script and style blocks, closed or not, whatever their case", () => {
    expect(prepareTtsText("سلام <SCRIPT>alert(1)</script> لكم <style>p{}</style> جميعا").replace(/\s+/g, " ")).toMatch(/سلام لكم جميعا/);
    expect(prepareTtsText("سلام <style>لكم")).toMatch(/سلام\s+لكم/);
  });

  it.each(["<style", "<script>", "<", "[", "![", "`", "```", "**a", "_a", "<br ", "1", " ", "\n", "(1"])("stays fast on thousands of %s", (piece) => {
    const started = performance.now();
    prepareTtsText(piece.repeat(Math.ceil(40_000 / piece.length)));
    expect(performance.now() - started).toBeLessThan(500);
  });
});
