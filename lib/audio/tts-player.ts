"use client";
// The app's single read-aloud player.
//
// speak(text) → prepared text → chunks (a short one first, then ~450 characters). Each chunk is fetched from /api/tts
// once and kept in Cache Storage, so the same verse plays offline next time; the next chunk is prefetched while the
// current one plays. One reusable <audio> element is "unlocked" during the user's tap (iOS Safari only plays media
// started from a gesture). Speed and voice are remembered.
// When the site's voices cannot be had (offline, or every provider failed) the device's own voice reads instead; an
// error is shown only when the device has no voice for the language either.
import { claimAudio, releaseAudio } from "./coordinator";
import { capTtsText, chunkTtsText, hasSpeakableText, listeningChunks, prepareTtsText, ttsHash, TTS_DEFAULT_SPEED, TTS_SPEEDS, TTS_VOICES, type TtsLang, type TtsVoice } from "@/lib/tts/text";

export type TtsStatus = "idle" | "loading" | "playing" | "paused" | "error";
export type TtsError = "server" | "offline" | "unsupported" | "blocked" | null;

export interface TtsState {
  status: TtsStatus;
  /** Which text is loaded (the caller's key), so several Listen buttons know which one is active. */
  key: string | null;
  progress: number;
  error: TtsError;
  speed: number;
  /** True while the device voice reads because the site's voice is not available. */
  deviceVoice: boolean;
}

const OWNER = "tts";
const CACHE = "tts-audio-v2";
const OLD_CACHES = ["tts-audio-v1"]; // its keys did not know the chosen voice
const SPEED_KEY = "tts_speed";
const VOICE_KEY = "tts_voice";
const FETCH_TIMEOUT_MS = 30_000;
const MAX_GET_URL = 6_000;
// 0.1 s of silence (8 kHz, 8-bit PCM WAV), played inside the tap to unlock the element on iOS.
let silentUri: string | null = null;
function silentWav(): string {
  if (silentUri) return silentUri;
  const samples = 800;
  const bytes = new Uint8Array(44 + samples);
  const view = new DataView(bytes.buffer);
  const ascii = (o: number, t: string) => [...t].forEach((c, k) => view.setUint8(o + k, c.charCodeAt(0)));
  ascii(0, "RIFF");
  view.setUint32(4, 36 + samples, true);
  ascii(8, "WAVEfmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true); // PCM
  view.setUint16(22, 1, true); // mono
  view.setUint32(24, 8000, true);
  view.setUint32(28, 8000, true);
  view.setUint16(32, 1, true);
  view.setUint16(34, 8, true);
  ascii(36, "data");
  view.setUint32(40, samples, true);
  bytes.fill(128, 44); // 8-bit silence is the midpoint
  silentUri = `data:audio/wav;base64,${btoa(String.fromCharCode(...bytes))}`;
  return silentUri;
}

/** The voice chosen in Settings; undefined means the server's default. Plain text, so the account can carry it. */
export function readVoice(): TtsVoice | undefined {
  try {
    const v = localStorage.getItem(VOICE_KEY);
    return TTS_VOICES.find((x) => x === v);
  } catch {
    return undefined;
  }
}

function readSpeed(): number {
  try {
    const v = Number(localStorage.getItem(SPEED_KEY));
    return (TTS_SPEEDS as readonly number[]).includes(v) ? v : TTS_DEFAULT_SPEED;
  } catch {
    return TTS_DEFAULT_SPEED;
  }
}

const SERVER_STATE: TtsState = { status: "idle", key: null, progress: 0, error: null, speed: TTS_DEFAULT_SPEED, deviceVoice: false };
let state: TtsState = SERVER_STATE;
let speedLoaded = false;
const listeners = new Set<() => void>();

function set(patch: Partial<TtsState>) {
  state = { ...state, ...patch };
  listeners.forEach((l) => l());
}

export function subscribeTts(cb: () => void): () => void {
  listeners.add(cb);
  return () => listeners.delete(cb);
}
export function getTtsState(): TtsState {
  if (!speedLoaded && typeof window !== "undefined") {
    speedLoaded = true;
    if ("caches" in window) for (const old of OLD_CACHES) caches.delete(old).catch(() => undefined);
    state = { ...state, speed: readSpeed() };
  }
  return state;
}
export function getTtsServerState(): TtsState {
  return SERVER_STATE;
}

let audio: HTMLAudioElement | null = null;
let session = 0;
let abort: AbortController | null = null;
let objectUrl: string | null = null;
interface SpeakOptions {
  key: string;
  voice?: TtsVoice;
  /** Language of the text; Arabic when left out. */
  lang?: TtsLang;
  /** Someone's own words (notes, chat): never in an address or a shared cache. */
  personal?: boolean;
  /** Called when the whole text has been read (not when it is stopped). */
  onEnd?: () => void;
}
let lastRequest: (SpeakOptions & { text: string }) | null = null;

function element(): HTMLAudioElement {
  if (!audio) {
    audio = new Audio();
    audio.preload = "auto";
    audio.setAttribute("playsinline", "");
    (audio as HTMLAudioElement & { preservesPitch?: boolean }).preservesPitch = true;
  }
  return audio;
}

/** Call synchronously inside the click/tap handler, before any await. */
function unlock() {
  const el = element();
  const silent = silentWav();
  el.src = silent;
  const done = () => {
    // The first real chunk may already be playing: only stop the silent clip.
    if (el.src === silent) el.pause();
  };
  void el.play().then(done, done);
  // The device voice may be needed later, when the gesture is over: iOS wants its first use inside one too.
  try {
    if (window.speechSynthesis && typeof SpeechSynthesisUtterance !== "undefined") {
      const warmUp = new SpeechSynthesisUtterance("");
      warmUp.volume = 0;
      window.speechSynthesis.speak(warmUp);
    }
  } catch {
    // no device voice
  }
}

function isNetworkFailure(err: unknown): boolean {
  if (navigator.onLine === false) return true;
  return err instanceof TypeError || (err instanceof DOMException && (err.name === "TimeoutError" || err.name === "NetworkError"));
}

const cacheKeyOf = (text: string, o: SpeakOptions) => `/__tts/${o.lang ?? "ar"}/${o.voice ?? "default"}/${ttsHash(text)}-${text.length}.mp3`;

function request(text: string, o: SpeakOptions, signal: AbortSignal): Promise<Response> {
  const body = { text, lang: o.lang ?? "ar", ...(o.voice && { voice: o.voice }) };
  const url = `/api/tts?${new URLSearchParams(body)}`;
  // Scripture and prayers are the same for everyone: a GET lets the CDN keep the clip.
  if (!o.personal && url.length <= MAX_GET_URL) return fetch(url, { signal });
  return fetch("/api/tts", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body), signal });
}

