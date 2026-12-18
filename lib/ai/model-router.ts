// Central model router for every AI feature (server only, provider-agnostic).
//
// - One ordered model chain per task, overridable per deployment with env vars (no redeploy of code):
//     AI_MODELS_CHAT="gemini-3.6-flash,gemini-3.5-flash-lite"   (task-specific)
//     AI_MODELS_DEFAULT="gemini-3.5-flash-lite,gemini-3.6-flash"   (every task without its own)
// - Failover on rate limits/quota (429), server errors (500/502/503/504, overloaded), timeouts, stalled
//   first chunks, unknown/deprecated models (404 / "not supported") and empty or invalid output.
// - Circuit breaker per model (per serverless instance): quota → 10 min cooldown, deprecated → 6 h,
//   repeated server errors/timeouts → 60 s; after the cooldown one request probes it again (half-open).
// - Structured telemetry ({"evt":"ai", task, model, outcome, kind, ms}) — never raw provider errors in
//   responses: callers get only `{ ok: false, kind }` and map it to their own localized message.

export type AiTask = "chat" | "notes" | "preparation" | "quiz" | "slides" | "icon-prompt" | "icon-image" | "embedding" | "speech";

// Model ids checked against Google's deprecations page on 2026-12-15 (gemini-2.5-flash and 2.5-pro were
// retired on 2026-12-01 and only redirect; 3-pro-preview, text-embedding-004 and Imagen are gone).
export const DEFAULT_CHAINS: Record<AiTask, readonly string[]> = {
  // Fast first word for the streaming chat; the pro model last (slow, costly).
  chat: ["gemini-3.6-flash", "gemini-3.5-flash-lite", "gemini-3.1-flash-lite", "gemini-2.5-flash-lite", "gemini-3.8-flash", "gemini-3.1-pro-preview"],
  notes: ["gemini-3.6-flash", "gemini-3.5-flash-lite", "gemini-3.1-flash-lite", "gemini-2.5-flash-lite", "gemini-3.8-flash", "gemini-3.1-pro-preview"],
  preparation: ["gemini-3.6-flash", "gemini-3.5-flash-lite", "gemini-3.1-flash-lite", "gemini-2.5-flash-lite", "gemini-3.8-flash", "gemini-3.1-pro-preview"],
  quiz: ["gemini-3.5-flash-lite", "gemini-3.6-flash", "gemini-3.1-flash-lite", "gemini-2.5-flash-lite", "gemini-3.8-flash"],
  slides: ["gemini-3.5-flash-lite", "gemini-3.6-flash", "gemini-3.1-flash-lite", "gemini-2.5-flash-lite", "gemini-3.8-flash"],
  "icon-prompt": ["gemini-3.6-flash", "gemini-3.5-flash-lite", "gemini-2.5-flash-lite"],
  "icon-image": ["gemini-3.1-flash-image", "gemini-nano-banana-3", "gemini-3.1-flash-lite-image", "gemini-2.5-flash-image"],
  // One model only: each embedding model has its own vector space, so another model's vector would match
  // unrelated passages of the stored corpus. Without it the caller falls back to text search.
  embedding: ["gemini-embedding-001"],
  // Read-aloud. Measured on 2026-12-18 for 35 s of speech: 5.7 s, 12 s, 17.8 s.
  speech: ["gemini-3.8-flash-lite-tts", "gemini-3.8-flash-tts", "gemini-3.1-flash-tts-preview", "gemini-2.5-flash-preview-tts"],
};

const MODEL_ID = /^[a-z0-9][a-z0-9.\-]{1,63}$/;

