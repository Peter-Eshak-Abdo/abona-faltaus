/**
 * Central AI model router: env-configurable chains, error classification, circuit breaker, budget,
 * telemetry; and the routes that use it fail over on 429/503/timeouts/invalid output without ever
 * returning provider error text.
 */
jest.mock("@ai-sdk/google", () => ({ google: (name: string) => ({ name }) }));
const generateText = jest.fn();
jest.mock("ai", () => ({ generateText: (...a: unknown[]) => generateText(...a) }));

import {
  AiOutputError,
  __resetModelRouterForTests,
  availableModels,
  classifyAiError,
  failureStatus,
  isOpen,
  DEFAULT_CHAINS, modelChain,
  recordFailure,
  runWithFallback,
  setAiTelemetrySink,
  type AiTelemetry,
} from "@/lib/ai/model-router";
import { extractJsonObject } from "@/lib/ai/generate";
import { POST as quizPOST } from "@/app/api/quizzes/generate/route";
import { POST as prepPOST } from "@/app/api/preparation/generate/route";
import { POST as slidesPOST } from "@/app/api/slides/generate/route";
import { __resetRateLimitsForTests } from "@/lib/rate-limit";

const apiError = (status: number, message: string) => Object.assign(new Error(message), { statusCode: status });
let events: AiTelemetry[] = [];

beforeEach(() => {
  __resetModelRouterForTests();
  __resetRateLimitsForTests();
  events = [];
  setAiTelemetrySink((e) => events.push(e));
  generateText.mockReset();
});

describe("modelChain", () => {
  it("uses the built-in chain, a task override, or the shared default", () => {
    expect(modelChain("chat", {})[0]).toBe("gemini-3.6-flash");
    expect(modelChain("chat", { AI_MODELS_CHAT: "gemini-2.5-flash, models/gemini-2.5-pro ,gemini-2.5-flash" })).toEqual(["gemini-2.5-flash", "gemini-2.5-pro"]);
    expect(modelChain("icon-prompt", { AI_MODELS_DEFAULT: "gemini-2.5-flash-lite" })).toEqual(["gemini-2.5-flash-lite"]);
    expect(modelChain("icon-prompt", { AI_MODELS_ICON_PROMPT: "gemini-2.5-pro", AI_MODELS_DEFAULT: "x-1" })).toEqual(["gemini-2.5-pro"]);
  });

  it("ignores malformed ids and never applies the text default to embeddings", () => {
    expect(modelChain("quiz", { AI_MODELS_QUIZ: "../etc, <script>, " })[0]).toBe("gemini-3.5-flash-lite");
    expect(modelChain("embedding", { AI_MODELS_DEFAULT: "gemini-2.5-flash" })[0]).toBe("gemini-embedding-001");
    expect(modelChain("icon-image", { AI_MODELS_DEFAULT: "gemini-2.5-flash" })[0]).toMatch(/image/);
  });

  it("has no retired model, and a single embedding model (each has its own vector space)", () => {
    const retired = /^(gemini-2\.5-(flash|pro)|gemini-3-pro-preview|gemini-3\.1-pro|text-embedding-004|imagen.*)$/;
    expect(Object.values(DEFAULT_CHAINS).flat().filter((m) => retired.test(m))).toEqual([]);
    expect(DEFAULT_CHAINS.embedding).toHaveLength(1);
  });
});

describe("classifyAiError", () => {
  it.each([
    [apiError(429, "Too Many Requests"), "rate_limit"],
    [new Error("You exceeded your current quota"), "rate_limit"],
    [new Error("RESOURCE_EXHAUSTED"), "rate_limit"],
    [apiError(500, "Internal"), "server"],
    [apiError(502, "Bad Gateway"), "server"],
    [apiError(503, "The model is overloaded"), "server"],
    [apiError(504, "Gateway Timeout"), "server"],
    [apiError(404, "models/gemini-1.0-pro is not found for API version v1beta"), "deprecated"],
    [new Error("model gemini-x is no longer available"), "deprecated"],
    [apiError(403, "API key not valid"), "auth"],
    [new DOMException("signal timed out", "TimeoutError"), "timeout"],
    [new AiOutputError("empty"), "empty"],
    [new AiOutputError("invalid"), "invalid"],
    [{ cause: { status: 503 } }, "server"],
  ])("%s → %s", (err, kind) => {
    expect(classifyAiError(err)).toBe(kind);
  });
});

describe("circuit breaker", () => {
  it("opens at once on quota, after two in a row on server errors, and half-opens after the cooldown", () => {
    const t0 = 1_000_000;
    recordFailure("a", "rate_limit", t0);
    expect(isOpen("a", t0 + 1)).toBe(true);
    expect(isOpen("a", t0 + 10 * 60_000 + 1)).toBe(false);
    recordFailure("b", "server", t0);
    expect(isOpen("b", t0 + 1)).toBe(false);
    recordFailure("b", "server", t0);
    expect(isOpen("b", t0 + 1)).toBe(true);
  });

  it("still tries the model that reopens first when every circuit is open", () => {
    const t0 = 2_000_000;
    recordFailure("a", "deprecated", t0);
    recordFailure("b", "rate_limit", t0);
    expect(availableModels(["a", "b"], t0 + 1)).toEqual(["b"]);
  });
});

