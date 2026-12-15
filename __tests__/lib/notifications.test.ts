/**
 * Exactly one notification per message: the service worker (one handler per payload), the server
 * ledger + OneSignal idempotency key (one send per slot, whoever calls the cron), and the per-device
 * subscription registry.
 */
import { buildNotification, clickTarget, isOneSignalPayload, parsePush, shouldShowPush } from "@/lib/push/payload";
import { audienceFilters, cairoSlot, sendKey } from "@/lib/notifications/schedule";
import { detectPlatform, pushRequirement } from "@/lib/platform";

// ---- Supabase ledger stand-in: a primary key on notification_sends.key, like the migration --------
type Row = Record<string, unknown>;
const tables: Record<string, Row[]> = {};
let ledgerMissing = false;
function tableApi(name: string) {
  const rows = (tables[name] ??= []);
  const filterChain = (op: "update" | "delete", patch?: Row) => {
    const conds: Array<(r: Row) => boolean> = [];
    const run = () => {
      const hit = rows.filter((r) => conds.every((c) => c(r)));
      if (op === "delete") for (const r of hit) rows.splice(rows.indexOf(r), 1);
      else for (const r of hit) Object.assign(r, patch);
      return { data: hit, error: null };
    };
    const chain = {
      eq: (k: string, v: unknown) => (conds.push((r) => r[k] === v), chain),
      neq: (k: string, v: unknown) => (conds.push((r) => r[k] !== v), chain),
      select: () => Promise.resolve(run()),
      then: (res: (v: unknown) => unknown, rej?: (e: unknown) => unknown) => Promise.resolve(run()).then(res, rej),
    };
    return chain;
  };
  return {
    insert: async (row: Row) => {
      if (ledgerMissing) return { error: { code: "42P01" } };
      if (rows.some((r) => r.key === row.key)) return { error: { code: "23505" } };
      rows.push({ ...row });
      return { error: null };
    },
    upsert: async (row: Row, { onConflict }: { onConflict: string }) => {
      const existing = rows.find((r) => r[onConflict] === row[onConflict]);
      if (rows.some((r) => r.subscription_id === row.subscription_id && r !== existing)) return { error: { code: "23505" } };
      if (existing) Object.assign(existing, row);
      else rows.push({ ...row });
      return { error: null };
    },
    update: (patch: Row) => filterChain("update", patch),
    delete: () => filterChain("delete"),
  };
}
jest.mock("@/lib/supabaseAdmin", () => ({ supabaseAdmin: { from: (name: string) => tableApi(name) } }));
jest.mock("@/lib/supabase/server", () => ({ createClient: async () => ({ auth: { getUser: async () => ({ data: { user: null } }) } }) }));

import { idempotencyUuid, sendBroadcastOnce } from "@/lib/notifications/send";
import { GET as dailyVerseGET } from "@/app/api/daily-verse/route";
import { GET as massGET } from "@/app/api/send-mass-notification/route";
import { POST as subscriptionPOST } from "@/app/api/push/subscription/route";
import { __resetRateLimitsForTests } from "@/lib/rate-limit";

const SECRET = "a-very-long-cron-secret-123";
const fetchMock = jest.fn();
const realFetch = global.fetch;

beforeEach(() => {
  for (const k of Object.keys(tables)) delete tables[k];
  ledgerMissing = false;
  fetchMock.mockReset();
  fetchMock.mockImplementation(async () => new Response(JSON.stringify({ id: "os-1" }), { status: 200 }));
  global.fetch = fetchMock as unknown as typeof fetch;
  process.env.CRON_SECRET = SECRET;
  process.env.NEXT_PUBLIC_ONESIGNAL_APP_ID = "app";
  process.env.ONESIGNAL_REST_API_KEY = "key";
  __resetRateLimitsForTests();
  // Expected log lines of failure paths (OneSignal 503, SW SDK offline) are checked by behaviour.
  jest.spyOn(console, "warn").mockImplementation(() => undefined);
  jest.spyOn(console, "error").mockImplementation(() => undefined);
});
afterEach(() => jest.restoreAllMocks());
afterAll(() => {
  global.fetch = realFetch;
});

