// The software factory: the whole line with fake agents and a fake gh, so no key, no network.
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import http from "node:http";
import net from "node:net";
import os from "node:os";
import path from "node:path";
import { describe, it } from "node:test";
import tls from "node:tls";
import { fileURLToPath } from "node:url";
import { doctor } from "../lib/doctor.mjs";
import { createProxy, parseHosts } from "../template/factory/proxy.mjs";
import { applyConditions, applyPlan, makePlan } from "../lib/install.mjs";

const ID = { GIT_AUTHOR_NAME: "t", GIT_AUTHOR_EMAIL: "t@t", GIT_COMMITTER_NAME: "t", GIT_COMMITTER_EMAIL: "t@t" };
const TEMPLATE = path.join(path.dirname(fileURLToPath(import.meta.url)), "../template");
const tmp = () => fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "agent-ready-f-")));
const read = (dir, rel) => fs.readFileSync(path.join(dir, rel), "utf8");
const json = (dir, rel) => JSON.parse(read(dir, rel));

function write(dir, files) {
  for (const [rel, content] of Object.entries(files)) {
    fs.mkdirSync(path.dirname(path.join(dir, rel)), { recursive: true });
    fs.writeFileSync(path.join(dir, rel), typeof content === "string" ? content : JSON.stringify(content, null, 2));
  }
}
const run = (cmd, args, cwd, env = {}, input) => spawnSync(cmd, args, { cwd, encoding: "utf8", input, env: { ...process.env, ...ID, ...env } });

const SPEC = `# Double a number

### Problem

People need to double a number, and there is no function for it.

### Acceptance criteria

- Given 2, when doubled, then 4. Proof: src/double.test.ts, case "doubles"
- Given text, when doubled, then it throws.
  Proof: src/double.test.ts, case "rejects text"

### Scope

- src/double*

### Size

Small: one obvious change
`;

// A builder and a reviewer that follow a script: one step per call.
const FAKE = `
import fs from "node:fs";
const [role] = process.argv.slice(2);
const prompt = fs.readFileSync(0, "utf8");
const plan = JSON.parse(fs.readFileSync(process.env.FAKE_PLAN, "utf8"));
const log = process.env.FAKE_PLAN + ".log";
const calls = fs.existsSync(log) ? fs.readFileSync(log, "utf8").trim().split("\\n").filter((l) => JSON.parse(l).role === role).length : 0;
fs.appendFileSync(log, JSON.stringify({
  role, prompt: prompt.slice(0, 60), feedback: fs.readFileSync(".factory/feedback.md", "utf8"),
  env: Object.keys(process.env).filter((k) => /KEY|TOKEN|GITHUB/.test(k)),
}) + "\\n");
const step = plan[role][Math.min(calls, plan[role].length - 1)];
if (role === "review") { console.log(step); process.exit(0); }
for (const [file, text] of Object.entries(step.files ?? {})) {
  fs.mkdirSync(file.split("/").slice(0, -1).join("/") || ".", { recursive: true });
  if (text === null) fs.rmSync(file); else fs.writeFileSync(file, text);
}
if (step.link) fs.symlinkSync("/etc/passwd", step.link);
process.exit(step.exit ?? 0);
`;
const GOOD = { "src/double.ts": "export const double = (n: number) => n * 2;\n", "src/double.test.ts": 'it("doubles", () => { expect(double(2)).toBe(4); });\n' };
const PASS = '{"verdict":"pass","findings":[]}';

