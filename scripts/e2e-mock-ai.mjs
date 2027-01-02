// Preload for the local test server: answers Gemini, Azure Speech and the sign-in check from memory, so the real
// routes (model router, streaming, guards) run end to end without a key, an account or a cost.
//
//   NODE_OPTIONS="--import ./scripts/e2e-mock-ai.mjs" GOOGLE_GENERATIVE_AI_API_KEY=test npx next start -p 3100
//
// Simulated outage: gemini-3.6-flash → 503 and gemini-3.5-flash-lite → 429, every other model answers.
// A prompt containing FAIL_ALL fails on every model. Never loaded by the app itself.
import { appendFileSync, readFileSync } from "node:fs";
import { communityTables, isCommunity } from "./e2e-mock-community.mjs";
import { isMinistry, ministryTables } from "./e2e-mock-ministry.mjs";

const realFetch = globalThis.fetch;
const FAILING = { "gemini-3.6-flash": 503, "gemini-3.5-flash-lite": 429, "gemini-3.1-flash-image": 503 };
const json = (body, status = 200) => new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
const USER = {
  id: "00000000-0000-4000-8000-0000000000e2",
  aud: "authenticated",
  role: "authenticated",
  email: "e2e@example.com",
  user_metadata: { full_name: "E2E" },
  app_metadata: {},
  created_at: "2026-01-01T00:00:00Z",
};
const clip = readFileSync(new URL("../public/exam/success.mp3", import.meta.url));
const MP3 = Buffer.concat(Array(40).fill(clip)); // MP3 frames can be repeated: long enough to pause and resume
// Three seconds of a quiet 440 Hz tone, the raw samples a Gemini speech model answers with.
const TONE = Buffer.from(Int16Array.from({ length: 72_000 }, (_, i) => Math.sin((i * 2 * Math.PI * 440) / 24_000) * 3000).buffer).toString("base64");
const IMAGE = Buffer.from("not a real picture: only the route's handling is under test").toString("base64");

// The `reviews` table as PostgREST answers for it (its own rules are tested on a real Postgres in scripts/db/). 23 members
// have written already: enough for three pages.
const stored = Array.from({ length: 23 }, (_, i) => ({
  id: `00000000-0000-4000-8000-0000000010${String(i).padStart(2, "0")}`,
  user_id: `00000000-0000-4000-8000-0000000020${String(i).padStart(2, "0")}`,
  rating: 3 + (i % 3),
  comment: i === 0 ? "<img src=x onerror=alert(1)> نص عادي" : `رأي رقم ${i} عن الموقع، بركة كبيرة.`,
  display_name: `عضو ${i}`,
  avatar_url: null,
  admin_reply: i === 1 ? "شكرًا لمحبتك" : null,
  created_at: new Date(Date.UTC(2026, 10, 1 + i)).toISOString(),
  updated_at: new Date(Date.UTC(2026, 10, 1 + i)).toISOString(),
}));
function reviewsTable(url, init, headers) {
  const newest = () => [...stored].sort((a, b) => b.updated_at.localeCompare(a.updated_at));
  if (url.pathname.endsWith("review_summary")) {
    const stars = [1, 2, 3, 4, 5].map((n) => stored.filter((r) => r.rating === n).length);
    const average = stored.reduce((n, r) => n + r.rating, 0) / (stored.length || 1);
    return json({ average: Math.round(average * 100) / 100, total: stored.length, stars, recent: newest().slice(0, 3) });
  }
  const owner = /^eq\.(.+)/.exec(url.searchParams.get("user_id") ?? "")?.[1];
  const mine = stored.filter((r) => r.user_id === owner);
  const method = init?.method ?? "GET";
  const now = new Date().toISOString();
  let rows = owner ? mine : newest();
  if (method === "POST") {
    rows = [{ id: crypto.randomUUID(), admin_reply: null, created_at: now, updated_at: now, ...JSON.parse(init.body) }];
    stored.push(rows[0]);
  } else if (method === "PATCH") rows = mine.map((r) => Object.assign(r, JSON.parse(init.body), { updated_at: now }));
  else if (method === "DELETE") {
    for (const r of mine) stored.splice(stored.indexOf(r), 1);
    return new Response(null, { status: 204 });
  }
  if (/pgrst\.object/.test(headers.get("accept") ?? "")) return rows[0] ? json(rows[0]) : json({ code: "PGRST116", message: "0 rows", details: "The result contains 0 rows" }, 406);
  const from = Number(url.searchParams.get("offset") ?? 0);
  const page = rows.slice(from, from + Number(url.searchParams.get("limit") ?? rows.length));
  return new Response(JSON.stringify(page), { status: 200, headers: { "Content-Type": "application/json", "Content-Range": `${from}-${from + page.length - 1}/${rows.length}` } });
}