describe("runWithFallback", () => {
  it("fails over 429 → 503 → success and reports each step", async () => {
    const tried: string[] = [];
    const res = await runWithFallback(
      "notes",
      async (model) => {
        tried.push(model);
        if (model === "m1") throw apiError(429, "quota");
        if (model === "m2") throw apiError(503, "overloaded");
        return "ok";
      },
      { budgetMs: 10_000, chain: ["m1", "m2", "m3"] },
    );
    expect(res).toMatchObject({ ok: true, value: "ok", model: "m3", attempts: 3 });
    expect(tried).toEqual(["m1", "m2", "m3"]);
    expect(events.map((e) => [e.model, e.outcome, e.kind])).toEqual([
      ["m1", "failover", "rate_limit"],
      ["m2", "failover", "server"],
      ["m3", "success", undefined],
    ]);
    // m1 is now cooling down: the next request starts at m2.
    tried.length = 0;
    await runWithFallback("notes", async (m) => (tried.push(m), "ok"), { budgetMs: 10_000, chain: ["m1", "m2", "m3"] });
    expect(tried).toEqual(["m2"]);
  });

  it("abandons a model that hangs (attempt timeout) and aborts its signal", async () => {
    let hung: AbortSignal | undefined;
    const res = await runWithFallback(
      "chat",
      async (model, signal) => {
        if (model === "slow") {
          hung = signal;
          return new Promise<string>((_, reject) => signal.addEventListener("abort", () => reject(signal.reason)));
        }
        return "fast";
      },
      { budgetMs: 10_000, attemptMs: 50, chain: ["slow", "fast"] },
    );
    expect(res).toMatchObject({ ok: true, value: "fast" });
    expect(hung?.aborted).toBe(true);
    expect(events[0]).toMatchObject({ model: "slow", kind: "timeout" });
  });

  it("stops on an auth error (every model would fail the same way)", async () => {
    const tried: string[] = [];
    const res = await runWithFallback("notes", async (m) => {
      tried.push(m);
      throw apiError(401, "API key not valid");
    }, { budgetMs: 10_000, chain: ["a", "b"] });
    expect(res).toMatchObject({ ok: false, kind: "auth" });
    expect(tried).toEqual(["a"]);
  });

  it("stops when the client goes away", async () => {
    const client = new AbortController();
    const tried: string[] = [];
    const res = await runWithFallback("notes", async (m) => {
      tried.push(m);
      client.abort();
      throw new Error("aborted");
    }, { budgetMs: 10_000, chain: ["a", "b"], signal: client.signal });
    expect(res).toMatchObject({ ok: false, kind: "aborted" });
    expect(tried).toEqual(["a"]);
  });

  it("respects the whole budget", async () => {
    const res = await runWithFallback("notes", async () => "never", { budgetMs: 1_000, chain: ["a"] });
    expect(res).toMatchObject({ ok: false, attempts: 0 });
  });

  it("maps exhausted chains to retryable HTTP statuses", () => {
    expect(failureStatus("rate_limit")).toBe(503);
    expect(failureStatus("server")).toBe(503);
    expect(failureStatus("invalid")).toBe(502);
  });
});

describe("extractJsonObject", () => {
  it("reads fenced or embedded JSON and rejects garbage", () => {
    expect(extractJsonObject('```json\n{"a":1}\n```')).toEqual({ a: 1 });
    expect(extractJsonObject('Sure! {"a":2} hope it helps')).toEqual({ a: 2 });
    expect(extractJsonObject("no json")).toBeNull();
    expect(extractJsonObject("{broken")).toBeNull();
  });
});

describe("AI routes fail over and never leak provider errors", () => {
  const post = (handler: (r: Request) => Promise<Response>, path: string, body: unknown, ip: string) =>
    handler(
      new Request(`https://site.example${path}`, {
        method: "POST",
        headers: { "content-type": "application/json", origin: "https://site.example", host: "site.example", "x-forwarded-for": ip },
        body: JSON.stringify(body),
      }),
    );
  const validQuiz = JSON.stringify({ title: "t", questions: [{ title: "س", options: ["أ", "ب"], correctAnswer: 1 }] });

  it("quiz: 429, then invalid JSON, then a valid quiz → 200 from the third model", async () => {
    generateText
      .mockRejectedValueOnce(apiError(429, "RESOURCE_EXHAUSTED: quota for project 1234"))
      .mockResolvedValueOnce({ text: "I cannot do that" })
      .mockResolvedValueOnce({ text: validQuiz });
    const res = await post(quizPOST, "/api/quizzes/generate", { topic: "الصوم" }, "10.1.0.1");
    expect(res.status).toBe(200);
    expect((await res.json()).quiz.questions).toHaveLength(1);
    expect(generateText.mock.calls.map(([a]) => (a as { model: { name: string } }).model.name)).toEqual(["gemini-3.5-flash-lite", "gemini-3.6-flash", "gemini-3.1-flash-lite"]);
    // the shared guardrail and no SDK retries on every call
    expect(generateText.mock.calls.every(([a]) => (a as { maxRetries: number }).maxRetries === 0)).toBe(true);
  });

  it("preparation: total outage (every model 503) → 503 with a localized message only", async () => {
    generateText.mockRejectedValue(apiError(503, "upstream connect error: project-secret-123 overloaded"));
    const res = await post(prepPOST, "/api/preparation/generate", { topic: "التوبة" }, "10.1.0.2");
    expect(res.status).toBe(503);
    const text = await res.text();
    expect(text).toContain("تعذر توليد التحضير");
    expect(text).not.toMatch(/project-secret|upstream|overloaded/);
  });

  it("slides: a model returning no slides is skipped", async () => {
    generateText.mockResolvedValueOnce({ text: '{"slides": []}' }).mockResolvedValueOnce({ text: '{"slides":[{"title":"x"}]}' });
    const res = await post(slidesPOST, "/api/slides/generate", { topic: "القيامة", count: 3 }, "10.1.0.3");
    expect(res.status).toBe(200);
    expect(generateText).toHaveBeenCalledTimes(2);
  });
});
