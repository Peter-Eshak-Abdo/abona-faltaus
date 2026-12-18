/** Changes made offline: kept, sent once each when the connection is back, and given up on only for good reasons. */
import "fake-indexeddb/auto";
import { backoffMs, enqueue, flushOutbox, MAX_ATTEMPTS, pendingEntries, sendOrQueue, verdict } from "@/lib/offline/background-sync";

const answer = (status: number, headers?: Record<string, string>) => new Response("{}", { status, headers });
type Call = { url: string; key: string; body: unknown };
function server(reply: (call: Call) => Response | Error) {
  const calls: Call[] = [];
  const fetcher = async (url: string, init: RequestInit) => {
    const call = { url, key: (init.headers as Record<string, string>)["Idempotency-Key"], body: JSON.parse(init.body as string) };
    calls.push(call);
    const r = reply(call);
    if (r instanceof Error) throw r;
    return r;
  };
  return { calls, fetcher };
}
const offline = () => new TypeError("Failed to fetch");
const review = (n: number) => ({ kind: "review" as const, url: "/api/reviews", body: { n } });

afterEach(async () => {
  await flushOutbox({ fetcher: async () => answer(200), force: true });
});

describe("outbox", () => {
  it("keeps a change without a connection and sends it later, with the same key and body", async () => {
    const down = server(offline);
    expect((await sendOrQueue(review(1), down.fetcher)).status).toBe("queued");
    const [entry] = await pendingEntries();
    expect(entry).toMatchObject({ kind: "review", url: "/api/reviews", body: { n: 1 }, attempts: 0 });

    const up = server(() => answer(201));
    expect(await flushOutbox({ fetcher: up.fetcher })).toEqual({ pending: 0, sent: ["review"], rejected: [] });
    expect(up.calls).toEqual([{ url: "/api/reviews", key: down.calls[0].key, body: { n: 1 } }]);
    expect(await pendingEntries()).toEqual([]);
  });

  it("sends in the order the changes were made and stops at the first network failure", async () => {
    for (const n of [1, 2, 3]) await enqueue(review(n), 1000 + n);
    let left = 1;
    const s = server(() => (left-- > 0 ? answer(200) : offline()));
    const r = await flushOutbox({ fetcher: s.fetcher });
    expect(s.calls.map((c) => (c.body as { n: number }).n)).toEqual([1, 2]);
    expect(r).toMatchObject({ pending: 2, sent: ["review"] });
    expect((await pendingEntries())[0].attempts).toBe(0); // being offline is not the entry's fault
  });

  it("only the newest edit of the same thing is sent", async () => {
    await enqueue({ ...review(1), replaceKey: "review:me" });
    await enqueue({ ...review(2), replaceKey: "review:me" });
    expect((await pendingEntries()).map((e) => e.body)).toEqual([{ n: 2 }]);
  });

  it("waits longer after each server error, honours Retry-After, and gives up in the end", async () => {
    let now = Date.now();
    await enqueue(review(1), now);
    const busy = server(() => answer(503, { "Retry-After": "900" }));
    await flushOutbox({ fetcher: busy.fetcher, now: () => now });
    expect((await pendingEntries())[0]).toMatchObject({ attempts: 1, nextAt: now + 900_000 });
    await flushOutbox({ fetcher: busy.fetcher, now: () => now + 1000 });
    expect(busy.calls).toHaveLength(1);
    for (let i = 0; i < MAX_ATTEMPTS && (await pendingEntries()).length; i++) {
      now += 2 * 3_600_000;
      await flushOutbox({ fetcher: busy.fetcher, now: () => now });
    }
    expect(busy.calls).toHaveLength(MAX_ATTEMPTS);
    expect(new Set(busy.calls.map((c) => c.key)).size).toBe(1);
    expect(await pendingEntries()).toEqual([]);
  });

  it("drops what the server refuses for good and keeps going", async () => {
    await enqueue(review(1), 1);
    await enqueue({ kind: "form", url: "/api/forms/x", body: {} }, 2);
    const s = server((c) => (c.url === "/api/reviews" ? answer(400) : answer(200)));
    expect(await flushOutbox({ fetcher: s.fetcher })).toEqual({ pending: 0, sent: ["form"], rejected: ["review"] });
  });

  it("an answer from the server is not a reason to queue", async () => {
    expect((await sendOrQueue(review(1), server(() => answer(422)).fetcher)).status).toBe("refused");
    expect(await pendingEntries()).toEqual([]);
  });

  it("two flushes at once send each entry once", async () => {
    await enqueue(review(1));
    const s = server(() => answer(200));
    await Promise.all([flushOutbox({ fetcher: s.fetcher }), flushOutbox({ fetcher: s.fetcher })]);
    expect(s.calls).toHaveLength(1);
  });

  it("an edit made while the older one is being sent is not lost", async () => {
    await enqueue({ ...review(1), replaceKey: "k" });
    await flushOutbox({
      fetcher: async () => {
        await enqueue({ ...review(2), replaceKey: "k" });
        return answer(503);
      },
    });
    expect((await pendingEntries()).map((e) => e.body)).toEqual([{ n: 2 }]);
  });
});

it("backoff doubles up to an hour; verdicts", () => {
  expect([1, 2, 3, 20].map((n) => backoffMs(n, 0.5))).toEqual([5_000, 10_000, 20_000, 3_600_000]);
  for (const s of [200, 201, 409]) expect(verdict(s)).toBe("sent");
  for (const s of [401, 408, 429, 500, 503]) expect(verdict(s)).toBe("retry");
  for (const s of [400, 403, 404, 413, 422]) expect(verdict(s)).toBe("rejected");
});
