/**
 * Row-level security of the reviews table, on a real Postgres in memory. PGlite loads its WebAssembly with a dynamic
 * import, which Jest's sandbox does not allow: the checks run in their own Node process.
 *
 * @jest-environment node
 */
import { spawnSync } from "node:child_process";

test("reviews migration: idempotent, one review per account, strict access rules", () => {
  const env = { ...process.env };
  delete env.NODE_TEST_CONTEXT;
  const run = spawnSync(process.execPath, ["--test", "--test-reporter=tap", "scripts/db/reviews.test.mjs"], { encoding: "utf8", env });
  if (run.status !== 0) throw new Error(run.stdout + run.stderr);
  expect(run.stdout).toMatch(/# pass 4/);
}, 60_000);
