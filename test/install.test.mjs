import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { describe, it } from "node:test";
import { applyConditions, applyPlan, makePlan } from "../lib/install.mjs";

function scratch(files = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "agent-ready-"));
  for (const [rel, content] of Object.entries(files)) {
    fs.mkdirSync(path.dirname(path.join(dir, rel)), { recursive: true });
    fs.writeFileSync(path.join(dir, rel), typeof content === "string" ? content : JSON.stringify(content));
  }
  return dir;
}
const read = (dir, rel) => fs.readFileSync(path.join(dir, rel), "utf8");
const has = (dir, rel) => fs.existsSync(path.join(dir, rel));
const pkgOf = (dir) => JSON.parse(read(dir, "package.json"));

function allFiles(dir, prefix = "") {
  return fs.readdirSync(path.join(dir, prefix), { withFileTypes: true }).flatMap((e) => {
    const rel = prefix ? `${prefix}/${e.name}` : e.name;
    return e.isDirectory() ? allFiles(dir, rel) : [rel];
  });
}

const basicRepo = () =>
  scratch({ "package.json": { name: "demo", scripts: { lint: "eslint ." } }, "apps/web/x": "", "apps/api/x": "" });

describe("init on a plain npm repo", () => {
  const dir = basicRepo();
  const plan = makePlan({ target: dir });
  applyPlan(plan);

  it("writes the whole kit", () => {
    for (const f of ["AGENTS.md", "CLAUDE.md", ".cursor/rules/00-core.mdc", ".claude/settings.json",
      "eslint.config.mjs", "vitest.config.ts", "test/dynamodb/helpers.ts", "playwright.config.ts",
      ".dependency-cruiser.cjs", "knip.json", ".github/workflows/ci.yml", "apps/api/tsconfig.json",
      ".agent-ready.json"]) {
      assert.ok(has(dir, f), `${f} should exist`);
    }
  });

  it("leaves no template tokens or condition markers behind", () => {
    for (const f of allFiles(dir)) {
      const text = read(dir, f);
      assert.doesNotMatch(text, /__[A-Z][A-Z_]*__/, `token left in ${f}`);
      assert.doesNotMatch(text, /@(if|endif)\b/, `marker left in ${f}`);
    }
  });

  it("makes hook and report scripts executable", () => {
    for (const f of [".cursor/hooks/format.sh", ".cursor/hooks/verify-on-stop.sh", ".claude/hooks/verify-on-stop.sh", "scripts/blast-radius.sh"]) {
      assert.ok(fs.statSync(path.join(dir, f)).mode & 0o100, `${f} should be executable`);
    }
  });

  it("adds scripts but keeps the ones you already had", () => {
    const { scripts } = pkgOf(dir);
    assert.equal(scripts.lint, "eslint .");
    assert.equal(scripts.typecheck, "tsc -p apps/api && tsc -p apps/web && tsc -p .");
    assert.match(scripts.verify, /^npm run verify:fast && npm run format:check && .* && npm run test:e2e$/);
    assert.ok(pkgOf(dir).devDependencies.vitest);
  });

  it("points nested tsconfigs back at the root", () => {
    assert.match(read(dir, "apps/web/tsconfig.json"), /"extends": "\.\.\/\.\.\/tsconfig\.base\.json"/);
  });

  it("adds .gitignore lines once", () => {
    applyPlan(makePlan({ target: dir }));
    const lines = read(dir, ".gitignore").split("\n");
    assert.equal(lines.filter((l) => l === "coverage/").length, 1);
  });

  it("does nothing new on a second run", () => {
    const again = makePlan({ target: dir });
    assert.deepEqual(again.files.filter((f) => f.action !== "skip"), []);
    assert.deepEqual(again.scripts.filter((s) => s.action === "add"), []);
    assert.deepEqual(again.devDependencies, []);
  });
});

