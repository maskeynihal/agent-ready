// ESLint 10 flat config with type-aware rules.
import js from "@eslint/js";
import { defineConfig, globalIgnores } from "eslint/config";
import tseslint from "typescript-eslint";
import reactHooks from "eslint-plugin-react-hooks";
import sonarjs from "eslint-plugin-sonarjs";
import prettier from "eslint-config-prettier";
import globals from "globals";

// Libraries we don't want reintroduced. Keep in step with docs/inventory.md.
const restrictedPaths = [
  { name: "moment", message: "Use date-fns (see docs/inventory.md)." },
  { name: "lodash", message: "Import the single function (lodash-es/x) or use a native method." },
  { name: "axios", message: "Use the shared API client (see docs/inventory.md)." },
];

export default defineConfig([
  globalIgnores(["**/dist/**", "coverage/**", "playwright-report/**", "test-results/**"]),
  js.configs.recommended,
  tseslint.configs.strictTypeChecked,
  tseslint.configs.stylisticTypeChecked,
  {
    languageOptions: {
      parserOptions: { projectService: true, tsconfigRootDir: import.meta.dirname },
    },
  },
  { files: ["**/*.{js,mjs,cjs}"], extends: [tseslint.configs.disableTypeChecked] },
  { files: ["**/*.cjs"], languageOptions: { sourceType: "commonjs", globals: globals.node } },
  { files: ["scripts/**", "**/*.{mjs,cjs}"], languageOptions: { globals: globals.node } },

  // Catch copy-paste and over-complex code that agents tend to produce.
  {
    plugins: { sonarjs },
    rules: {
      "sonarjs/no-identical-functions": "error",
      "sonarjs/no-duplicated-branches": "error",
      "sonarjs/cognitive-complexity": ["error", 15],
    },
  },

  // House rules: steer to the approved libraries in docs/inventory.md.
  {
    rules: {
      "no-console": ["error", { allow: ["warn", "error"] }],
      "@typescript-eslint/no-explicit-any": "error",
      "@typescript-eslint/ban-ts-comment": [
        "error",
        { "ts-expect-error": "allow-with-description" },
      ],
      "no-restricted-imports": ["error", { paths: restrictedPaths }],
    },
  },

  // Front end: browser globals + React hooks and React Compiler rules.
  {
    files: ["__WEB_DIR__/**/*.{ts,tsx}"],
    languageOptions: { globals: globals.browser },
    extends: [reactHooks.configs.flat.recommended],
  },

  // Back end: Node globals; only the db layer may touch the AWS SDK.
  {
    files: ["__API_DIR__/**/*.ts"],
    ignores: ["__API_DIR__/src/db/**"],
    languageOptions: { globals: globals.node },
    rules: {
      "no-restricted-imports": [
        "error",
        {
          paths: restrictedPaths,
          patterns: [
            { group: ["@aws-sdk/*"], message: "Only __API_DIR__/src/db/** talks to DynamoDB." },
          ],
        },
      ],
    },
  },

  // Tests: allow a little more freedom.
  {
    files: ["**/*.test.{ts,tsx}", "**/*.int.test.ts", "e2e/**", "test/**"],
    rules: {
      "@typescript-eslint/no-non-null-assertion": "off",
      "sonarjs/no-identical-functions": "off",
    },
  },

  // Scripts print reports, so console output is their job.
  { files: ["scripts/**"], rules: { "no-console": "off" } },

  prettier, // last: turns off rules that clash with Prettier
]);