async function clip(text: string, o: SpeakOptions, signal: AbortSignal): Promise<Blob> {
  const cacheKey = cacheKeyOf(text, o);
  let store: Cache | null = null;
  try {
    store = "caches" in window ? await caches.open(CACHE) : null;
    const hit = await store?.match(cacheKey);
    if (hit) {
      const blob = await hit.blob();
      if (blob.size > 512) return new Blob([blob], { type: "audio/mpeg" });
    }
  } catch {
    store = null; // Cache Storage blocked (private mode, storage disabled)
  }
  const timeout = AbortSignal.timeout(FETCH_TIMEOUT_MS);
  const res = await request(text, o, AbortSignal.any ? AbortSignal.any([signal, timeout]) : signal);
  if (!res.ok) throw Object.assign(new Error(`tts ${res.status}`), { status: res.status });
  const buf = await res.arrayBuffer();
  if (buf.byteLength < 512 || !res.headers.get("content-type")?.startsWith("audio/")) throw new Error("tts empty");
  const blob = new Blob([buf], { type: "audio/mpeg" });
  try {
    await store?.put(cacheKey, new Response(blob, { headers: { "Content-Type": "audio/mpeg", "Content-Length": String(buf.byteLength) } }));
  } catch {
    // quota: play without caching
  }
  return blob;
}

/** The device's voices; some browsers fill the list only after a moment. */
async function deviceVoices(synth: SpeechSynthesis): Promise<SpeechSynthesisVoice[]> {
  const now = synth.getVoices();
  if (now.length) return now;
  return new Promise((resolve) => {
    const done = () => resolve(synth.getVoices());
    synth.addEventListener?.("voiceschanged", done, { once: true });
    setTimeout(done, 1_000);
  });
}

const DEVICE_START_MS = 4_000;

async function speakWithDevice(rest: string, o: SpeakOptions, my: number, from: number, reason: "server" | "offline") {
  const lang = o.lang ?? "ar";
  const fail = () => {
    if (my !== session) return;
    window.speechSynthesis?.cancel();
    releaseAudio(OWNER);
    set({ status: "error", error: reason, deviceVoice: false });
  };
  const synth = window.speechSynthesis;
  if (!synth || typeof SpeechSynthesisUtterance === "undefined") return fail();
  const voices = await deviceVoices(synth);
  if (my !== session) return;
  const matching = voices.filter((v) => v.lang.toLowerCase().startsWith(lang));
  // A list without the language means silence or gibberish. An empty list (Android WebView) says nothing: try.
  if (voices.length && !matching.length) return fail();
  const voice = matching.find((v) => v.lang.replace("_", "-") === "ar-EG") ?? matching[0];
  synth.cancel();
  // Short pieces: desktop Chrome goes silent after about 15 seconds of one utterance.
  const parts = chunkTtsText(rest, 180);
  let started = false;
  parts.forEach((part, i) => {
    const u = new SpeechSynthesisUtterance(part);
    u.lang = voice?.lang ?? (lang === "en" ? "en-US" : "ar-EG");
    if (voice) u.voice = voice;
    u.rate = Math.max(0.6, state.speed * 0.95);
    u.onstart = () => {
      if (my !== session || started) return;
      started = true;
      set({ status: "playing", deviceVoice: true, error: null });
    };
    u.onerror = (e) => {
      if (e.error !== "interrupted" && e.error !== "canceled") fail();
    };
    u.onend = () => {
      if (my !== session) return;
      set({ progress: from + ((1 - from) * (i + 1)) / parts.length });
      if (i + 1 === parts.length) finish(my);
    };
    synth.speak(u);
  });
  setTimeout(() => {
    if (!started) fail();
  }, DEVICE_START_MS);
}

