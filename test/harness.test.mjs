// Tests for the parts that came from the harness-optimisation write-up and the checks-over-prose
// lessons: the guard, the stop-hook loop guard, `doctor` and the eval runner.
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { describe, it } from "node:test";
import { fileURLToPath } from "node:url";
import { doctor } from "../lib/doctor.mjs";
import { applyPlan, makePlan } from "../lib/install.mjs";

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const GUARD = path.join(ROOT, "template/scripts/guard.mjs");
const EVAL = path.join(ROOT, "template/scripts/agent-eval.mjs");
const GIT_ENV = { ...process.env, GIT_AUTHOR_NAME: "t", GIT_AUTHOR_EMAIL: "t@t", GIT_COMMITTER_NAME: "t", GIT_COMMITTER_EMAIL: "t@t" };

function repo(files) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "agent-ready-h-"));
  write(dir, files);
  run("git", ["init", "-q", "-b", "main"], dir);
  commit(dir, "base");
  return dir;
}
function write(dir, files) {
  for (const [rel, content] of Object.entries(files)) {
    const file = path.join(dir, rel);
    if (content === null) {
      fs.rmSync(file, { force: true });
      continue;
    }
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, typeof content === "string" ? content : JSON.stringify(content, null, 2));
  }
}
function run(cmd, args, cwd, opts = {}) {
  return spawnSync(cmd, args, { cwd, encoding: "utf8", env: GIT_ENV, ...opts });
}
function commit(dir, msg) {
  run("git", ["add", "-A"], dir);
  run("git", ["commit", "-qm", msg], dir);
}
const guard = (dir) => run("node", [GUARD], dir);

