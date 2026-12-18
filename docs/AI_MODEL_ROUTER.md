# AI model router & fallback engine

`lib/ai/model-router.ts` decides which model answers every AI feature; `lib/ai/generate.ts` wraps
non-streaming generation on top of it. Routes never pick models themselves any more.

| Task | Used by | Default chain (first → last) |
|---|---|---|
| `chat` | `/api/chat` (streaming, RAG) | 3.6-flash → 3.5-flash-lite → 3.1-flash-lite → 2.5-flash-lite → 3.8-flash → 3.1-pro-preview |
| `notes`, `preparation` | lesson notes, lesson prep | same as `chat` |
| `quiz`, `slides` | quiz + slide generators (JSON) | 3.5-flash-lite → 3.6-flash → 3.1-flash-lite → 2.5-flash-lite → 3.8-flash |
| `icon-prompt` | icon generator prompt prep (Google Search grounding) | 3.6-flash → 3.5-flash-lite → 2.5-flash-lite |
| `icon-image` | the icon itself (then Replicate, if configured) | 3.1-flash-image → nano-banana-3 → 3.1-flash-lite-image → 2.5-flash-image |
| `embedding` | RAG query embeddings (768-d) | gemini-embedding-001 only (other models use another vector space) |
| `speech` | `/api/tts`, after Azure and Edge (`lib/tts/providers.ts`) | 3.8-flash-lite-tts → 3.8-flash-tts → 3.1-flash-tts-preview → 2.5-flash-preview-tts |

Ids were checked against Google's deprecations page on 2026-12-15. When one is retired the router skips
it by itself; update `DEFAULT_CHAINS` (or the env variable) to save the failed first attempt.

**Override without code:** `AI_MODELS_<TASK>` (e.g. `AI_MODELS_CHAT`, `AI_MODELS_ICON_PROMPT`) or
`AI_MODELS_DEFAULT` for every text task. Comma-separated ids, invalid ids are ignored, empty → built-in.

**Fails over on:** 429 / quota / RESOURCE_EXHAUSTED, 500/502/503/504 / overloaded / connection resets,
attempt timeouts (chat: no first chunk within 12 s), 404 / "not found for API version" / deprecated
models, 400s, and empty or invalid output (a quiz without valid questions, slides without slides,
an embedding that is not 768-d). It stops at once on 401/403 (bad key: every model would fail) and
when the client disconnects. SDK retries are off (`maxRetries: 0`): moving on is faster than backoff.

**Circuit breaker (per instance):** quota → model skipped 10 min; deprecated → 6 h; two server errors or
timeouts in a row → 60 s. After the cooldown one request probes it again; success closes it. If every
model is open, the one that reopens first is still tried.

**Streaming:** the chat attempt succeeds only once the first chunk arrives; later stalls (15 s without a
chunk) end the answer with a notice instead of an error, and the stream stays bound to the client's
abort and the route deadline.

**Telemetry:** one JSON line per attempt — `{"evt":"ai","task","model","attempt","outcome":"success|failover|exhausted","kind","ms"}`
(info on success, warn otherwise). Responses only ever carry a localized message and `code: busy|unavailable`
with 503 (retry later) or 502.

**Tests:** `__tests__/lib/model-router.test.ts` (chains, classification, breaker, budget, abort, routes
failing over 429 → invalid → success and a total outage that leaks no provider text) and
`__tests__/api/chat-route.test.ts` (hung model abandoned, quota model skipped next time).
