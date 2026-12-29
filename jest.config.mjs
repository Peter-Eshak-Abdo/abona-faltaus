import nextJest from "next/jest.js";

const createJestConfig = nextJest({ dir: "./" });

/** @type {import('jest').Config} */
const config = {
  testEnvironment: "node",
  // Once, before the workers start: several suites read the generated Bible chunks.
  globalSetup: "<rootDir>/scripts/jest-global-setup.mjs",
  // testRegex (not testMatch): globs break when the checkout path contains backslashes/dot-dirs
  // (e.g. a Windows git worktree under ".claude/worktrees").
  testRegex: "__tests__/.*\\.test\\.ts$",
  moduleNameMapper: {
    "^@/(.*)$": "<rootDir>/$1",
    // Its `require` build exports nothing; the ES module is what the server bundle uses (see transpilePackages).
    "^@breezystack/lamejs$": "<rootDir>/node_modules/@breezystack/lamejs/dist/lamejs.js",
  },
  clearMocks: true,
  // The "@/..." path alias is picked up from tsconfig.json by next/jest.
};

export default createJestConfig(config);