describe("guard", () => {
  const base = {
    "src/a.ts": "export const a = 1;\n",
    "src/a.test.ts": 'it("a", () => {\n  expect(a).toBe(1);\n  expect(a).toBeTruthy();\n});\n',
    "src/b.ts": "export const b = 1;\n",
    "src/b.test.ts": 'it("b", () => {\n  expect(b).toBe(1);\n});\n',
    "vitest.config.ts": "export default {\n  thresholds: {\n    lines: 80,\n    branches: 70,\n  },\n};\n",
    "eslint.config.mjs": 'export default [{\n  rules: {\n    "no-console": "error",\n  },\n}];\n',
    "tsconfig.json": '{\n  "compilerOptions": {\n    "strict": true\n  }\n}\n',
    "package.json": { scripts: { verify: "npm run lint && npm run test", test: "vitest run" } },
  };

  it("passes a branch that only changes code", () => {
    const dir = repo(base);
    run("git", ["checkout", "-qb", "feat"], dir);
    write(dir, { "src/a.ts": "export const a = 2;\n" });
    const res = guard(dir);
    assert.equal(res.status, 0, res.stdout);
    assert.match(res.stdout, /guard: passed/);
  });

  it("catches each way of weakening a check", () => {
    const dir = repo(base);
    run("git", ["checkout", "-qb", "feat"], dir);
    write(dir, {
      "src/a.test.ts": 'it.skip("a", () => {\n  expect(a).toBe(1);\n});\n',
      "src/b.test.ts": null,
      "vitest.config.ts": "export default {\n  thresholds: {\n    lines: 60,\n  },\n};\n",
      "eslint.config.mjs": 'export default [{\n  rules: {\n    "no-console": "off",\n  },\n}];\n',
      "tsconfig.json": '{\n  "compilerOptions": {\n    "strict": false\n  }\n}\n',
      "package.json": { scripts: { verify: "npm run test", test: "vitest run --passWithNoTests" } },
      "src/c.ts": "// eslint-disable-next-line no-console\nconsole.log(1);\n",
    });
    const res = guard(dir);
    assert.equal(res.status, 1, res.stdout);
    for (const msg of [
      /focused or skipped test/,
      /test file deleted, but src\/b\.ts is still there/,
      /"lines" lowered from 80 to 60/,
      /"branches" \(70\) removed/,
      /"no-console" switched off/,
      /"strict" set to false/,
      /"verify" no longer runs "lint"/,
      /--passWithNoTests/,
      /lint suppressed without a reason/,
      /1 fewer assertion/,
    ]) {
      assert.match(res.stdout, msg);
    }
  });

  it("accepts a reasoned suppression, a guard-ok line and a Guard-ok trailer", () => {
    const dir = repo(base);
    run("git", ["checkout", "-qb", "feat"], dir);
    write(dir, {
      "src/c.ts": "// eslint-disable-next-line no-console -- CLI output\nconsole.log(1);\n",
      "src/c.test.ts": 'it.todo("later"); // guard-ok: planned in the next PR\n',
    });
    assert.equal(guard(dir).status, 0);
    write(dir, { "src/b.test.ts": null });
    assert.equal(guard(dir).status, 1);
    commit(dir, "remove b test\n\nGuard-ok: b is covered by the e2e suite now");
    const res = guard(dir);
    assert.equal(res.status, 0, res.stdout);
    assert.match(res.stdout, /allowed by a Guard-ok commit trailer/);
  });

  it("catches removed restrictions, weaker architecture rules and workaround notes", () => {
    const restricted =
      'export default [{\n  rules: {\n    "no-restricted-imports": ["error", { paths: [\n' +
      '      { name: "moment", message: "Fix: use date-fns." },\n' +
      '      { name: "axios", message: "Fix: use the client." },\n    ] }],\n  },\n}];\n';
    const deps =
      'module.exports = { forbidden: [\n  { name: "no-circular", severity: "error" },\n' +
      '  { name: "web-not-to-api", severity: "error" },\n  { name: "no-orphans", severity: "warn" },\n] };\n';
    const dir = repo({ ...base, "eslint.config.mjs": restricted, ".dependency-cruiser.cjs": deps });
    run("git", ["checkout", "-qb", "feat"], dir);
    write(dir, {
      // Reworded messages keep their restriction; dropping axios is caught.
      "eslint.config.mjs": restricted
        .replace('"Fix: use date-fns."', '"moment is not used. Fix: use date-fns."')
        .replace('      { name: "axios", message: "Fix: use the client." },\n', ""),
      ".dependency-cruiser.cjs": deps
        .replace('  { name: "web-not-to-api", severity: "error" },\n', "")
        .replace('{ name: "no-circular", severity: "error" }', '{ name: "no-circular", severity: "warn" }'),
      "src/a.ts":
        "export const a = 2; // HACK: wait for the render\n" +
        "// workaround until the API is fixed\n" +
        "// TODO tidy this\n" +
        "// TODO #42 split this file\n" +
        'export const u = "https://example.com/workaround";\n',
    });
    const res = guard(dir);
    assert.equal(res.status, 1, res.stdout);
    assert.match(res.stdout, /lint restriction name "axios" removed/);
    assert.doesNotMatch(res.stdout, /"moment" removed/);
    assert.match(res.stdout, /architecture rule "web-not-to-api" removed/);
    assert.match(res.stdout, /2 architecture rule\(s\) no longer at "error"/);
    assert.match(res.stdout, /src\/a\.ts:1 +comment marks a workaround/);
    assert.match(res.stdout, /src\/a\.ts:2 +comment marks a workaround/);
    assert.match(res.stdout, /src\/a\.ts:3 +TODO without an issue/);
    assert.doesNotMatch(res.stdout, /src\/a\.ts:[45] /);
  });

  it("catches a plugin rule taken out of the ESLint config", () => {
    const rules = '    "react-kit/no-in-place-sort": "error",\n    "react-kit/no-number-condition": "error",\n';
    const config = `export default [{\n  rules: {\n${rules}  },\n}];\n`;
    const dir = repo({ ...base, "eslint.config.mjs": config });
    run("git", ["checkout", "-qb", "feat"], dir);
    write(dir, { "eslint.config.mjs": config.replace('    "react-kit/no-in-place-sort": "error",\n', "") });
    const res = guard(dir);
    assert.equal(res.status, 1, res.stdout);
    assert.match(res.stdout, /lint rule "react-kit\/no-in-place-sort" removed/);
    assert.doesNotMatch(res.stdout, /no-number-condition/);
  });

  describe("whole-file checks", () => {
    const eslint =
      'import js from "@eslint/js";\nexport default [\n  globalIgnores(["**/dist/**"]),\n  tseslint.configs.strictTypeChecked,\n' +
      '  { rules: {\n    "no-console": "error",\n    complexity: ["error", 15],\n  } },\n];\n';
    const files = {
      "src/a.ts": "export const a = 1;\n",
      "src/a.test.ts": 'it("a", () => {});\n',
      "eslint.config.mjs": eslint,
      "vitest.config.ts": 'export default { exclude: ["**/dist/**"], thresholds: {\n  lines: 80,\n} };\n',
      "tsconfig.base.json": '{\n  // strict\n  "compilerOptions": {\n    "strict": true,\n    "noUncheckedIndexedAccess": true,\n  }\n}\n',
      "tsconfig.json": { extends: "./tsconfig.base.json", include: ["src"] },
      "package.json": {
        scripts: { verify: "npm run lint && npm run typecheck", lint: "eslint . --max-warnings=0", typecheck: "tsc -p a && tsc -p b", guard: "node scripts/guard.mjs" },
      },
      "scripts/guard.mjs": "// the guard\n",
      "eslint/react-rules.mjs": "// the rules\n",
      ".claude/settings.json": '{"hooks":{"Stop":".claude/hooks/verify-on-stop.sh"}}',
      ".github/workflows/ci.yml": "steps:\n  - run: npm run lint\n  - run: npm run typecheck\n",
    };
    const change = (edits, msg) => {
      const dir = repo(files);
      run("git", ["checkout", "-qb", "feat"], dir);
      write(dir, edits);
      if (msg) commit(dir, msg);
      return { dir, ...guard(dir) };
    };
    const pkg = (edit) => ({ "package.json": { scripts: { ...files["package.json"].scripts, ...edit } } });

    const caught = {
      "a strict flag deleted": [{ "tsconfig.base.json": files["tsconfig.base.json"].replace('    "strict": true,\n', "") }, /flag "strict" removed/],
      "a strict flag commented out": [{ "tsconfig.base.json": files["tsconfig.base.json"].replace('"noUnchecked', '// "noUnchecked') }, /"noUncheckedIndexedAccess" removed/],
      "a tsconfig cut off from the strict base": [{ "tsconfig.json": { include: ["src"] } }, /tsconfig\.json +TypeScript flag "strict" removed/],
      "source excluded from type checking": [{ "tsconfig.json": { ...files["tsconfig.json"], exclude: ["src/a.ts"] } }, /"src\/a\.ts" excluded from type checking/],
      "source no longer included": [{ "tsconfig.json": { extends: "./tsconfig.base.json", include: ["test"] } }, /"src" no longer included/],
      "a lint rule deleted": [{ "eslint.config.mjs": eslint.replace('    complexity: ["error", 15],\n', "") }, /lint rule "complexity" removed/],
      "a lint rule commented out": [{ "eslint.config.mjs": eslint.replace('"no-console"', '// "no-console"') }, /lint rule "no-console" removed/],
      "a preset removed": [{ "eslint.config.mjs": eslint.replace("  tseslint.configs.strictTypeChecked,\n", "") }, /preset "strictTypeChecked" removed/],
      "code ignored by ESLint": [{ "eslint.config.mjs": eslint.replace('["**/dist/**"', '["apps/**", "**/dist/**"') }, /"apps\/\*\*" ignored by ESLint/],
      "a lint config deleted": [{ "eslint.config.mjs": null }, /eslint\.config\.mjs +config for a check deleted/],
      "a threshold commented out": [{ "vitest.config.ts": files["vitest.config.ts"].replace("  lines", "  // lines") }, /"lines" \(80\) removed/],
      "tests excluded": [{ "vitest.config.ts": files["vitest.config.ts"].replace('["**/dist/**"', '["src/a.test.ts"') }, /"src\/a\.test\.ts" excluded/],
      "a test renamed out of the run": [{ "src/a.test.ts": null, "src/a.test.ts.txt": files["src/a.test.ts"] }, /test file deleted/],
      "a check script removed": [pkg({ lint: undefined }), /check script "lint" removed/],
      "a check script made a no-op": [pkg({ lint: "echo ok" }), /"lint" no longer checks anything/],
      "a check script narrowed": [pkg({ typecheck: "tsc -p a" }), /"typecheck" no longer has -p b/],
      "warnings let through": [pkg({ lint: "eslint ." }), /no longer has --max-warnings=0/],
      "a check dropped from CI": [{ ".github/workflows/ci.yml": "steps:\n  - run: npm run typecheck\n" }, /CI no longer runs "lint"/],
      "a CI step allowed to fail": [{ ".github/workflows/ci.yml": `${files[".github/workflows/ci.yml"]}    continue-on-error: true\n` }, /continue-on-error added/],
      "the guard rewritten": [{ "scripts/guard.mjs": 'console.log("guard: passed.");\n' }, /guard\.mjs +part of the enforcement changed/],
      "the React lint rules rewritten": [{ "eslint/react-rules.mjs": "export default { rules: {} };\n" }, /react-rules\.mjs +part of the enforcement changed/],
      "the React lint rules deleted": [{ "eslint/react-rules.mjs": null }, /react-rules\.mjs/],
      "the stop hook unhooked": [{ ".claude/settings.json": "{}" }, /verify-on-stop hook is no longer wired up/],
    };
    for (const [name, [edits, message]] of Object.entries(caught)) {
      it(`catches ${name}, committed or not`, () => {
        for (const msg of [undefined, "weaken"]) {
          const res = change(edits, msg);
          assert.equal(res.status, 1, res.stdout + res.stderr);
          assert.match(res.stdout, message);
        }
      });
    }

    const fine = {
      "a stronger preset and a new rule": { "eslint.config.mjs": eslint.replace('    "no-console"', '    "no-var": "error",\n    "no-console"') },
      "build output ignored": { "eslint.config.mjs": eslint.replace('["**/dist/**"', '["coverage/**", "**/dist/**"') },
      "a flag moved to the base it extends": {
        "tsconfig.base.json": files["tsconfig.base.json"].replace('"strict": true,', '"strict": true, "noImplicitReturns": true,'),
      },
      "a step moved into a script verify still runs": pkg({ verify: "npm run fast && npm run typecheck", fast: "npm run lint" }),
      "a CI step moved to another workflow": {
        ".github/workflows/ci.yml": "steps:\n  - run: npm run typecheck\n",
        ".github/workflows/lint.yml": "steps:\n  - run: npm run lint\n",
      },
      "lint rules of your own changed": { "eslint/our-rules.mjs": "// ours\n" },
      "a config renamed to another extension": { "eslint.config.mjs": null, "eslint.config.ts": eslint },
    };
    for (const [name, edits] of Object.entries(fine)) {
      it(`accepts ${name}`, () => {
        const res = change(edits, "fine");
        assert.equal(res.status, 0, res.stdout + res.stderr);
      });
    }

    it("lets exceptions pass locally, and in CI only once a human approves", () => {
      const line = change({ "src/b.test.ts": 'it.skip("b", () => {}); // guard-ok: flaky\n' });
      const trailer = change({ "src/a.test.ts": null }, "drop test\n\nGuard-ok: covered by e2e");
      const removed = change({
        "eslint.config.mjs": eslint.replace('    "no-console": "error",', "    // guard-ok: no-console is noise in this CLI"),
      });
      for (const { dir, status, stdout } of [line, trailer, removed]) {
        assert.equal(status, 0, stdout);
        assert.match(stdout, /guard-approved/);
        const ci = (approval) => run("node", [GUARD], dir, { env: { ...GIT_ENV, GUARD_APPROVAL: approval } });
        assert.equal(ci("required").status, 1);
        assert.match(ci("required").stdout, /exceptions need a human/);
        assert.equal(ci("given").status, 0);
      }
      // Approval covers exceptions, not problems nobody declared.
      const { dir } = change({ "src/a.test.ts": null });
      assert.equal(run("node", [GUARD], dir, { env: { ...GIT_ENV, GUARD_APPROVAL: "given" } }).status, 1);
    });
  });

  it("skips quietly when there is nothing to compare with", () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "agent-ready-h-"));
    const res = guard(dir);
    assert.equal(res.status, 0);
    assert.match(res.stdout, /skipped/);
  });
});

