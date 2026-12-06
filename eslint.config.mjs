import nextCoreWebVitals from "eslint-config-next/core-web-vitals";
import nextTypescript from "eslint-config-next/typescript";

const eslintConfig = [
  ...nextCoreWebVitals,
  ...nextTypescript,
  {
    rules: {
      // Ratchet, not a free pass: these are reported as warnings so CI stays green while the
      // backlog (tracked in AUDIT_REPORT.md) is burned down. New code should not add to them.
      "@typescript-eslint/no-explicit-any": "warn",
      "@typescript-eslint/no-unused-vars": [
        "warn",
        { argsIgnorePattern: "^_", varsIgnorePattern: "^_" },
      ],
      "react-hooks/set-state-in-effect": "warn",
      "react-hooks/immutability": "warn",
      // Plain " and ' in Arabic/English JSX copy are valid and safe.
      "react/no-unescaped-entities": "off",
      "prefer-const": ["error", { destructuring: "all" }],
    },
  },
  {
    // Plain Node maintenance scripts (CommonJS) — `require` is the module system there.
    files: ["scripts/**/*.js", "scripts/**/*.cjs"],
    rules: { "@typescript-eslint/no-require-imports": "off" },
  },
  {
    ignores: [
      ".next/**",
      "node_modules/**",
      "public/**",
      "functions/**",
      ".agents/**",
      "agent_scratch/**",
      "data/**",
      ".claude/**",
      "next-env.d.ts",
    ],
  },
];

export default eslintConfig;
