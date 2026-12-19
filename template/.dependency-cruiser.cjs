/** Architecture rules. `__RUN__ lint:deps` fails on any "error". */
/** @type {import('dependency-cruiser').IConfiguration} */
module.exports = {
  forbidden: [
    {
      name: "no-circular",
      severity: "error",
      comment: "Circular imports make code hard to change and test.",
      from: {},
      to: { circular: true },
    },
    {
      name: "web-not-to-api",
      severity: "error",
      comment: "The front end talks to the API over HTTP, never by import.",
      from: { path: "^__WEB_DIR__" },
      to: { path: "^__API_DIR__" },
    },
    {
      name: "packages-not-to-apps",
      severity: "error",
      comment: "Shared packages are used by apps, never the other way round.",
      from: { path: "^packages/" },
      to: { path: "^apps/" },
    },
    {
      name: "aws-sdk-only-in-db",
      severity: "error",
      comment: "Only the db layer talks to DynamoDB.",
      from: { path: "^__API_DIR__/src", pathNot: ["^__API_DIR__/src/db/"] },
      to: { path: "@aws-sdk/" },
    },
    {
      name: "no-orphans",
      severity: "warn",
      comment: "A module nothing imports is probably dead code.",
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
      comment: "App code must not import test code.",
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