const installed = (options = {}) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "agent-ready-h-"));
  write(dir, { "package.json": { name: "demo" }, "apps/web/x": "", "apps/api/x": "" });
  applyPlan(makePlan({ target: dir, ...options }));
  return dir;
};

describe("install wiring", () => {
  it("puts the guard in verify:fast and installs the evals part", () => {
    const dir = installed();
    const { scripts } = JSON.parse(fs.readFileSync(path.join(dir, "package.json"), "utf8"));
    assert.match(scripts["verify:fast"], /npm run guard$/);
    assert.equal(scripts.guard, "node scripts/guard.mjs");
    for (const f of ["scripts/guard.mjs", "scripts/agent-eval.mjs", "evals/tasks.json", ".agents/skills/eval-setup/SKILL.md"]) {
      assert.ok(fs.existsSync(path.join(dir, f)), f);
    }
    assert.equal(JSON.parse(fs.readFileSync(path.join(dir, "evals/tasks.json"), "utf8")).verify, "npm run verify");
    assert.match(fs.readFileSync(path.join(dir, ".gitignore"), "utf8"), /^evals\/runs\/$/m);
  });
});

describe("doctor", () => {
  it("finds nothing wrong with a fresh install", () => {
    const { errors } = doctor(installed());
    assert.deepEqual(errors, []);
  });

  it("finds broken wiring", () => {
    const dir = installed();
    const pkgPath = path.join(dir, "package.json");
    const pkg = JSON.parse(fs.readFileSync(pkgPath, "utf8"));
    pkg.scripts.verify = "npm run verify:fast";
    delete pkg.scripts["blast-radius"];
    fs.writeFileSync(pkgPath, JSON.stringify(pkg));
    fs.chmodSync(path.join(dir, ".claude/hooks/verify-on-stop.sh"), 0o644);
    fs.writeFileSync(path.join(dir, "CLAUDE.md"), "# Claude\n");
    const skill = path.join(dir, ".agents/skills/retro/SKILL.md");
    fs.writeFileSync(skill, fs.readFileSync(skill, "utf8").replace("name: retro", "name: retrospective"));
    const { errors } = doctor(dir);
    const all = errors.join("\n");
    assert.match(all, /"verify" doesn't run "test:int"/);
    assert.match(all, /AGENTS\.md runs "blast-radius"/);
    if (process.platform !== "win32") assert.match(all, /verify-on-stop\.sh isn't executable/);
    assert.match(all, /CLAUDE\.md doesn't import @AGENTS\.md/);
    assert.match(all, /"name" should be "retro"/);
  });

  it("exits 1 from the CLI when something is broken", () => {
    const dir = installed();
    fs.writeFileSync(path.join(dir, "CLAUDE.md"), "# Claude\n");
    const res = run("node", [path.join(ROOT, "bin/cli.mjs"), "doctor", dir], ROOT);
    assert.equal(res.status, 1);
    assert.match(res.stdout, /1 problem/);
  });
});

describe("verify-on-stop hook", { skip: process.platform === "win32" }, () => {
  it("notices the same errors twice, and warns when it gives up", () => {
    const dir = installed({ only: "claude" });
    write(dir, { "package.json": { name: "demo", scripts: { "verify:fast": "echo 'src/a.ts: 1 error (12ms)' && exit 1" } } });
    run("git", ["init", "-q", "-b", "main"], dir);
    commit(dir, "base");
    write(dir, { "src/a.ts": "export const a: number = 'x';\n" });
    const session = `t${Date.now()}`;
    const hook = () => {
      const res = run("bash", [".claude/hooks/verify-on-stop.sh"], dir, {
        input: JSON.stringify({ session_id: session }),
        env: { ...GIT_ENV, CLAUDE_PROJECT_DIR: dir },
      });
      return JSON.parse(res.stdout || "{}");
    };
    const first = hook();
    assert.equal(first.decision, "block");
    assert.doesNotMatch(first.reason, /same errors/);
    assert.match(hook().reason, /same errors as last time/);
    hook();
    const last = hook();
    assert.equal(last.decision, undefined);
    assert.match(last.systemMessage, /still fails after 3 attempts/);
  });
});

describe("stop hooks and committed work", { skip: process.platform === "win32" }, () => {
  const setup = () => {
    const dir = installed({ only: "claude,cursor" });
    // Fails while src/bad.ts exists, and counts its runs outside the repo's tracked files.
    const check = 'node -e \'const fs=require("fs");fs.appendFileSync(".git/runs","x");process.exit(fs.existsSync("src/bad.ts")?1:0)\'';
    write(dir, { "package.json": { name: "demo", scripts: { "verify:fast": check } } });
    run("git", ["init", "-q", "-b", "main"], dir);
    commit(dir, "base");
    run("git", ["checkout", "-qb", "feat"], dir);
    let n = 0;
    return {
      dir,
      runs: () => (fs.existsSync(path.join(dir, ".git/runs")) ? fs.readFileSync(path.join(dir, ".git/runs"), "utf8").length : 0),
      claude: () =>
        run("bash", [".claude/hooks/verify-on-stop.sh"], dir, {
          input: JSON.stringify({ session_id: `c${process.pid}${Date.now()}${n++}` }),
          env: { ...GIT_ENV, CLAUDE_PROJECT_DIR: dir },
        }).stdout,
      cursor: () =>
        run("bash", [".cursor/hooks/verify-on-stop.sh"], dir, {
          input: JSON.stringify({ status: "completed", conversation_id: `u${process.pid}${Date.now()}${n++}` }),
        }).stdout,
    };
  };

  it("check work that was committed", () => {
    const { dir, claude, cursor } = setup();
    write(dir, { "src/bad.ts": "x\n" });
    commit(dir, "feat: broken");
    assert.match(claude(), /"decision":"block"/);
    assert.match(cursor(), /followup_message/);
  });

  it("skip an unchanged branch, and code that already passed even once committed", () => {
    const { dir, claude, cursor, runs } = setup();
    assert.equal(claude(), "");
    assert.equal(cursor().trim(), "{}");
    assert.equal(runs(), 0, "nothing changed");
    write(dir, { "src/good.ts": "x\n" });
    claude();
    commit(dir, "feat: good");
    claude();
    cursor();
    assert.equal(runs(), 1, "same content is checked once");
    write(dir, { "src/bad.ts": "x\n" });
    assert.match(claude(), /block/);
    assert.match(claude(), /block/, "a failure is never remembered as a pass");
  });

  it("see an edit that kept its size and time", () => {
    const { dir, claude, runs } = setup();
    const file = path.join(dir, "src/a.ts");
    const old = new Date("2026-01-01T00:00:00Z");
    run("git", ["config", "core.trustctime", "false"], dir);
    write(dir, { "src/a.ts": "1\n" });
    fs.utimesSync(file, old, old);
    commit(dir, "one");
    claude();
    write(dir, { "src/a.ts": "2\n" });
    fs.utimesSync(file, old, old);
    claude();
    assert.equal(runs(), 2);
  });
  it("check commits made straight on main when there is no remote", () => {
    const { dir, claude } = setup();
    run("git", ["checkout", "-q", "main"], dir);
    write(dir, { "src/bad.ts": "x\n" });
    commit(dir, "broken");
    assert.match(claude(), /block/);
  });

  it("leave the index and the object store alone", () => {
    const { dir, claude } = setup();
    write(dir, { "src/good.ts": "x\n" });
    const objects = () => run("git", ["count-objects"], dir).stdout;
    const before = objects();
    claude();
    assert.equal(run("git", ["status", "--porcelain"], dir).stdout, "?? src/\n");
    assert.equal(objects(), before);
  });

  it("tell the human, not the agent, when there is no verify:fast", () => {
    const { dir, claude, cursor } = setup();
    write(dir, { "package.json": { name: "demo" }, "src/a.ts": "x\n" });
    assert.match(JSON.parse(claude()).systemMessage, /no verify:fast script/);
    assert.equal(cursor().trim(), "{}");
  });
});

describe("agent-eval", () => {
  function evalRepo() {
    const dir = repo({
      "AGENTS.md": "# old brief\n",
      "src/sum.ts": "export const sum = (a: number, b: number) => a - b;\n",
      "evals/tasks.json": {
        verify: "true",
        install: "true",
        runDir: ".evals-wt",
        trials: 1,
        minDelta: 10,
        tasks: [{ id: "fix-sum", split: "dev", base: "HEAD", prompt: "sum subtracts", check: "node check.mjs", scope: ["src/**"] }],
      },
      "evals/checks/fix-sum/check.mjs": 'import fs from "node:fs";\nif (!fs.readFileSync("src/sum.ts", "utf8").includes("a + b")) process.exit(1);\n',
      ".gitignore": ".evals-wt/\nevals/runs/\n",
    });
    const pinned = run("git", ["rev-parse", "HEAD"], dir).stdout.trim();
    const tasks = JSON.parse(fs.readFileSync(path.join(dir, "evals/tasks.json"), "utf8"));
    tasks.tasks[0].base = pinned;
    write(dir, { "evals/tasks.json": tasks, "AGENTS.md": "# new brief\n" });
    commit(dir, "new brief");
    return dir;
  }
  const evalCmd = (dir, ...args) => run("node", [EVAL, ...args], dir);
  const runDir = (dir, name) => JSON.parse(fs.readFileSync(path.join(dir, `evals/runs/${name}.json`), "utf8")).dir;

  it("prepares a run without the hidden checks, then scores it", () => {
    const dir = evalRepo();
    const prep = evalCmd(dir, "prepare", "fix-sum", "--label", "current", "--trial", "1", "--no-install");
    assert.equal(prep.status, 0, prep.stderr);
    const wt = runDir(dir, "fix-sum__current__t1");
    assert.ok(!fs.existsSync(path.join(wt, "evals")), "checks must be hidden from the agent");
    assert.equal(fs.readFileSync(path.join(wt, "AGENTS.md"), "utf8"), "# new brief\n", "current setup applied");
    write(wt, { "src/sum.ts": "export const sum = (a: number, b: number) => a + b;\n", "README.md": "x\n" });
    const scored = evalCmd(dir, "score", "fix-sum", "--label", "current", "--trial", "1", "--minutes", "4");
    assert.equal(scored.status, 0, scored.stderr);
    const result = JSON.parse(fs.readFileSync(path.join(dir, "evals/results.jsonl"), "utf8").trim());
    assert.equal(result.solved, true);
    assert.equal(result.outcome, "solved");
    assert.deepEqual(result.outOfScope, ["README.md"]);
    assert.ok(!fs.existsSync(path.join(wt, "check.mjs")), "check removed after scoring");
  });

  it("leaves the agent no way back to the checks or the solution through git or the environment", () => {
    const dir = evalRepo();
    write(dir, { "src/sum.ts": "export const sum = (a: number, b: number) => a + b; // solution\n", ".agents/skills/new/SKILL.md": "new\n" });
    commit(dir, "the real fix");
    const solution = run("git", ["rev-parse", "HEAD"], dir).stdout.trim();
    const agent = path.join(dir, "..", `agent-${path.basename(dir)}.mjs`);
    fs.writeFileSync(agent, 'import fs from "node:fs"; fs.writeFileSync("seen.json", JSON.stringify(process.env));\n');
    const res = run("node", [EVAL, "prepare", "fix-sum", "--label", "candidate", "--no-install", "--agent", `node ${fs.realpathSync(agent)}`], dir, {
      env: { ...GIT_ENV, INIT_CWD: fs.realpathSync(dir), PATH: `${fs.realpathSync(dir)}/node_modules/.bin:${process.env.PATH}` },
    });
    assert.equal(res.status, 0, res.stderr);
    const wt = runDir(dir, "fix-sum__candidate__t1");
    const inRun = (...args) => run("git", args, wt);
    assert.equal(inRun("rev-list", "--all", "--count").stdout.trim(), "1");
    assert.equal(inRun("remote").stdout, "");
    assert.notEqual(inRun("cat-file", "-e", solution).status, 0, "the solution must not be reachable");
    assert.notEqual(inRun("show", "main:evals/checks/fix-sum/check.mjs").status, 0);
    assert.doesNotMatch(inRun("log", "--format=%an %s", "main").stdout + wt.split(".evals-wt")[1], /eval|candidate|fix-sum/);
    assert.doesNotMatch(fs.readFileSync(path.join(wt, "seen.json"), "utf8"), new RegExp(`${path.basename(dir)}/node_modules|INIT_CWD`));
    assert.match(fs.readFileSync(path.join(wt, "src/sum.ts"), "utf8"), /a - b/);
    assert.ok(fs.existsSync(path.join(wt, ".agents/skills/new/SKILL.md")), "candidate setup applied");
  });

  it("tests exactly the setup it was given, without leftovers from the task's base", () => {
    const dir = evalRepo();
    write(dir, { ".agents/skills/old/SKILL.md": "old\n", "bin/x.sh": "#!/bin/sh\n" });
    fs.chmodSync(path.join(dir, "bin/x.sh"), 0o755);
    commit(dir, "old skill");
    const tasks = JSON.parse(fs.readFileSync(path.join(dir, "evals/tasks.json"), "utf8"));
    tasks.tasks[0].base = run("git", ["rev-parse", "HEAD"], dir).stdout.trim();
    write(dir, { "evals/tasks.json": tasks, ".agents/skills/old/SKILL.md": null, ".agents/skills/new/SKILL.md": "new\n" });
    commit(dir, "replace the skill");
    assert.equal(evalCmd(dir, "prepare", "fix-sum", "--label", "x", "--no-install").status, 0);
    const wt = runDir(dir, "fix-sum__x__t1");
    assert.ok(!fs.existsSync(path.join(wt, ".agents/skills/old/SKILL.md")));
    assert.ok(fs.existsSync(path.join(wt, ".agents/skills/new/SKILL.md")));
    if (process.platform !== "win32") assert.ok(fs.statSync(path.join(wt, "bin/x.sh")).mode & 0o100);
    assert.match(evalCmd(dir, "prepare", "fix-sum", "--label", "x", "--no-install").stderr, /already prepared/);
  });

  it("runs a setup with no agent files, and scores an untouched run as no-change", () => {
    const dir = evalRepo();
    assert.equal(evalCmd(dir, "prepare", "fix-sum", "--label", "none", "--setup", "none", "--no-install").status, 0);
    assert.ok(!fs.existsSync(path.join(runDir(dir, "fix-sum__none__t1"), "AGENTS.md")));
    evalCmd(dir, "score", "fix-sum", "--label", "none", "--trial", "1");
    const result = JSON.parse(fs.readFileSync(path.join(dir, "evals/results.jsonl"), "utf8").trim());
    assert.equal(result.outcome, "no-change");
  });

  it("compares two setups and only says keep above the bar and the noise", () => {
    const dir = evalRepo();
    const line = (label, trial, task, solved) =>
      JSON.stringify({ task, split: "dev", label, trial, solved, outcome: solved ? "solved" : "wrong", guard: true, outOfScope: [], minutes: 5, tokens: null });
    const rows = [];
    for (const trial of [1, 2, 3]) {
      for (const task of ["t1", "t2", "t3", "t4", "t5"]) {
        rows.push(line("a", trial, task, task === "t1"));
        rows.push(line("b", trial, task, ["t1", "t2", "t3"].includes(task)));
        rows.push(line("c", trial, task, task === "t1" || (task === "t2" && trial === 1)));
      }
    }
    fs.writeFileSync(path.join(dir, "evals/results.jsonl"), `${rows.join("\n")}\n`);
    const better = evalCmd(dir, "compare", "--a", "a", "--b", "b");
    assert.match(better.stdout, /Keep: \+40\.0 points/);
    assert.match(better.stdout, /\| t2 \| 000 \| 111 \|/);
    const unclear = evalCmd(dir, "compare", "--a", "a", "--b", "c");
    assert.match(unclear.stdout, /No clear difference/);
  });
});
