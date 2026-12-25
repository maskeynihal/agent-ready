// ESLint 10 flat config with type-aware rules.
import js from "@eslint/js";
import { defineConfig, globalIgnores } from "eslint/config";
import tseslint from "typescript-eslint";
import reactHooks from "eslint-plugin-react-hooks";
import sonarjs from "eslint-plugin-sonarjs";
import prettier from "eslint-config-prettier";
import globals from "globals";

// Every message here is written for the agent that hits it: what is wrong, why, and the fix.
// An agent reads a lint error at the moment it makes the mistake, so the message is the
// best place to teach. A correction that can be a rule goes here, not into AGENTS.md.

// Libraries we don't want reintroduced. Keep in step with docs/inventory.md.
const restrictedPaths = [
  { name: "moment", message: "moment is not used here. Fix: use date-fns (docs/inventory.md)." },
  {
    name: "lodash",
    message:
      "Whole-lodash imports bloat the bundle. Fix: import one function (lodash-es/x) or use a native method.",
  },
  {
    name: "axios",
    message: "HTTP goes through one client. Fix: use the shared API client (docs/inventory.md).",
  },
];

// The front end: effects and timers live in named hooks, HTTP lives in the API client.
const effectImports = ["useEffect", "useLayoutEffect"];
const EFFECT_MESSAGE =
  "Effects in components are usually state that could be derived, or work that belongs in an event handler, " +
  "and agents copy them as house style. Fix: derive the value during render, do the work in the handler, " +
  "or load data through __WEB_DIR__/src/api. If you really must sync with something outside React, " +
  "write a named hook in __WEB_DIR__/src/hooks/ with its own test.";
const TIMER_MESSAGE =
  "A timer in a component usually hides an ordering bug (waiting for a render, a ref or a request). " +
  "Fix the cause, which is the ordering: put the work in the handler or the data flow. " +
  "A real delay (debounce, polling) goes in a named hook in __WEB_DIR__/src/hooks/.";
const FETCH_MESSAGE =
  "Components don't call fetch: errors, base URL and types live in one client. " +
  "Fix: add or use a function in __WEB_DIR__/src/api/ (docs/inventory.md).";
const timers = ["setTimeout", "setInterval", "requestAnimationFrame"];
const timerGlobals = timers.map((name) => ({ name, message: TIMER_MESSAGE }));
const timerProps = timers.map((property) => ({
  object: "window",
  property,
  message: TIMER_MESSAGE,
}));
const fetchGlobal = { name: "fetch", message: FETCH_MESSAGE };
// Mistakes in React code that no other rule here names (react-best-practices skill).
const MUTATE_MESSAGE =
  "sort() and reverse() change the array in place, so they silently edit props or state and React misses the update. " +
  "Fix: use toSorted() or toReversed(), which return a new array.";
const IMPORT_MESSAGE =
  "The bundler can't tell which file this import() loads, so it breaks in the build or bundles too much. " +
  'Fix: write the path as a string, or pick from a map of loaders: { home: () => import("./Home") }.';
const reactSyntax = [
  {
    selector: "CallExpression[callee.property.name=/^(sort|reverse)$/]",
    message: MUTATE_MESSAGE,
  },
  {
    selector: "ImportExpression:not([source.type=/^(Literal|TemplateLiteral)$/])",
    message: IMPORT_MESSAGE,
  },
];
const effectPaths = [
  { name: "react", importNames: effectImports, message: EFFECT_MESSAGE },
  ...restrictedPaths,
];
const effectProps = effectImports.map((property) => ({
  object: "React",
  property,
  message: EFFECT_MESSAGE,
}));

// DynamoDB: no table scans, no hand-written marshalling.
const SCAN_MESSAGE =
  "Scan reads the whole table, so it gets slower and dearer as data grows. " +
  "Fix: Query a key or index built for this access pattern; list the pattern in table.ts, and ask before adding a GSI.";
const MARSHALL_MESSAGE =
  "Hand marshalling drifts from the document client. Fix: use DynamoDBDocumentClient from @aws-sdk/lib-dynamodb.";
const dbPaths = [
  ...restrictedPaths,
  {
    name: "@aws-sdk/lib-dynamodb",
    importNames: ["ScanCommand", "paginateScan"],
    message: SCAN_MESSAGE,
  },
  {
    name: "@aws-sdk/client-dynamodb",
    importNames: ["ScanCommand", "paginateScan"],
    message: SCAN_MESSAGE,
  },
  {
    name: "@aws-sdk/util-dynamodb",
    importNames: ["marshall", "unmarshall"],
    message: MARSHALL_MESSAGE,
  },
];

