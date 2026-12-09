import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  // Layers (docs/hardening.md, decided 2026-12-09): lib/ and db/ never
  // import from app/, so domain logic doesn't end up in a route folder.
  // components/ may import Server Actions from routes (a convention, see
  // CLAUDE.md), so it isn't covered.
  {
    files: ["lib/**", "db/**"],
    rules: {
      "no-restricted-imports": [
        "error",
        { patterns: [{ group: ["@/app/*", "**/app/*"], message: "lib/ and db/ don't import from app/: move the code to lib/." }] },
      ],
    },
  },
  // Override default ignores of eslint-config-next.
  globalIgnores([
    // Default ignores of eslint-config-next:
    ".next/**",
    "out/**",
    "build/**",
    "next-env.d.ts",
    // Third-party agent tooling (impeccable), installed per machine.
    ".claude/**",
    "test-results/**",
  ]),
]);

export default eslintConfig;
