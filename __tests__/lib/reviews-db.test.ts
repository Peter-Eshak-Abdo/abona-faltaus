/**
 * The migrations with rules of their own, on a real Postgres in memory. PGlite loads its WebAssembly with a dynamic
 * import, which Jest's sandbox does not allow: the checks run in their own Node process.
 *
 * @jest-environment node
 */
import { spawnSync } from "node:child_process";

test.each([
  ["reviews: idempotent, one review per account, strict access rules", "scripts/db/reviews.test.mjs", 4],
  ["anonymous questions: one row per idempotency key", "scripts/db/saraha.test.mjs", 2],
  ["community: closed to the browser, limits, bans, reports, anonymity", "scripts/db/community.test.mjs", 6],
  ["ministry tools: classes, answers of forms, Saraha, hidden members, the log", "scripts/db/ministry.test.mjs", 5],
  ["platform tools: hymn timings, feedback, reviewed quiz results and their history", "scripts/db/platform.test.mjs", 4],
])("%s", (_name, file, passed) => {
  const env = { ...process.env };
  delete env.NODE_TEST_CONTEXT;
  const run = spawnSync(process.execPath, ["--test", "--test-reporter=tap", file], { encoding: "utf8", env });
  if (run.status !== 0) throw new Error(run.stdout + run.stderr);
  expect(run.stdout).toContain(`# pass ${passed}`);
}, 60_000);