const answer = (text) => ({
  candidates: [{ index: 0, finishReason: "STOP", content: { role: "model", parts: [{ text }] } }],
  usageMetadata: { promptTokenCount: 1, candidatesTokenCount: 1, totalTokenCount: 2 },
});

globalThis.fetch = async (input, init) => {
  const request = input instanceof Request ? input : null;
  const url = String(request ? request.url : input);
  if (URL.canParse(url) && new URL(url).hostname === "generativelanguage.googleapis.com") {
    const body = String(init?.body ?? (request ? await request.clone().text() : ""));
    const [, model = "", action = ""] = /models\/([^:/?]+):(\w+)/.exec(url) ?? [];
    const status = body.includes("FAIL_ALL") ? 503 : FAILING[model];
    console.log(`[mock-ai] ${model}:${action} → ${status ?? 200}`);
    if (status) return json({ error: { code: status, status: status === 429 ? "RESOURCE_EXHAUSTED" : "UNAVAILABLE", message: "mock outage" } }, status);
    if (/embed/i.test(action)) return json({ embedding: { values: Array(768).fill(0.01) }, embeddings: [{ values: Array(768).fill(0.01) }] });
    if (body.includes('"AUDIO"')) return json({ candidates: [{ content: { role: "model", parts: [{ inlineData: { mimeType: "audio/l16; rate=24000; channels=1", data: TONE } }] } }] });
    if (body.includes("imageConfig") || body.includes("responseModalities")) return json({ candidates: [{ finishReason: "STOP", content: { role: "model", parts: [{ inlineData: { mimeType: "image/jpeg", data: IMAGE } }] } }] });
    if (action === "streamGenerateContent") {
      const sse = ["سلام ونعمة. ", `الإجابة من ${model}.`].map((t) => `data: ${JSON.stringify(answer(t))}\r\n\r\n`).join("");
      return new Response(sse, { headers: { "Content-Type": "text/event-stream" } });
    }
    if (body.includes("englishPrompt")) return json(answer('```json\n{"englishPrompt":"Coptic icon","theologicalInsight":"تأمل","copticInscription":"ⲠⲒⲀⲄⲒⲞⲤ"}\n```'));
    return json(answer(`نص الدرس التجريبي من ${model}: المحبة لا تسقط أبداً. `.repeat(6)));
  }
  if (/\.tts\.speech\.microsoft\.com/.test(url)) {
    const ssml = String(init?.body);
    console.log(`[mock-tts] ${/name="([^"]+)"/.exec(ssml)?.[1]}`);
    return new Response(MP3, { headers: { "Content-Type": "audio/mpeg" } });
  }
  const headers = new Headers(init?.headers ?? request?.headers);
  // Only the token the suite makes itself (it ends in ".e2e") is accepted.
  // A suite with several members writes their id, address and name into the token.
  if (/\/auth\/v1\/user/.test(url) && /\.e2e$/.test(headers.get("authorization") ?? "")) {
    const { sub, email, name } = JSON.parse(Buffer.from(headers.get("authorization").split(".")[1], "base64url").toString());
    return json(email ? { ...USER, id: sub, email, email_confirmed_at: USER.created_at, user_metadata: { full_name: name } } : USER);
  }
  if (isCommunity(url)) return communityTables(url, init, headers);
  if (isMinistry(url)) return ministryTables(url, init, headers);
  if (/\/rest\/v1\/rpc\/match_/.test(url)) return json([]);
  if (/\/rest\/v1\/(?:reviews|rpc\/review_summary)/.test(url)) return reviewsTable(new URL(url), init, headers);
  // The owner's e-mails: one JSON line each, for the suite to read.
  if (url === "https://api.resend.com/emails") {
    if (process.env.E2E_MAIL_FILE) appendFileSync(process.env.E2E_MAIL_FILE, `${init.body}\n`);
    return json({ id: "mock" });
  }
  return realFetch(input, init);
};