const sentBodies = () => fetchMock.mock.calls.map(([, init]) => JSON.parse(String((init as RequestInit).body)));
const cron = (path: string) => new Request(`https://site.example${path}`, { headers: { authorization: `Bearer ${SECRET}` } });

describe("service worker payload handling", () => {
  const oneSignal = { custom: { i: "4f1c-notification", u: "https://abona-faltaus.vercel.app/daily-verse" }, title: "آية اليوم", alert: "نص" };

  it("leaves OneSignal pushes to OneSignal's SDK when it is loaded (the old double display)", () => {
    expect(isOneSignalPayload(oneSignal)).toBe(true);
    expect(shouldShowPush(oneSignal, true)).toBe(false);
    expect(shouldShowPush(oneSignal, false)).toBe(true);
    expect(shouldShowPush({ title: "x", body: "y" }, true)).toBe(true);
  });

  it("gives every notification a deterministic tag with renotify:false", () => {
    const a = buildNotification({ title: "t", body: "b" });
    const b = buildNotification({ title: "t", body: "b" });
    expect(a.options.tag).toBe(b.options.tag);
    expect(a.options.renotify).toBe(false);
    expect(buildNotification(oneSignal).options.tag).toBe("os-4f1c-notification");
    expect(buildNotification({ title: "t", body: "other" }).options.tag).not.toBe(a.options.tag);
  });

  it("only opens pages of this site", () => {
    const { options } = buildNotification({ ...oneSignal, web_buttons: [{ id: "x", text: "X", url: "https://evil.example/phish" }] });
    expect(clickTarget(options.data, "")).toBe("/daily-verse");
    expect(clickTarget(options.data, "x")).toBe("/");
    expect(clickTarget("javascript:alert(1)", "")).toBe("/");
  });

  it("parses JSON and plain-text pushes", () => {
    expect(parsePush({ json: () => ({ title: "a" }), text: () => "" })).toEqual({ title: "a" });
    expect(parsePush({ json: () => { throw new Error("x"); }, text: () => " hi " })).toEqual({ body: "hi" });
    expect(parsePush(null)).toBeNull();
  });
});

describe("the real worker shows exactly one notification per push", () => {
  type Listener = (e: unknown) => void;
  async function loadWorker({ sdkLoads }: { sdkLoads: boolean }) {
    const listeners: Record<string, Listener[]> = {};
    const shown: Array<{ title: string; tag?: string }> = [];
    const scope = {
      location: { origin: "https://abona-faltaus.vercel.app" },
      registration: { showNotification: async (title: string, o: NotificationOptions) => void shown.push({ title, tag: o.tag }) },
      clients: { matchAll: async () => [], openWindow: async () => undefined, claim: async () => undefined },
      skipWaiting: async () => undefined,
      addEventListener: (type: string, fn: Listener) => (listeners[type] ??= []).push(fn),
      importScripts: () => {
        if (!sdkLoads) throw new Error("offline");
        // OneSignal's SW SDK: shows OneSignal payloads itself.
        scope.addEventListener("push", (e: unknown) => {
          const data = (e as { data: { json(): { custom?: { i?: string }; title: string } } }).data.json();
          if (data.custom?.i) void scope.registration.showNotification(data.title, { tag: `os-${data.custom.i}` });
        });
      },
    };
    (globalThis as Record<string, unknown>).self = scope;
    await jest.isolateModulesAsync(async () => {
      await import("@/worker/index");
    });
    const push = async (payload: unknown) => {
      const waits: Promise<unknown>[] = [];
      for (const fn of listeners.push ?? []) fn({ data: { json: () => payload, text: () => JSON.stringify(payload) }, waitUntil: (p: Promise<unknown>) => waits.push(p) });
      await Promise.all(waits);
    };
    return { push, shown };
  }

  afterEach(() => {
    Reflect.deleteProperty(globalThis, "self");
  });

  it("OneSignal push with the SDK loaded → 1", async () => {
    const w = await loadWorker({ sdkLoads: true });
    await w.push({ custom: { i: "abc" }, title: "آية اليوم", alert: "..." });
    expect(w.shown).toHaveLength(1);
  });

  it("OneSignal push when the SDK failed to load → 1 (ours)", async () => {
    const w = await loadWorker({ sdkLoads: false });
    await w.push({ custom: { i: "abc" }, title: "آية اليوم", alert: "..." });
    expect(w.shown).toHaveLength(1);
    expect(w.shown[0].tag).toBe("os-abc");
  });

  it("our own push → 1", async () => {
    const w = await loadWorker({ sdkLoads: true });
    await w.push({ title: "x", body: "y" });
    expect(w.shown).toHaveLength(1);
  });
});

