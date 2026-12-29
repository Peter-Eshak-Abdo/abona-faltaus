import { GET } from "@/app/api/readings/route";

const call = (q: string) => GET(new Request(`http://x/api/readings${q}`));

describe("GET /api/readings", () => {
  it("rejects a missing or malformed date", async () => {
    for (const q of ["", "?date=", "?date=2026-13-01", "?date=2026-02-30", "?date=12/12/2026", "?date=2026-1-1"]) {
      expect((await call(q)).status).toBe(400);
    }
  });

  it("derives the Coptic day itself and is cacheable", async () => {
    const res = await call("?date=2026-12-12");
    expect(res.status).toBe(200);
    expect(res.headers.get("cache-control")).toMatch(/public/);
    const body = await res.json();
    expect(body.liturgicalContext.id).toBe("kiahk");
    expect(typeof body.readings.l_gospel).toBe("string");
    expect(body.readings.l_gospel.length).toBeGreaterThan(100);
    expect(body.refs.l_gospel.en).toMatch(/^(Matthew|Mark|Luke|John) \d+:\d+/);
    expect(body.english_readings.l_gospel.length).toBeGreaterThan(100);
    expect(Array.isArray(body.synaxarium)).toBe(true);
    expect(body.synaxarium.length).toBeGreaterThan(0);
  });
});
