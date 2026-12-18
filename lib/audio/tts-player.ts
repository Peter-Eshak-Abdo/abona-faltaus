"use client";
// The app's single read-aloud player.
//
// speak(text) → prepared text → chunks of ~450 characters. Each chunk is fetched from /api/tts (neural
// Egyptian voice) once and kept in Cache Storage, so the same verse plays offline next time; the next
// chunk is prefetched while the current one plays. One reusable <audio> element is "unlocked" during
// the user's tap (iOS Safari only plays media started from a gesture). Playback speed is remembered.
// The device's speechSynthesis voice is used only when the network is unavailable (offline, or a
// request that hangs on a bad connection); a server error while online shows a Retry instead.
import { claimAudio, releaseAudio } from "./coordinator";
import { capTtsText, chunkTtsText, hasSpeakableText, prepareTtsText, ttsHash, TTS_DEFAULT_SPEED, TTS_SPEEDS, TTS_VOICES, type TtsLang, type TtsVoice } from "@/lib/tts/text";

export type TtsStatus = "idle" | "loading" | "playing" | "paused" | "error";
export type TtsError = "server" | "offline" | "unsupported" | "blocked" | null;

export interface TtsState {
  status: TtsStatus;
  /** Which text is loaded (the caller's key), so several Listen buttons know which one is active. */
  key: string | null;
  progress: number;
  error: TtsError;
  speed: number;
  /** True while the device voice is used because the network is unavailable. */
  deviceVoice: boolean;
}

const OWNER = "tts";
const CACHE = "tts-audio-v1";
const SPEED_KEY = "tts_speed";
const VOICE_KEY = "tts_voice";
const FETCH_TIMEOUT_MS = 15_000;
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
  el.muted = true;
  el.src = silent;
  const done = () => {
    // The first real chunk may already be playing: only stop the silent clip.
    if (el.src === silent) el.pause();
    el.muted = false;
  };
  void el.play().then(done, done);
}

function isNetworkFailure(err: unknown): boolean {
  if (typeof navigator !== "undefined" && navigator.onLine === false) return true;
  return err instanceof TypeError || (err instanceof DOMException && (err.name === "TimeoutError" || err.name === "NetworkError"));
}

async function clip(text: string, voice: TtsVoice | undefined, signal: AbortSignal): Promise<Blob> {
  const cacheKey = `/__tts/${voice ?? "default"}/${ttsHash(text)}-${text.length}.mp3`;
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
  const res = await fetch("/api/tts", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ text, voice }),
    signal: AbortSignal.any ? AbortSignal.any([signal, timeout]) : signal,
  });
  if (!res.ok) throw Object.assign(new Error(`tts ${res.status}`), { status: res.status });
  const buf = await res.arrayBuffer();
  if (buf.byteLength < 512) throw new Error("tts empty");
  const blob = new Blob([buf], { type: "audio/mpeg" });
  try {
    await store?.put(cacheKey, new Response(blob, { headers: { "Content-Type": "audio/mpeg", "Content-Length": String(buf.byteLength) } }));
  } catch {
    // quota: play without caching
  }
  return blob;
}

function speakWithDevice(chunks: string[], from: number, my: number) {
  const synth = typeof window !== "undefined" ? window.speechSynthesis : undefined;
  if (!synth) {
    set({ status: "error", error: "offline" });
    return;
  }
  synth.cancel();
  set({ status: "playing", deviceVoice: true, error: null });
  const voices = synth.getVoices();
  const voice = voices.find((v) => v.lang === "ar-EG") ?? voices.find((v) => v.lang.startsWith("ar"));
  const rest = chunks.slice(from);
  rest.forEach((chunk, i) => {
    const u = new SpeechSynthesisUtterance(chunk);
    u.lang = "ar-EG";
    if (voice) u.voice = voice;
    u.rate = Math.max(0.6, state.speed * 0.95);
    u.onend = () => {
      if (my !== session) return;
      const done = from + i + 1;
      set({ progress: done / chunks.length });
      if (done === chunks.length) finish(my);
    };
    synth.speak(u);
  });
}

function finish(my: number) {
  if (my !== session) return;
  releaseAudio(OWNER);
  set({ status: "idle", progress: 1, deviceVoice: false });
  lastRequest?.onEnd?.();
}

/** Reads `text` aloud. Must be called from a user gesture (click / key press). */
export function speak(text: string, opts: SpeakOptions): void {
  const prepared = capTtsText(prepareTtsText(text));
  stopInternal();
  if (!hasSpeakableText(prepared)) return;
  const my = ++session;
  lastRequest = { text, ...opts, voice: opts.voice ?? readVoice() };
  unlock();
  claimAudio(OWNER, () => pause());
  abort = new AbortController();
  const signal = abort.signal;
  const chunks = chunkTtsText(prepared);
  set({ status: "loading", key: opts.key, progress: 0, error: null, deviceVoice: false });

  const el = element();
  let next: Promise<Blob> | null = clip(chunks[0], opts.voice, signal);

  const playChunk = async (i: number): Promise<void> => {
    if (my !== session) return;
    let blob: Blob;
    try {
      blob = await next!;
    } catch (err) {
      if (my !== session || signal.aborted) return;
      if (isNetworkFailure(err)) speakWithDevice(chunks, i, my);
      else set({ status: "error", error: "server" });
      return;
    }
    if (my !== session) return;
    next = i + 1 < chunks.length ? clip(chunks[i + 1], opts.voice, signal) : null;
    next?.catch(() => undefined); // handled when awaited
    if (objectUrl) URL.revokeObjectURL(objectUrl);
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
    try {
      await el.play();
      if (my === session) set({ status: "playing" });
    } catch (err) {
      if (my !== session) return;
      set({ status: "error", error: err instanceof DOMException && err.name === "NotAllowedError" ? "blocked" : "server" });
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