function factoryRepo(plan = {}, edit = (c) => c) {
  const outer = tmp();
  const dir = path.join(outer, "app");
  write(dir, {
    // The check fails while src/broken exists, and records which keys it could see.
    "package.json": { name: "app", scripts: { "verify:fast": "node check.mjs" } },
    "check.mjs": 'import fs from "node:fs";\nif (process.env.FAKE_SEEN) fs.appendFileSync(process.env.FAKE_SEEN, Object.keys(process.env).filter((k) => /API_KEY|TOKEN/.test(k)).join() + "\\n");\nif (fs.existsSync("src/broken.ts") || fs.existsSync("src/double.broken.ts")) { console.log("x broken"); process.exit(1); }\n',
    "src/a.ts": "export const a = 1;\n",
    ".gitignore": ".factory/\n",
    "docs/task.md": SPEC,
  });
  for (const f of ["scripts/factory.mjs", "scripts/guard.mjs", "factory/build.md", "factory/review.md"]) write(dir, { [f]: read(TEMPLATE, f) });
  const agent = path.join(outer, "agent.mjs");
  write(outer, { "agent.mjs": FAKE, "plan.json": { build: [{ files: GOOD }], review: [PASS], ...plan } });
  const config = JSON.parse(applyConditions(read(TEMPLATE, "factory/config.json"), new Set()).replaceAll("__RUN__", "npm run").replaceAll("__INSTALL_CI__", ""));
  config.agent = "fake";
  config.agents.fake = { secret: "FAKE_API_KEY", build: ["node", agent, "build"], review: ["node", agent, "review"] };
  write(dir, { "factory/config.json": edit(config) });
  run("git", ["init", "-q", "-b", "main"], dir);
  run("git", ["add", "-A"], dir);
  run("git", ["commit", "-qm", "base"], dir);
  const env = { FAKE_PLAN: path.join(outer, "plan.json"), FAKE_SEEN: path.join(outer, "seen"), FAKE_API_KEY: "k", ANTHROPIC_API_KEY: "other", GH_TOKEN: "gh" };
  return {
    dir,
    outer,
    env,
    factory: (...args) => run("node", ["scripts/factory.mjs", ...args], dir, env),
    work: path.join(outer, "app-factory/double-a-number"),
    calls: () => read(outer, "plan.json.log").trim().split("\n").map((l) => JSON.parse(l)),
  };
}

