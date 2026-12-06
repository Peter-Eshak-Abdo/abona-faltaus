import nextCoreWebVitals from "eslint-config-next/core-web-vitals";
import nextTypescript from "eslint-config-next/typescript";

const eslintConfig = [
  ...nextCoreWebVitals,
  ...nextTypescript,
  {
    ignores: [
      ".next/**",
      "node_modules/**",
      "public/**",
      "functions/**",
      ".spacing-backup/**",
      ".agents/**",
      "agent_scratch/**",
      "data/**",
      "next-env.d.ts",
      "tailwind-old.config.ts",
    ],
  },
];

export default eslintConfig;