describe("existing files", () => {
  it("are kept unless --force", () => {
    const dir = scratch({ "package.json": { name: "d", scripts: { lint: "eslint ." } }, "AGENTS.md": "mine\n" });
    applyPlan(makePlan({ target: dir }));
    assert.equal(read(dir, "AGENTS.md"), "mine\n");
    applyPlan(makePlan({ target: dir, force: true }));
    assert.match(read(dir, "AGENTS.md"), /^# AGENTS\.md/);
    assert.equal(pkgOf(dir).scripts.lint, "eslint . --max-warnings=0");
  });

  it("creates package.json when there is none", () => {
    const dir = scratch();
    applyPlan(makePlan({ target: dir, only: "agents" }));
    assert.equal(pkgOf(dir).private, true);
  });
});

describe("choosing parts", () => {
  it("--skip dynamodb,e2e drops their files, CI jobs and scripts", () => {
    const dir = basicRepo();
    applyPlan(makePlan({ target: dir, skip: "dynamodb,e2e" }));
    assert.ok(!has(dir, "test/dynamodb/helpers.ts"));
    assert.ok(!has(dir, ".cursor/rules/dynamodb.mdc"));
    assert.ok(!has(dir, "playwright.config.ts"));
    const ci = read(dir, ".github/workflows/ci.yml");
    assert.doesNotMatch(ci, /dynamodb-local|e2e:/);
    assert.doesNotMatch(read(dir, "vitest.config.ts"), /name: "integration"/);
    assert.doesNotMatch(pkgOf(dir).scripts.verify, /test:int|test:e2e/);
  });

  it("--only agents,cursor writes just the agent files", () => {
    const dir = basicRepo();
    applyPlan(makePlan({ target: dir, only: "agents,cursor" }));
    assert.ok(has(dir, "AGENTS.md") && has(dir, ".cursor/hooks.json"));
    assert.ok(!has(dir, "eslint.config.mjs") && !has(dir, "CLAUDE.md"));
    assert.equal(pkgOf(dir).scripts.verify, undefined);
  });

  it("a partial re-run with --force keeps every check in verify", () => {
    const dir = basicRepo();
    applyPlan(makePlan({ target: dir }));
    const before = pkgOf(dir).scripts;
    applyPlan(makePlan({ target: dir, only: "tests,dynamodb", force: true }));
    const after = pkgOf(dir).scripts;
    assert.equal(after.verify, before.verify);
    assert.equal(after["verify:fast"], before["verify:fast"]);
    assert.match(after.verify, /test:e2e/);
  });

  it("upgrades an old Vitest instead of leaving a clash npm refuses", () => {
    const dir = scratch({
      "package.json": { name: "demo", devDependencies: { vitest: "^3.2.4" } },
      "apps/web/x": "",
      "apps/api/x": "",
    });
    const plan = makePlan({ target: dir });
    const vitest = plan.devDependencies.find((d) => d.name === "vitest");
    assert.ok(vitest && vitest.upgradeFrom === "^3.2.4");
    assert.ok(plan.warnings.some((w) => /Upgrading vitest/.test(w)));
  });

  it("rejects unknown parts and missing requirements", () => {
    const dir = basicRepo();
    assert.throws(() => makePlan({ target: dir, only: "agents,nope" }), /Unknown --only part/);
    assert.throws(() => makePlan({ target: dir, skip: "tests" }), /"dynamodb" needs "tests"/);
  });
});

describe("other layouts", () => {
  it("uses pnpm when the lockfile says so", () => {
    const dir = scratch({ "package.json": { name: "p" }, "pnpm-lock.yaml": "", "apps/web/x": "", "apps/api/x": "" });
    applyPlan(makePlan({ target: dir }));
    const ci = read(dir, ".github/workflows/ci.yml");
    assert.match(ci, /pnpm\/action-setup/);
    assert.match(ci, /run: pnpm install --frozen-lockfile/);
    assert.match(ci, /cache: pnpm/);
    assert.match(pkgOf(dir).scripts["verify:fast"], /^pnpm run typecheck/);
    assert.match(read(dir, ".cursor/hooks/format.sh"), /pnpm exec prettier/);
  });

  it("finds frontend/ and server/ and writes rules for them", () => {
    const dir = scratch({ "package.json": { name: "f" }, "frontend/x": "", "server/x": "" });
    const plan = makePlan({ target: dir });
    assert.equal(plan.webDir, "frontend");
    assert.equal(plan.apiDir, "server");
    applyPlan(plan);
    assert.match(read(dir, ".cursor/rules/react.mdc"), /globs: "frontend\/\*\*\/\*\.\{ts,tsx\}"/);
    assert.match(read(dir, "server/tsconfig.json"), /"\.\.\/tsconfig\.base\.json"/);
    assert.equal(pkgOf(dir).scripts["lint:deps"], "depcruise frontend server --config .dependency-cruiser.cjs --output-type err-long");
  });

  it("sets up knip workspaces and dev scripts in an npm workspace", () => {
    const dir = scratch({
      "package.json": { name: "w", workspaces: ["apps/*", "packages/*"] },
      "apps/web/package.json": { name: "web", scripts: { dev: "vite" } },
      "apps/api/package.json": { name: "api", scripts: { dev: "tsx src/main.ts" } },
      "packages/shared/tsconfig.json": "{}",
    });
    applyPlan(makePlan({ target: dir }));
    const knip = JSON.parse(read(dir, "knip.json"));
    assert.ok(knip.workspaces["apps/api"] && knip.workspaces["packages/*"]);
    const { scripts } = pkgOf(dir);
    assert.equal(scripts["dev:api"], "npm run dev -w apps/api");
    assert.match(scripts.typecheck, /tsc -p packages\/shared/);
    assert.equal(scripts["lint:deps"], "depcruise apps packages --config .dependency-cruiser.cjs --output-type err-long");
  });
});

describe("applyConditions", () => {
  it("keeps or drops blocks, including nested and negated ones", () => {
    const text = ["a", "# @if x", "b", "// @if !y", "c", "// @endif", "# @endif", "d"].join("\n");
    assert.equal(applyConditions(text, new Set(["x"])), "a\nb\nc\nd");
    assert.equal(applyConditions(text, new Set(["x", "y"])), "a\nb\nd");
    assert.equal(applyConditions(text, new Set()), "a\nd");
  });
});
