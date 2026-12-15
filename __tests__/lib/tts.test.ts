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
  prepareTtsText,
  stripMarkup,
  toReverentSsml,
  TTS_CHUNK_CHARS,
  TTS_MAX_CHARS,
  ttsHash,
} from "@/lib/tts/text";
import { claimAudio, currentAudioOwner, releaseAudio, stopAllAudio } from "@/lib/audio/coordinator";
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
const { POST } = require("@/app/api/tts/route") as typeof import("@/app/api/tts/route");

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

describe("POST /api/tts", () => {
  beforeEach(() => {
    ssmlSeen.length = 0;
    failVoices = new Set();
    __resetRateLimitsForTests();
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

  it("falls back to the next voice when one fails", async () => {
    failVoices = new Set(["ar-EG-ShakirNeural"]);
    const res = await POST(post({ text: "نص مختلف للتجربة الثانية" }));
    expect(res.status).toBe(200);
    expect(ssmlSeen.length).toBe(2);
  });

  it("answers 503 with a generic message when every voice fails", async () => {
    failVoices = new Set(["ar-EG-ShakirNeural", "ar-EG-SalmaNeural", "ar-SA-HamedNeural"]);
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
