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

describe("agent-eval", () => {
  function evalRepo() {
    const dir = repo({
      "AGENTS.md": "# old brief\n",
      "src/sum.ts": "export const sum = (a: number, b: number) => a - b;\n",
      "evals/tasks.json": {
        verify: "true",
        install: "true",
        worktrees: ".evals-wt",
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

  it("prepares a run without the hidden checks, then scores it", () => {
    const dir = evalRepo();
    const prep = evalCmd(dir, "prepare", "fix-sum", "--label", "current", "--trial", "1", "--no-install");
    assert.equal(prep.status, 0, prep.stderr);
    const wt = path.join(dir, ".evals-wt", "fix-sum__current__t1");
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

  it("runs a setup with no agent files, and scores an untouched run as no-change", () => {
    const dir = evalRepo();
    assert.equal(evalCmd(dir, "prepare", "fix-sum", "--label", "none", "--setup", "none", "--no-install").status, 0);
    assert.ok(!fs.existsSync(path.join(dir, ".evals-wt/fix-sum__none__t1/AGENTS.md")));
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