function finish(my: number) {
  if (my !== session) return;
  releaseAudio(OWNER);
  set({ status: "idle", progress: 1, deviceVoice: false });
  lastRequest?.onEnd?.();
}

/** Reads `text` aloud. Must be called from a user gesture (click / key press). */
export function speak(text: string, opts: SpeakOptions): void {
  const prepared = capTtsText(prepareTtsText(text, opts.lang));
  stopInternal();
  if (!hasSpeakableText(prepared)) return;
  const my = ++session;
  const o: SpeakOptions = { ...opts, voice: opts.voice ?? readVoice() };
  lastRequest = { ...o, text };
  unlock();
  claimAudio(OWNER, () => pause());
  abort = new AbortController();
  const signal = abort.signal;
  const chunks = listeningChunks(prepared);
  set({ status: "loading", key: opts.key, progress: 0, error: null, deviceVoice: false });

  const el = element();
  let next: Promise<Blob> | null = clip(chunks[0], o, signal);

  const onDevice = (i: number, reason: "server" | "offline") => {
    next = null;
    el.onerror = el.onended = el.ontimeupdate = null;
    return speakWithDevice(chunks.slice(i).join(" "), o, my, i / chunks.length, reason);
  };

  const playChunk = async (i: number): Promise<void> => {
    if (my !== session) return;
    if (objectUrl) URL.revokeObjectURL(objectUrl); // the previous chunk is over
    objectUrl = null;
    let blob: Blob;
    try {
      blob = await next!;
    } catch (err) {
      if (my !== session || signal.aborted) return;
      return onDevice(i, isNetworkFailure(err) ? "offline" : "server");
    }
    if (my !== session) return;
    next = i + 1 < chunks.length ? clip(chunks[i + 1], o, signal) : null;
    next?.catch(() => undefined); // handled when awaited
    objectUrl = URL.createObjectURL(blob);
    el.src = objectUrl;
    el.playbackRate = state.speed;
    el.ontimeupdate = () => {
      if (my !== session || !el.duration) return;
      set({ progress: Math.min(1, (i + el.currentTime / el.duration) / chunks.length) });
    };
    el.onended = () => {
      if (my !== session) return;
      if (i + 1 < chunks.length) void playChunk(i + 1);
      else finish(my);
    };
    el.onerror = () => {
      if (my !== session) return;
      // A clip that cannot be decoded must not be found again next time.
      if ("caches" in window) void caches.open(CACHE).then((store) => store.delete(cacheKeyOf(chunks[i], o)));
      void onDevice(i, "server");
    };
    if (state.status === "paused") return; // paused while it was being prepared: resume() plays it
    try {
      await el.play();
      if (my === session) set({ status: "playing" });
    } catch (err) {
      if (my !== session || el.error) return; // a broken clip is handled by onerror
      const name = err instanceof DOMException ? err.name : "";
      if (name === "NotAllowedError") set({ status: "error", error: "blocked" });
      else if (name !== "AbortError") void onDevice(i, "server");
    }
  };
  void playChunk(0);
}

export function pause(): void {
  if (state.deviceVoice) window.speechSynthesis?.pause();
  else audio?.pause();
  if (state.status === "playing" || state.status === "loading") set({ status: "paused" });
}

/** Must be called from a user gesture. */
export function resume(): void {
  if (state.status !== "paused") return;
  claimAudio(OWNER, () => pause());
  if (state.deviceVoice) {
    window.speechSynthesis?.resume();
    set({ status: "playing" });
    return;
  }
  if (!objectUrl) return set({ status: "loading" }); // still being prepared: it starts by itself
  void audio?.play().then(
    () => set({ status: "playing" }),
    () => set({ status: "error", error: "blocked" }),
  );
}

function stopInternal() {
  session++;
  abort?.abort();
  abort = null;
  if (audio) {
    audio.onended = null;
    audio.ontimeupdate = null;
    audio.onerror = null;
    audio.pause();
    audio.removeAttribute("src");
    audio.load();
  }
  if (objectUrl) {
    URL.revokeObjectURL(objectUrl);
    objectUrl = null;
  }
  if (typeof window !== "undefined") window.speechSynthesis?.cancel();
}

export function stop(): void {
  stopInternal();
  releaseAudio(OWNER);
  if (state.status !== "idle" || state.key) set({ status: "idle", key: null, progress: 0, error: null, deviceVoice: false });
}

/** Must be called from a user gesture. */
export function retry(): void {
  if (lastRequest) speak(lastRequest.text, lastRequest);
}

export function setSpeed(speed: number): void {
  if (!(TTS_SPEEDS as readonly number[]).includes(speed)) return;
  try {
    localStorage.setItem(SPEED_KEY, String(speed));
  } catch {
    // storage blocked: session only
  }
  if (audio) audio.playbackRate = speed;
  set({ speed });
}
