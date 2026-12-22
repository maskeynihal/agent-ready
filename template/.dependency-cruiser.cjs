/**
 * Architecture rules. `__RUN__ lint:deps` fails on any "error" and prints the rule's comment,
 * so each comment is written for the agent that broke it: why the boundary exists, and the fix.
 */
/** @type {import('dependency-cruiser').IConfiguration} */
module.exports = {
  forbidden: [
    {
      name: "no-circular",
      severity: "error",
      comment:
        "Circular imports make code hard to change and test. Fix: move the shared part into a module both can import.",
      from: {},
      to: { circular: true },
    },
    {
      name: "web-not-to-api",
      severity: "error",
      comment:
        "The front end talks to the API over HTTP, never by import. Fix: put shared types in packages/shared and call the API through __WEB_DIR__/src/api.",
      from: { path: "^__WEB_DIR__" },
      to: { path: "^__API_DIR__" },
    },
    {
      name: "packages-not-to-apps",
      severity: "error",
      comment:
        "Shared packages are used by apps, never the other way round. Fix: move what the package needs into the package, or pass it in.",
      from: { path: "^packages/" },
      to: { path: "^apps/" },
    },
    {
      name: "aws-sdk-only-in-db",
      severity: "error",
      comment:
        "Only the db layer talks to DynamoDB, so keys and access patterns stay in one place. Fix: call (or add) a repository function in __API_DIR__/src/db/.",
      from: { path: "^__API_DIR__/src", pathNot: ["^__API_DIR__/src/db/"] },
      to: { path: "@aws-sdk/" },
    },
    {
      name: "no-orphans",
      severity: "warn",
      comment:
        "A module nothing imports is probably dead code. Fix: import it where it is needed, or delete it.",
      from: {
        orphan: true,
        pathNot: [
          "\\.d\\.ts$",
          "\\.(test|int\\.test|spec)\\.tsx?$",
          "(^|/)main\\.tsx?$",
          "\\.config\\.(m?ts|cjs|mjs)$",
        ],
      },
      to: {},
    },
    {
      name: "not-to-test",
      severity: "error",
      comment:
        "App code must not import test code. Fix: move the shared helper out of the test folder into the app.",
      from: { pathNot: ["\\.(test|int\\.test|spec)\\.tsx?$", "^test/", "^e2e/"] },
      to: { path: ["\\.(test|int\\.test|spec)\\.tsx?$", "^test/", "^e2e/"] },
    },
  ],
  options: {
    doNotFollow: { path: "node_modules" },
    exclude: { path: ["node_modules", "dist", "coverage"] },
    tsPreCompilationDeps: true,
    tsConfig: { fileName: "tsconfig.base.json" },
    enhancedResolveOptions: {
      exportsFields: ["exports"],
      conditionNames: ["import", "require", "node", "default", "types"],
      extensions: [".ts", ".tsx", ".js", ".mjs"],
    },
    reporterOptions: { text: { highlightFocused: true } },
  },
};