describe("factory: is the task ready?", () => {
  const check = (text) => {
    const { dir, factory } = factoryRepo();
    write(dir, { "t.md": text });
    return factory("check-spec", "t.md");
  };
  it("accepts a clear task, as a file or an issue form", () => {
    assert.equal(check(SPEC).status, 0, check(SPEC).stdout);
    assert.equal(check(SPEC.replace("- src/double*", "src/double.ts\nsrc/double.test.ts")).status, 0);
  });
  const bad = {
    "a criterion with no proof": [SPEC.replace(' Proof: src/double.test.ts, case "doubles"', ""), /names no proof: "Given 2/],
    "no scope": [SPEC.replace("- src/double*", "_No response_"), /\*\*Scope\*\* is empty/],
    "a scope of everything": [SPEC.replace("- src/double*", "- **"), /too broad/],
    "a scope that starts with a wildcard": [SPEC.replace("- src/double*", "- */src/**"), /too broad/],
    "a scope that climbs out": [SPEC.replace("- src/double*", "- src/../.github/x"), /plain path/],
    "a medium task with no plan": [SPEC.replace("Small: one obvious change", "Medium"), /needs a \*\*Plan\*\*/],
    "a large task": [SPEC.replace("Small: one obvious change", "Large"), /Split anything larger/],
    "an empty body": ["# T\n", /Problem.*missing/],
  };
  for (const [name, [text, message]] of Object.entries(bad)) {
    it(`refuses ${name}`, () => {
      const res = check(text);
      assert.equal(res.status, 1, res.stdout);
      assert.match(res.stdout, message);
    });
  }
});

describe("factory: the gate", () => {
  const gate = (files, { spec = SPEC, args = [], setup } = {}) => {
    const { dir, factory } = factoryRepo();
    write(dir, { ".factory/spec.md": spec, ...files });
    setup?.(dir);
    return factory("gate", "--spec", ".factory/spec.md", ...args);
  };
  it("passes work inside the scope, with a line a script can read", () => {
    const res = gate(GOOD);
    assert.equal(res.status, 0, res.stdout + res.stderr);
    assert.match(res.stdout, /^FACTORY_GATE level=full status=PASS files=2 lines=2 base=\w{7}$/m);
  });
  const rejected = {
    "files outside the scope": [{ ...GOOD, "src/a.ts": "export const a = 2;\n" }, /src\/a\.ts: outside the task's Scope/],
    "its own rules": [{ ...GOOD, "factory/build.md": "x\n" }, /factory\/build\.md: the factory may never change/],
    "a workflow": [{ ...GOOD, ".github/workflows/x.yml": "x\n" }, /may never change/],
    "a nested agent file": [{ ...GOOD, "src/double/AGENTS.md": "x\n" }, /may never change/],
    "a dependency nobody approved": [{ ...GOOD, "package.json": '{"scripts":{"verify:fast":"true"}}' }, /package\.json: needs a person's yes/],
    "code without a test": [{ "src/double.ts": GOOD["src/double.ts"] }, /no test did/],
    "nothing done": [{}, /nothing changed/],
    "too much": [{ ...GOOD, "src/double.data.ts": "x\n".repeat(700) }, /702 lines changed, the limit is 600/],
    "a failing check": [{ ...GOOD, "src/double.broken.ts": "x\n" }, /x broken/],
    "a weakened check, even if declared": [{ ...GOOD, "src/double.b.test.ts": 'it.skip("x", () => {}); // guard-ok: trust me\n' }, /exceptions need a human/],
  };
  for (const [name, [files, message]] of Object.entries(rejected)) {
    it(`rejects ${name}`, () => {
      const res = gate(files);
      assert.equal(res.status, 1, res.stdout + res.stderr);
      assert.match(res.stdout, message);
      assert.match(res.stdout, /status=FAIL/);
    });
  }
  it("doesn't let a wide scope reach protected files, and lets an exact path reach a config", () => {
    const wide = gate({ ...GOOD, "scripts/guard.mjs": "x\n" }, { spec: SPEC.replace("- src/double*", "- src/**\n- scripts/**") });
    assert.match(wide.stdout, /scripts\/guard\.mjs: the factory may never change/);
    const files = { ...GOOD, "tsconfig.json": "{}\n" };
    assert.match(gate(files, { spec: SPEC.replace("- src/double*", "- src/**\n- tsconfig*") }).stdout, /needs a person's yes/);
    assert.equal(gate(files, { spec: SPEC.replace("- src/double*", "- src/**\n- tsconfig.json") }).status, 0);
  });
  it("sees an edit that kept its size and time, which git alone can miss", () => {
    const { dir, factory } = factoryRepo();
    const file = path.join(dir, "src/a.ts");
    const old = new Date("2026-01-01T00:00:00Z");
    run("git", ["config", "core.trustctime", "false"], dir);
    fs.utimesSync(file, old, old);
    run("git", ["update-index", "--refresh"], dir);
    write(dir, { ".factory/spec.md": SPEC, ...GOOD, "src/a.ts": "export const a = 2;\n" });
    fs.utimesSync(file, old, old);
    assert.match(factory("gate", "--spec", ".factory/spec.md").stdout, /src\/a\.ts: outside the task's Scope/);
  });
  it("rejects links out of the repository", { skip: process.platform === "win32" }, () => {
    const res = gate(GOOD, { setup: (dir) => fs.symlinkSync("/etc/passwd", path.join(dir, "src/double.link.ts")) });
    assert.match(res.stdout, /links and submodules/);
  });
  it("calls a check it can't run misconfigured, never passed", () => {
    const { dir, factory } = factoryRepo({}, (c) => ({ ...c, verify: "npm run nope" }));
    write(dir, { ".factory/spec.md": SPEC, ...GOOD });
    const res = factory("gate", "--spec", ".factory/spec.md");
    assert.equal(res.status, 2);
    assert.match(res.stdout, /status=MISCONFIGURED/);
  });
});

describe("factory: a run on this machine", () => {
  it("builds in a worktree, reviews and commits, and leaves the checkout alone", () => {
    const { dir, factory, work, calls } = factoryRepo();
    const res = factory("run", "docs/task.md");
    assert.equal(res.status, 0, res.stdout + res.stderr);
    assert.equal(run("git", ["log", "--format=%s", "main..factory/double-a-number"], dir).stdout.trim(), "Double a number");
    assert.equal(run("git", ["status", "--porcelain"], dir).stdout, "");
    assert.deepEqual(calls().map((c) => c.role), ["build", "review"]);
    assert.match(calls()[0].prompt, /You are the builder/);
    assert.equal(json(work, ".factory/report.json").review.verdict, "pass");
    assert.doesNotMatch(run("git", ["ls-files"], work).stdout, /\.factory/);
  });
  it("gives the agent only its own key, and the checks none", () => {
    const { factory, outer, calls } = factoryRepo();
    factory("run", "docs/task.md");
    assert.deepEqual(calls()[0].env, ["FAKE_API_KEY"]);
    assert.equal(read(outer, "seen").trim(), "");
  });
  it("sends gate failures and review findings back, then passes", () => {
    const finding = 'I looked.\n{"verdict":"fail","findings":[{"severity":"high","file":"src/double.ts","problem":"Text is accepted {sic}"}]}';
    const { factory, calls, work } = factoryRepo({
      build: [{ files: { ...GOOD, "src/a.ts": "x\n" } }, { files: { "src/a.ts": "export const a = 1;\n" } }, {}],
      review: [finding, PASS],
    });
    const res = factory("run", "docs/task.md");
    assert.equal(res.status, 0, res.stdout + res.stderr);
    const builds = calls().filter((c) => c.role === "build");
    assert.equal(builds.length, 3);
    assert.match(builds[1].feedback, /src\/a\.ts: outside the task's Scope/);
    assert.match(builds[2].feedback, /Text is accepted \{sic\}/);
    assert.equal(json(work, ".factory/report.json").rounds, 3);
  });
  it("stops when the same failure comes back", () => {
    const { factory, calls } = factoryRepo({ build: [{ files: { ...GOOD, "src/double.broken.ts": "x\n" } }] });
    const res = factory("run", "docs/task.md");
    assert.equal(res.status, 2);
    assert.match(res.stderr, /a person is needed[\s\S]*The same failure twice/);
    assert.equal(calls().length, 2);
  });
  it("stops at once when the builder is blocked, and passes on what it needs", () => {
    const { factory, calls, work } = factoryRepo({ build: [{ files: { ...GOOD, ".factory/blocked.md": "The task needs src/a.ts, which is outside its Scope.\n" } }] });
    const res = factory("run", "docs/task.md");
    assert.equal(res.status, 2);
    assert.match(res.stderr, /a person is needed[\s\S]*The builder is blocked:\nThe task needs src\/a\.ts/);
    assert.deepEqual(calls().map((c) => c.role), ["build"]);
    assert.equal(json(work, ".factory/report.json").status, "FAIL");
    assert.match(read(work, ".factory/change.patch"), /src\/double\.ts/);
  });
  it("stops at the round limit", () => {
    const step = (n) => ({ files: { ...GOOD, [`src/other${n}.ts`]: "x\n" } });
    const { factory, calls } = factoryRepo({ build: [step(1), step(2), step(3), step(4)] });
    assert.equal(factory("run", "docs/task.md").status, 2);
    assert.equal(calls().length, 3);
  });
  it("never reads an unclear review as a pass", () => {
    const { factory, work } = factoryRepo({ review: ["Looks great, ship it!"] });
    factory("run", "docs/task.md");
    assert.equal(json(work, ".factory/report.json").review.verdict, "unknown");
  });
  it("keeps to the rules it started with when the agent rewrites them", () => {
    const { factory } = factoryRepo({ build: [{ files: { ...GOOD, "factory/config.json": '{"never":[]}', "scripts/guard.mjs": "" } }] });
    assert.match(factory("run", "docs/task.md").stdout, /factory\/config\.json: the factory may never change/);
  });
});

// A gh that records what it was told and answers from a file.
const GH = `#!/usr/bin/env node
const fs = require("node:fs");
const args = process.argv.slice(2);
const state = JSON.parse(fs.readFileSync(process.env.FAKE_GH, "utf8"));
const body = args.includes("--body-file") ? fs.readFileSync(args[args.indexOf("--body-file") + 1], "utf8") : "";
fs.appendFileSync(process.env.FAKE_GH + ".log", JSON.stringify({ args, body }) + "\\n");
const cmd = args.slice(0, 2).join(" ");
if (args[0] === "api") console.log(JSON.stringify({ permission: state.permission }));
else if (cmd === "issue view") console.log(JSON.stringify({ labels: state.labels }));
else if (cmd === "issue list") console.log(JSON.stringify(state.open[args[args.indexOf("--label") + 1]] ?? []));
else if (cmd === "pr create") console.log("https://example.test/pull/9");
`;

describe("factory: the GitHub steps", { skip: process.platform === "win32" }, () => {
  function onGitHub({ body = SPEC, permission = "write", open = {}, plan } = {}) {
    const repo = factoryRepo(plan);
    write(repo.outer, {
      "bin/gh": GH,
      "gh.json": { permission, open, labels: [{ name: "factory:ready" }] },
      "event.json": { issue: { number: 7, title: "[factory] Double a number", body }, sender: { login: "sam" } },
    });
    fs.chmodSync(path.join(repo.outer, "bin/gh"), 0o755);
    run("git", ["init", "-q", "--bare", "origin.git"], repo.outer);
    run("git", ["remote", "add", "origin", path.join(repo.outer, "origin.git")], repo.dir);
    const env = {
      ...repo.env,
      PATH: `${path.join(repo.outer, "bin")}:${process.env.PATH}`,
      FAKE_GH: path.join(repo.outer, "gh.json"),
      GITHUB_EVENT_PATH: path.join(repo.outer, "event.json"),
      GITHUB_OUTPUT: path.join(repo.outer, "output"),
      GITHUB_REPOSITORY: "o/r",
      GITHUB_SERVER_URL: "https://github.test",
      GITHUB_RUN_ID: "55",
    };
    return {
      ...repo,
      step: (...args) => run("node", ["scripts/factory.mjs", ...args], repo.dir, env),
      gh: () => read(repo.outer, "gh.json.log").trim().split("\n").map((l) => JSON.parse(l)),
      output: () => read(repo.outer, "output"),
    };
  }
  const said = (gh, cmd) => gh.filter((c) => c.args.slice(0, 2).join(" ") === cmd).map((c) => c.args.join(" ") + c.body);

  it("admits, builds and opens a draft pull request, and never merges", () => {
    const { dir, step, gh, output } = onGitHub();
    assert.equal(step("admit").status, 0);
    assert.match(output(), /admitted=true/);
    assert.equal(json(dir, ".factory/spec.json").issue, 7);
    const built = step("build", "--spec", ".factory/spec.json");
    assert.equal(built.status, 0, built.stdout + built.stderr);
    write(dir, { ".factory/summary.md": "Done. cc @everyone\n<!-- hidden -->\nFixes #99\n" });
    // The publish job starts from a clean checkout with only the files in .factory.
    run("git", ["stash", "-qu"], dir);
    run("git", ["stash", "drop", "-q"], dir);
    const res = step("publish", "--spec", ".factory/spec.json");
    assert.equal(res.status, 0, res.stdout + res.stderr);
    const [pr] = said(gh(), "pr create");
    assert.match(pr, /--draft --head factory\/issue-7-55 --title Double a number/);
    assert.match(pr, /Closes #7/);
    assert.match(pr, /Reviewer agent: \*\*pass\*\*/);
    assert.doesNotMatch(pr, /@everyone|hidden|Fixes #99/);
    assert.match(run("git", ["show", "--stat", "--format=%s", "factory/issue-7-55"], path.join(dir, "../origin.git")).stdout, /Double a number[\s\S]*src\/double\.ts/);
    assert.match(said(gh(), "issue edit").at(-1), /--add-label factory:review/);
    assert.ok(!gh().some((c) => c.args.includes("merge")));
  });
  it("won't publish a change that breaks the limits, whatever the report says", () => {
    const { dir, step, gh } = onGitHub();
    step("admit");
    step("build", "--spec", ".factory/spec.json");
    write(dir, { ".github/workflows/evil.yml": "x\n" });
    run("git", ["add", "-AN"], dir);
    write(dir, { ".factory/change.patch": run("git", ["diff", "--binary"], dir).stdout });
    run("git", ["reset", "-q", "--hard"], dir);
    fs.rmSync(path.join(dir, ".github"), { recursive: true, force: true });
    const res = step("publish", "--spec", ".factory/spec.json");
    assert.equal(res.status, 2, res.stdout);
    assert.match(res.stdout, /evil\.yml: the factory may never change/);
    assert.equal(said(gh(), "pr create").length, 0);
  });
  const refusals = {
    "someone without write access": [{ permission: "triage" }, /Only someone with write access/],
    "an unclear task": [{ body: "Please make it faster" }, /The task isn't ready/],
    "a full queue": [
      { open: { "factory:building": [{ number: 1, title: "a" }], "factory:review": [{ number: 2, title: "b" }, { number: 3, title: "c" }] } },
      /the limit is 3/,
    ],
  };
  for (const [name, [options, message]] of Object.entries(refusals)) {
    it(`turns away ${name}, and says why on the issue`, () => {
      const { step, gh, output } = onGitHub(options);
      assert.equal(step("admit").status, 0);
      assert.match(output(), /admitted=false/);
      assert.match(said(gh(), "issue comment")[0], message);
      assert.match(said(gh(), "issue edit")[0], /--add-label factory:needs-human --remove-label factory:ready/);
    });
  }
  it("puts what a blocked builder needs on the issue", () => {
    const { step, gh } = onGitHub({ plan: { build: [{ files: { ".factory/blocked.md": "Which rounding rule applies? cc @everyone" } }] } });
    step("admit");
    assert.equal(step("build", "--spec", ".factory/spec.json").status, 1);
    step("handoff", "7");
    const [text] = said(gh(), "issue comment");
    assert.match(text, /The builder is blocked:\nWhich rounding rule applies\?/);
    assert.doesNotMatch(text, /@everyone/);
  });
  it("hands over with the reason when a run fails", () => {
    const { step, gh } = onGitHub({ plan: { build: [{ files: { ...GOOD, "src/double.broken.ts": "x\n" } }] } });
    step("admit");
    assert.equal(step("build", "--spec", ".factory/spec.json").status, 1);
    step("handoff", "7");
    assert.match(said(gh(), "issue comment")[0], /a person is needed[\s\S]*x broken[\s\S]*github\.test\/o\/r\/actions\/runs\/55/);
  });
});

describe("factory: the way out of the build job", () => {
  // A TLS greeting is sent before any certificate is needed, so plain sockets are enough.
  const listen = (server) => new Promise((ok) => server.listen(0, "127.0.0.1", () => ok(server.address().port)));
  async function visit({ connect, servername }) {
    let received = 0;
    const upstream = net.createServer((s) => {
      s.on("error", () => undefined);
      s.on("data", (d) => {
        received += d.length;
        s.destroy();
      });
    });
    const port = await listen(upstream);
    const refused = [];
    const proxy = createProxy(parseHosts(`localhost:${port}`), (line) => refused.push(line));
    const proxyPort = await listen(proxy);
    const target = connect ?? `localhost:${port}`;
    const status = await new Promise((ok) => {
      const req = http.request({ port: proxyPort, host: "127.0.0.1", method: "CONNECT", path: target });
      req.on("connect", (res, socket) => {
        if (res.statusCode !== 200) return ok(res.statusCode);
        if (servername === null) socket.write("GET / HTTP/1.1\r\n\r\n");
        else tls.connect({ socket, servername }).on("error", () => undefined);
        socket.on("error", () => undefined);
        socket.on("close", () => ok(200));
      });
      req.end();
    });
    upstream.close();
    proxy.close();
    return { status, received, refused };
  }
  it("lets a listed host through", async () => {
    const res = await visit({ servername: "localhost" });
    assert.ok(res.received > 100, "the greeting reached the host");
    assert.deepEqual(res.refused, []);
  });
  it("refuses other hosts and ports", async () => {
    assert.equal((await visit({ connect: "example.com:443" })).status, 403);
    assert.equal((await visit({ connect: "localhost:22" })).status, 403);
  });
  it("refuses a listed host used as cover for another site, and anything that isn't TLS", async () => {
    const cover = await visit({ servername: "evil.example" });
    assert.equal(cover.received, 0);
    assert.match(cover.refused[0], /evil\.example/);
    assert.equal((await visit({ servername: null })).received, 0);
  });
  it("won't touch a machine that isn't a throwaway runner", { skip: process.platform === "win32" }, () => {
    const res = run("bash", [path.join(TEMPLATE, "factory/sandbox.sh"), "build"], tmp(), { RUNNER_ENVIRONMENT: "self-hosted" });
    assert.equal(res.status, 2);
    assert.match(res.stderr, /only runs on GitHub-hosted runners/);
  });
});

describe("factory: installing it", () => {
  const install = (options) => {
    const dir = tmp();
    write(dir, { "package.json": { name: "demo" }, "apps/web/x": "", "apps/api/x": "" });
    applyPlan(makePlan({ target: dir, ...options }));
    return dir;
  };
  const has = (dir, f) => fs.existsSync(path.join(dir, f));

  it("is left out unless asked for", () => {
    const dir = install();
    assert.ok(!has(dir, "scripts/factory.mjs") && !has(dir, ".agents/skills/factory-spec/SKILL.md") && !has(dir, ".github/workflows/factory.yml"));
    assert.ok(has(dir, ".agents/skills/retro/SKILL.md"));
  });
  it("comes with --with factory, wired up and off", () => {
    const dir = install({ with: "factory" });
    assert.deepEqual(doctor(dir).errors, []);
    assert.equal(json(dir, "package.json").scripts.factory, "node scripts/factory.mjs");
    assert.match(read(dir, ".gitignore"), /^\.factory\/$/m);
    assert.equal(json(dir, "factory/config.json").verify, "npm run verify:fast && npm run format:check");
    const workflow = read(dir, ".github/workflows/factory.yml");
    assert.match(workflow, /vars\.FACTORY_ENABLED == 'true'/);
    assert.doesNotMatch(workflow, /__[A-Z_]+__|@if/);
  });
  it("can be added to a repo that already has the kit, and stays on record", () => {
    const dir = install();
    applyPlan(makePlan({ target: dir, only: "factory" }));
    assert.ok(has(dir, "factory/build.md"));
    const { parts } = json(dir, ".agent-ready.json");
    assert.ok(parts.includes("factory") && parts.includes("guards"));
    assert.throws(() => install({ only: "factory" }), /"factory" needs "agents"/);
  });
  it("doctor finds rules a run could change", () => {
    const dir = install({ with: "factory" });
    const config = json(dir, "factory/config.json");
    config.never = config.never.filter((p) => p !== "factory/**");
    config.verify = "npm run nope";
    write(dir, { "factory/config.json": config });
    const all = doctor(dir).errors.join("\n");
    assert.match(all, /"never" must include "factory\/\*\*"/);
    assert.match(all, /runs "nope"/);
  });
  it("gives the write token to the job that runs no new code, and the key to the one that can't write", () => {
    const jobs = read(TEMPLATE, ".github/workflows/factory.yml").split(/\n {2}(?=\w+:\n {4}name:)/).slice(1);
    const job = (name) => jobs.find((j) => j.startsWith(`${name}:`));
    for (const name of ["build", "gate"]) {
      assert.doesNotMatch(job(name), /: write|GH_TOKEN|github\.token/);
      assert.match(job(name), /persist-credentials: false/);
    }
    assert.match(job("gate"), /trusted\/factory\/sandbox\.sh" gate/);
    assert.match(job("build"), /run: bash factory\/sandbox\.sh build/);
    for (const name of ["admit", "gate", "publish", "handoff"]) assert.doesNotMatch(job(name), /API_KEY/);
    assert.doesNotMatch(job("publish"), /INSTALL_CI|npm|verify/);
    // Issue text must never be pasted into a script.
    assert.doesNotMatch(jobs.join("\n"), /\$\{\{[^}]*(issue\.(title|body)|comment\.body)/);
  });
});