describe("slots and audiences", () => {
  it("maps Cairo time to slots; after midnight still belongs to the evening before", () => {
    expect(cairoSlot(new Date("2026-12-15T06:00:00Z"))).toEqual({ date: "2026-12-15", slot: "morning" });
    expect(cairoSlot(new Date("2026-12-15T12:00:00Z"))).toEqual({ date: "2026-12-15", slot: "afternoon" });
    expect(cairoSlot(new Date("2026-12-15T20:00:00Z"))).toEqual({ date: "2026-12-15", slot: "evening" });
    expect(cairoSlot(new Date("2026-12-15T23:30:00Z"))).toEqual({ date: "2026-12-15", slot: "evening" });
  });

  it("gives the two daily-summary schedulers (20:00 and 23:00 UTC) the same key", () => {
    expect(sendKey("summary", new Date("2026-12-15T20:00:00Z"))).toBe(sendKey("summary", new Date("2026-12-15T23:00:00Z")));
  });

  it("gives Vercel's 07:00 and GitHub's 06:00 verse runs the same key", () => {
    expect(sendKey("verse", new Date("2026-12-15T06:00:00Z"))).toBe(sendKey("verse", new Date("2026-12-15T07:00:00Z")));
    expect(sendKey("verse", new Date("2026-12-15T06:00:00Z"))).not.toBe(sendKey("verse", new Date("2026-12-15T14:00:00Z")));
  });

  it("targets everyone except people who switched the category off", () => {
    expect(audienceFilters("verse")).toEqual([
      { field: "tag", key: "verse_enabled", relation: "not_exists" },
      { operator: "OR" },
      { field: "tag", key: "verse_enabled", relation: "=", value: "true" },
    ]);
    expect(audienceFilters("summary")).toBeNull();
  });

  it("derives a stable UUID idempotency key", () => {
    const k = idempotencyUuid("verse:2026-12-15:morning");
    expect(k).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
    expect(idempotencyUuid("verse:2026-12-15:morning")).toBe(k);
    expect(idempotencyUuid("verse:2026-12-15:evening")).not.toBe(k);
  });
});

