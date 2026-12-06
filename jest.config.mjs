import nextJest from "next/jest.js";

const createJestConfig = nextJest({ dir: "./" });

/** @type {import('jest').Config} */
const config = {
  testEnvironment: "node",
  testRegex: "__tests__/.*\.test\.ts$",
  moduleNameMapper: { "^@/(.*)$": "<rootDir>/$1" },
  clearMocks: true,
  // The "@/..." path alias is picked up from tsconfig.json by next/jest.
};

export default createJestConfig(config);
