import { GET as questionsGET } from "@/app/api/exam/individual/questions/route";
import { POST as verifyPOST } from "@/app/api/exam/individual/verify/route";
import { ALL_QUIZ_QUESTIONS as COMPREHENSIVE_QUESTIONS_BANK } from "@/lib/church-quiz-stages";
import { __resetRateLimitsForTests } from "@/lib/rate-limit";
import fs from "node:fs";
import path from "node:path";

beforeEach(() => __resetRateLimitsForTests());

const get = (qs: string) => questionsGET(new Request(`https://x/api/exam/individual/questions?${qs}`));

describe("GET /api/exam/individual/questions", () => {
  it("never sends correctAnswer or explanation", async () => {
    const res = await get("level=1&categories=coptic,bible,dogma,hymns,history,rites&count=50");
    const text = await res.text();
    expect(res.status).toBe(200);
    expect(text).not.toMatch(/correctAnswer|explanation/);
    const { questions } = JSON.parse(text);
    expect(questions.length).toBeGreaterThan(0);
    expect(questions[0]).toHaveProperty("options");
  });

  it("respects level / categories / count and ignores unknown categories", async () => {
    const { questions } = await (await get("level=1&categories=bible,'; drop table x--&count=3")).json();
    expect(questions.length).toBeLessThanOrEqual(3);
    for (const q of questions) expect(q.category).toBe("bible");
  });

  it("clamps hostile numbers", async () => {
    const { questions } = await (await get("level=999&count=-5")).json();
    expect(questions.length).toBeGreaterThanOrEqual(1);
    expect(questions.length).toBeLessThanOrEqual(50);
  });

  it("serves counts that match the bank", async () => {
    const { counts } = await (await get("counts=1")).json();
    const total = Object.values(counts as Record<string, number>).reduce((a, b) => a + b, 0);
    expect(total).toBe(COMPREHENSIVE_QUESTIONS_BANK.length);
  });
});

describe("POST /api/exam/individual/verify", () => {
  const q = COMPREHENSIVE_QUESTIONS_BANK[0];
  const verify = (body: unknown) =>
    verifyPOST(new Request("https://x/api/exam/individual/verify", { method: "POST", body: JSON.stringify(body) }));

  it("grades correct and wrong answers on the server", async () => {
    expect((await (await verify({ questionId: q.id, selectedAnswer: q.correctAnswer })).json()).isCorrect).toBe(true);
    const wrong = q.options.find((o) => o !== q.correctAnswer)!;
    expect((await (await verify({ questionId: q.id, selectedAnswer: wrong })).json()).isCorrect).toBe(false);
  });

  it("404s unknown questions and 400s bad payloads without validation internals", async () => {
    expect((await verify({ questionId: "nope", selectedAnswer: "x" })).status).toBe(404);
    const bad = await verify({});
    expect(bad.status).toBe(400);
    expect(await bad.json()).not.toHaveProperty("details");
  });
});

describe("client bundle boundary", () => {
  it("no client module imports the answer bank", () => {
    const offenders: string[] = [];
    const walk = (dir: string) => {
      for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
        const p = path.join(dir, e.name);
        if (e.isDirectory()) walk(p);
        else if (/\.(tsx?|jsx?)$/.test(e.name)) {
          const src = fs.readFileSync(p, "utf8");
          if (/church-quiz-bank|church-quiz-stages|generated-bank|quiz-answers-server/.test(src) && !p.split(path.sep).includes("api")) offenders.push(p);
        }
      }
    };
    walk(path.join(process.cwd(), "app"));
    walk(path.join(process.cwd(), "components"));
    expect(offenders).toEqual([]);
  });
});