describe("sendBroadcastOnce", () => {
  const msg = { kind: "verse" as const, key: "verse:2026-12-15:morning", title: "t", body: "b", path: "/daily-verse" };

  it("sends once when two schedulers call at the same moment", async () => {
    const [a, b] = await Promise.all([sendBroadcastOnce(msg), sendBroadcastOnce(msg)]);
    expect([a.status, b.status].sort()).toEqual(["duplicate", "sent"]);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(tables.notification_sends[0]).toMatchObject({ key: msg.key, status: "sent", onesignal_id: "os-1" });
  });

  it("releases the slot when OneSignal fails, so the retry sends", async () => {
    fetchMock.mockImplementationOnce(async () => new Response("{}", { status: 503 }));
    expect((await sendBroadcastOnce(msg)).status).toBe("failed");
    expect((await sendBroadcastOnce(msg)).status).toBe("sent");
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("without the ledger table, every request carries the same OneSignal idempotency key", async () => {
    ledgerMissing = true;
    await sendBroadcastOnce(msg);
    await sendBroadcastOnce(msg);
    const [x, y] = sentBodies();
    expect(x.idempotency_key).toBe(y.idempotency_key);
    expect(x.web_push_topic).toBe(y.web_push_topic);
  });

  it("is a clean 503 when push is not configured", async () => {
    Reflect.deleteProperty(process.env, "ONESIGNAL_REST_API_KEY");
    expect((await sendBroadcastOnce(msg)).status).toBe("not_configured");
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

describe("cron routes send exactly one notification per slot", () => {
  it("daily-verse: Vercel cron + GitHub Actions + a curl retry → 1 OneSignal request", async () => {
    const responses = await Promise.all([dailyVerseGET(cron("/api/daily-verse")), dailyVerseGET(cron("/api/daily-verse")), dailyVerseGET(cron("/api/daily-verse"))]);
    expect(responses.map((r) => r.status)).toEqual([200, 200, 200]);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [body] = sentBodies();
    expect(body.filters?.[0]).toMatchObject({ key: "verse_enabled" });
    expect(body.url).toContain("/daily-verse");
    expect(body.contents.ar.length).toBeGreaterThan(10);
  });

  it("send-mass-notification twice → 1", async () => {
    await massGET(cron("/api/send-mass-notification"));
    await massGET(cron("/api/send-mass-notification"));
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});

describe("POST /api/push/subscription — one row per device", () => {
  const post = (body: unknown) =>
    subscriptionPOST(
      new Request("https://site.example/api/push/subscription", {
        method: "POST",
        headers: { "content-type": "application/json", origin: "https://site.example", host: "site.example" },
        body: JSON.stringify(body),
      }),
    );
  const dev1 = "11111111-1111-4111-8111-111111111111";
  const dev2 = "22222222-2222-4222-8222-222222222222";
  const sub = "33333333-3333-4333-8333-333333333333";
  const sub2 = "44444444-4444-4444-8444-444444444444";

  it("rejects ids that are not UUIDs", async () => {
    expect((await post({ deviceId: "x", subscriptionId: sub })).status).toBe(400);
  });

  it("re-subscribing the same device replaces its row", async () => {
    await post({ deviceId: dev1, subscriptionId: sub, platform: "ios", standalone: true });
    await post({ deviceId: dev1, subscriptionId: sub2, platform: "ios", standalone: true });
    expect(tables.push_subscriptions).toHaveLength(1);
    expect(tables.push_subscriptions[0]).toMatchObject({ device_id: dev1, subscription_id: sub2, user_id: null });
  });

  it("the same subscription under a new device id (storage cleared) keeps one row", async () => {
    await post({ deviceId: dev1, subscriptionId: sub });
    const res = await post({ deviceId: dev2, subscriptionId: sub });
    expect(res.status).toBe(200);
    expect(tables.push_subscriptions).toEqual([expect.objectContaining({ device_id: dev2, subscription_id: sub })]);
  });
});

describe("platform detection for install and push", () => {
  const iphoneSafari = "Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.4 Mobile/15E148 Safari/604.1";
  const iphoneChrome = "Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/124.0 Mobile/15E148 Safari/604.1";
  const ipadDesktop = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.2 Safari/605.1.15";
  const fbAndroid = "Mozilla/5.0 (Linux; Android 14; Pixel 8; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/124.0 Mobile Safari/537.36 [FB_IAB/FB4A;FBAV/460.0;]";
  const iosOld = "Mozilla/5.0 (iPhone; CPU iPhone OS 15_7 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/15.6 Mobile/15E148 Safari/604.1";

  it("iPhone Safari in the browser must install first; in the Home Screen app push works", () => {
    expect(detectPlatform(iphoneSafari)).toMatchObject({ ios: true, iosVersion: 17.4, iosBrowser: "safari" });
    expect(pushRequirement(detectPlatform(iphoneSafari))).toBe("install");
    expect(pushRequirement(detectPlatform(iphoneSafari, { standalone: true }))).toBe("ok");
  });

  it("recognises Chrome on iOS, iPadOS asking for desktop sites, in-app browsers and old iOS", () => {
    expect(detectPlatform(iphoneChrome).iosBrowser).toBe("chrome");
    expect(detectPlatform(ipadDesktop, { maxTouchPoints: 5 })).toMatchObject({ ios: true, iosBrowser: "safari" });
    expect(detectPlatform(ipadDesktop, { maxTouchPoints: 0 }).ios).toBe(false);
    expect(detectPlatform(fbAndroid).inAppBrowser).toBe("Facebook");
    expect(pushRequirement(detectPlatform(fbAndroid))).toBe("open-in-browser");
    expect(pushRequirement(detectPlatform(iosOld, { standalone: true }))).toBe("update-ios");
  });
});