// Tests: query what the user sees, and wait for state, not time.
const TEST_ID_MESSAGE =
  "Test ids test markup, not behaviour, and pass when the page is unusable. " +
  "Fix: query by role or label (getByRole, getByLabelText).";
const testIdQueries = [
  "getByTestId",
  "getAllByTestId",
  "queryByTestId",
  "queryAllByTestId",
  "findByTestId",
  "findAllByTestId",
];
const WAIT_MESSAGE =
  "A fixed wait is slow when the app is fast and flaky when it is slow. " +
  "Fix: wait for what the user would see, with expect(locator).toBeVisible() or toHaveText().";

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

  // Front end, product code: no effects, timers or fetch. One layer each is allowed below.
  {
    files: ["__WEB_DIR__/**/*.{ts,tsx}"],
    ignores: ["__WEB_DIR__/src/hooks/**", "__WEB_DIR__/src/api/**", "**/*.test.{ts,tsx}"],
    rules: {
      "no-restricted-imports": ["error", { paths: effectPaths }],
      "no-restricted-globals": ["error", ...timerGlobals, fetchGlobal],
      "no-restricted-properties": ["error", ...timerProps, ...effectProps],
    },
  },
  // Front end, performance and rendering bugs: see .agents/skills/react-best-practices.
  {
    files: ["__WEB_DIR__/src/**/*.{ts,tsx}"],
    ignores: ["**/*.test.{ts,tsx}"],
    rules: {
      // Requests one after another. Fix: Promise.all(items.map(...)).
      "no-await-in-loop": "error",
      "no-restricted-syntax": ["error", ...reactSyntax],
    },
  },
  // {count && <Badge />} prints "0". Fix: compare, as in count > 0. Only types that can be a
  // number are checked; ReactNode is one, so write node != null.
  {
    files: ["__WEB_DIR__/src/**/*.tsx"],
    ignores: ["**/*.test.{ts,tsx}"],
    rules: {
      "@typescript-eslint/strict-boolean-expressions": [
        "error",
        {
          allowNumber: false,
          allowNullableNumber: false,
          allowString: true,
          allowNullableString: true,
          allowNullableBoolean: true,
          allowNullableObject: true,
          allowNullableEnum: true,
          allowAny: true,
        },
      ],
    },
  },
  // Named hooks may use effects and timers; data still comes through the API client.
  {
    files: ["__WEB_DIR__/src/hooks/**/*.{ts,tsx}"],
    rules: { "no-restricted-globals": ["error", fetchGlobal] },
  },
  // The API client is the one place that calls fetch.
  {
    files: ["__WEB_DIR__/src/api/**/*.{ts,tsx}"],
    ignores: ["**/*.test.{ts,tsx}"],
    rules: {
      "no-restricted-imports": ["error", { paths: effectPaths }],
      "no-restricted-globals": ["error", ...timerGlobals],
      "no-restricted-properties": ["error", ...timerProps, ...effectProps],
    },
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
            {
              group: ["@aws-sdk/*"],
              message:
                "Only __API_DIR__/src/db/** talks to DynamoDB, so keys and access patterns stay in one place. " +
                "Fix: call (or add) a repository function in __API_DIR__/src/db/.",
            },
          ],
        },
      ],
    },
  },

  // The db layer: the AWS SDK is allowed, table scans and hand marshalling are not.
  {
    files: ["__API_DIR__/src/db/**/*.ts"],
    rules: { "no-restricted-imports": ["error", { paths: dbPaths }] },
  },

  // Tests: allow a little more freedom, but test what the user sees.
  {
    files: ["**/*.test.{ts,tsx}", "**/*.int.test.ts", "e2e/**", "test/**"],
    rules: {
      "@typescript-eslint/no-non-null-assertion": "off",
      "sonarjs/no-identical-functions": "off",
      "no-restricted-properties": [
        "error",
        ...testIdQueries.map((property) => ({
          object: "screen",
          property,
          message: TEST_ID_MESSAGE,
        })),
      ],
    },
  },
  {
    files: ["e2e/**"],
    rules: {
      "no-restricted-properties": [
        "error",
        { object: "page", property: "waitForTimeout", message: WAIT_MESSAGE },
        { object: "page", property: "getByTestId", message: TEST_ID_MESSAGE },
      ],
    },
  },

  // Scripts print reports, so console output is their job.
  { files: ["scripts/**"], rules: { "no-console": "off" } },

  prettier, // last: turns off rules that clash with Prettier
]);