function parseChain(raw: string | undefined): string[] {
  if (!raw) return [];
  const out: string[] = [];
  for (const part of raw.split(",")) {
    const id = part.trim().toLowerCase().replace(/^models\//, "");
    if (MODEL_ID.test(id) && !out.includes(id)) out.push(id);
  }
  return out;
}

/** The ordered chain for a task: AI_MODELS_<TASK>, else AI_MODELS_DEFAULT, else the built-in one. */
export function modelChain(task: AiTask, env: Record<string, string | undefined> = process.env): string[] {
  const key = `AI_MODELS_${task.toUpperCase().replace(/-/g, "_")}`;
  const own = parseChain(env[key]);
  if (own.length) return own;
  // The shared override lists text models: they can neither embed, draw nor speak.
  const shared = task === "embedding" || task === "icon-image" || task === "speech" ? [] : parseChain(env.AI_MODELS_DEFAULT);
  return shared.length ? shared : [...DEFAULT_CHAINS[task]];
}

// ---- Error classification -------------------------------------------------------------------------

export type AiErrorKind = "rate_limit" | "server" | "timeout" | "deprecated" | "auth" | "bad_request" | "empty" | "invalid" | "aborted" | "unknown";

export class AiOutputError extends Error {
  constructor(public readonly kind: "empty" | "invalid") {
    super(kind === "empty" ? "empty model output" : "invalid model output");
  }
}

function statusOf(err: unknown): number | undefined {
  if (!err || typeof err !== "object") return undefined;
  const e = err as { status?: unknown; statusCode?: unknown; code?: unknown; response?: { status?: unknown }; cause?: unknown };
  for (const v of [e.statusCode, e.status, e.response?.status, e.code]) {
    if (typeof v === "number" && v >= 100 && v < 600) return v;
  }
  return e.cause && e.cause !== err ? statusOf(e.cause) : undefined;
}

function textOf(err: unknown): string {
  if (typeof err === "string") return err;
  // Error, DOMException (not an Error in every realm) and SDK error objects all carry name/message.
  if (err && typeof err === "object" && ("message" in err || "name" in err)) {
    const e = err as { name?: unknown; message?: unknown };
    return `${String(e.name ?? "")} ${String(e.message ?? "")}`;
  }
  try {
    return JSON.stringify(err) ?? "";
  } catch {
    return "";
  }
}

export function classifyAiError(err: unknown, clientAborted = false): AiErrorKind {
  if (clientAborted) return "aborted";
  if (err instanceof AiOutputError) return err.kind;
  const status = statusOf(err);
  const text = textOf(err);
  if (status === 429 || /quota|rate.?limit|resource.?exhausted|too many requests/i.test(text)) return "rate_limit";
  if (status === 404 || /not found for api version|is not (?:found|supported)|deprecated|no longer available|unknown model|model.*not.*exist/i.test(text)) return "deprecated";
  if (status === 401 || status === 403 || /api key|permission denied|unauthenticated/i.test(text)) return "auth";
  if (status !== undefined && [500, 502, 503, 504].includes(status)) return "server";
  if (/overloaded|unavailable|internal error|bad gateway|gateway timeout|socket hang up|ECONNRESET|fetch failed/i.test(text)) return "server";
  if (/TimeoutError|AbortError|timed? ?out|aborted|no data within/i.test(text)) return "timeout";
  if (status === 400) return "bad_request";
  return "unknown";
}

/** Whether trying the next model can help (a missing/invalid API key fails the same for all of them). */
export const isRetryable = (kind: AiErrorKind) => kind !== "auth" && kind !== "aborted";

// ---- Circuit breaker -------------------------------------------------------------------------------

const COOLDOWN_MS: Partial<Record<AiErrorKind, number>> = {
  rate_limit: 10 * 60_000,
  deprecated: 6 * 60 * 60_000,
  server: 60_000,
  timeout: 60_000,
};
/** Server errors and timeouts open the circuit only after this many in a row (one blip is normal). */
const TRANSIENT_THRESHOLD = 2;

type Breaker = { openUntil: number; failures: number };
const breakers = new Map<string, Breaker>();

export function recordFailure(model: string, kind: AiErrorKind, now = Date.now()): void {
  const b = breakers.get(model) ?? { openUntil: 0, failures: 0 };
  b.failures += 1;
  const cooldown = COOLDOWN_MS[kind];
  const transient = kind === "server" || kind === "timeout";
  if (cooldown && (!transient || b.failures >= TRANSIENT_THRESHOLD)) b.openUntil = now + cooldown;
  breakers.set(model, b);
}

export function recordSuccess(model: string): void {
  breakers.delete(model);
}

export function isOpen(model: string, now = Date.now()): boolean {
  return (breakers.get(model)?.openUntil ?? 0) > now;
}

/** Chain order minus open circuits; if every model is open, the one that reopens first is still tried. */
export function availableModels(chain: readonly string[], now = Date.now()): string[] {
  const closed = chain.filter((m) => !isOpen(m, now));
  if (closed.length) return closed;
  return [...chain].sort((a, b) => (breakers.get(a)?.openUntil ?? 0) - (breakers.get(b)?.openUntil ?? 0)).slice(0, 1);
}

export function __resetModelRouterForTests(): void {
  breakers.clear();
  sink = defaultSink;
}

// ---- Telemetry -------------------------------------------------------------------------------------

export type AiTelemetry = {
  task: AiTask;
  model: string;
  attempt: number;
  outcome: "success" | "failover" | "exhausted";
  kind?: AiErrorKind;
  ms: number;
};
type Sink = (event: AiTelemetry) => void;
const defaultSink: Sink = (event) => {
  const line = JSON.stringify({ evt: "ai", ...event });
  if (event.outcome === "success") console.info(line);
  else console.warn(line);
};
let sink: Sink = defaultSink;
export function setAiTelemetrySink(next: Sink): void {
  sink = next;
}

// ---- Runner ----------------------------------------------------------------------------------------

export type RouteResult<T> = { ok: true; value: T; model: string; attempts: number } | { ok: false; kind: AiErrorKind; attempts: number };

export interface RouteOptions {
  /** Whole chain's time budget (stay inside the route's maxDuration). */
  budgetMs: number;
  /** One attempt's limit (also bounded by what is left of the budget). */
  attemptMs?: number;
  /** The client's request signal: when it aborts, no further model is tried. */
  signal?: AbortSignal;
  /** Override the chain (tests, or a caller with special needs). */
  chain?: readonly string[];
}

const MIN_ATTEMPT_MS = 2_000;

/**
 * Runs `attempt(model, signal)` along the task's chain until one succeeds. `attempt` must honour the
 * signal (it is aborted on timeout, budget or client abort) and throw on failure; throw
 * `new AiOutputError("empty" | "invalid")` for unusable output so the next model is tried.
 */
export async function runWithFallback<T>(
  task: AiTask,
  attempt: (model: string, signal: AbortSignal) => Promise<T>,
  { budgetMs, attemptMs = 25_000, signal, chain }: RouteOptions,
): Promise<RouteResult<T>> {
  const deadline = Date.now() + budgetMs;
  let lastKind: AiErrorKind = "unknown";
  let attempts = 0;
  for (const model of availableModels(chain ?? modelChain(task))) {
    const remaining = deadline - Date.now();
    if (remaining < MIN_ATTEMPT_MS || signal?.aborted) break;
    attempts += 1;
    const started = Date.now();
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(new DOMException(`no answer within ${Math.min(attemptMs, remaining)} ms`, "TimeoutError")), Math.min(attemptMs, remaining));
    const onAbort = () => controller.abort(signal?.reason);
    signal?.addEventListener("abort", onAbort, { once: true });
    try {
      const value = await attempt(model, controller.signal);
      recordSuccess(model);
      sink({ task, model, attempt: attempts, outcome: "success", ms: Date.now() - started });
      return { ok: true, value, model, attempts };
    } catch (err) {
      controller.abort(); // a failed or timed-out attempt must not keep streaming (and billing)
      const timedOut = controller.signal.reason instanceof DOMException && controller.signal.reason.name === "TimeoutError";
      lastKind = timedOut ? "timeout" : classifyAiError(err, !!signal?.aborted);
      sink({ task, model, attempt: attempts, outcome: "failover", kind: lastKind, ms: Date.now() - started });
      if (lastKind === "aborted") return { ok: false, kind: "aborted", attempts };
      recordFailure(model, lastKind);
      if (!isRetryable(lastKind)) break;
    } finally {
      clearTimeout(timer);
      signal?.removeEventListener("abort", onAbort);
    }
  }
  sink({ task, model: "-", attempt: attempts, outcome: "exhausted", kind: lastKind, ms: budgetMs - Math.max(0, deadline - Date.now()) });
  return { ok: false, kind: lastKind, attempts };
}

/** HTTP status for an exhausted chain: busy/limits → 503 (retry later), anything else → 502. */
export function failureStatus(kind: AiErrorKind): number {
  if (kind === "aborted") return 499;
  return kind === "rate_limit" || kind === "server" || kind === "timeout" ? 503 : 502;
}
