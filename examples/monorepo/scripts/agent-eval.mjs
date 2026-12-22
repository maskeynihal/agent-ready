#!/usr/bin/env node
// agent-eval: measure a change to the agent setup before you keep it.
//
// Run the same past tasks with the current setup and with a proposed one, score each run
// with checks the agent never saw, and keep the change only if it wins by more than the
// noise. See evals/README.md and the eval-setup skill.
//
//   node scripts/agent-eval.mjs list
//   node scripts/agent-eval.mjs prepare <task> --label <name> --trial <n> [--setup-ref <ref> | --setup none]
//                                          [--agent "<command>"] [--no-install]
//   node scripts/agent-eval.mjs score <task> --label <name> --trial <n> [--minutes <m>] [--tokens <t>]
//   node scripts/agent-eval.mjs compare --a <label> --b <label> [--split dev|holdout] [--min-delta <points>]
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { parseArgs } from "node:util";

const ROOT = (git(["rev-parse", "--show-toplevel"], process.cwd()) ?? process.cwd()).trim();
const EVALS = path.join(ROOT, "evals");
const RESULTS = path.join(EVALS, "results.jsonl");
const RUNS = path.join(EVALS, "runs");
const SETUP_PATHS = [
  "AGENTS.md",
  "CLAUDE.md",
  ".agents",
  ".cursor",
  ".claude",
  "docs/inventory.md",
];
const IDENTITY = ["-c", "user.name=agent-eval", "-c", "user.email=agent-eval@localhost"];

function git(args, cwd) {
  const res = spawnSync("git", args, { cwd, encoding: "utf8" });
  return res.status === 0 ? res.stdout : null;
}

function must(args, cwd) {
  const out = git(args, cwd);
  if (out === null) throw new Error(`git ${args.join(" ")} failed in ${cwd}`);
  return out;
}

function sh(command, cwd, timeoutMin = 30) {
  const res = spawnSync(command, {
    cwd,
    shell: true,
    stdio: "inherit",
    timeout: timeoutMin * 60_000,
  });
  return res.status === 0;
}

function loadConfig() {
  const file = path.join(EVALS, "tasks.json");
  if (!fs.existsSync(file))
    throw new Error("No evals/tasks.json. Install the evals part of agent-ready first.");
  const config = JSON.parse(fs.readFileSync(file, "utf8"));
  return {
    verify: config.verify ?? "npm run verify",
    install: config.install ?? "npm ci",
    checksDir: path.resolve(ROOT, config.checksDir ?? "evals/checks"),
    worktrees: path.resolve(ROOT, config.worktrees ?? `../${path.basename(ROOT)}-evals`),
    setupPaths: config.setupPaths ?? SETUP_PATHS,
    trials: config.trials ?? 3,
    minDelta: config.minDelta ?? 10,
    tasks: config.tasks ?? [],
  };
}

function taskById(config, id) {
  const task = config.tasks.find((t) => t.id === id);
  if (!task) throw new Error(`No task "${id}" in evals/tasks.json.`);
  return task;
}

const runName = (task, label, trial) => `${task}__${label}__t${trial}`;
const runFile = (name) => path.join(RUNS, `${name}.json`);

function list(config) {
  for (const t of config.tasks) {
    const shown =
      t.split === "holdout" ? "(held out: prompt hidden)" : t.prompt.split("\n")[0].slice(0, 80);
    console.log(`${t.id.padEnd(28)} ${String(t.split ?? "dev").padEnd(8)} ${shown}`);
  }
  if (!config.tasks.length) console.log("No tasks yet. See evals/README.md to add some.");
}

/** Put the agent files of the setup under test into the run's folder. */
function applySetup(dir, config, opts) {
  if (opts.setup === "none") {
    for (const p of config.setupPaths)
      fs.rmSync(path.join(dir, p), { recursive: true, force: true });
    return;
  }
  // Resolve in the main checkout: "HEAD" inside the run's folder would mean the task's base.
  const ref = must(
    ["rev-parse", "--verify", `${opts["setup-ref"] ?? "HEAD"}^{commit}`],
    ROOT,
  ).trim();
  const present = config.setupPaths.filter(
    (p) => git(["cat-file", "-e", `${ref}:${p}`], ROOT) !== null,
  );
  if (present.length) must(["checkout", ref, "--", ...present], dir);
}

function prepare(config, id, opts) {
  const task = taskById(config, id);
  const name = runName(id, opts.label, opts.trial);
  const dir = path.join(config.worktrees, name);
  if (fs.existsSync(dir))
    throw new Error(`${dir} exists. Remove it with: git worktree remove --force "${dir}"`);
  fs.mkdirSync(config.worktrees, { recursive: true });
  must(["worktree", "add", "--detach", dir, task.base], ROOT);
  applySetup(dir, config, opts);
  // The agent must not see the hidden checks or other runs' results.
  fs.rmSync(path.join(dir, "evals"), { recursive: true, force: true });
  must(["add", "-A"], dir);
  must(
    [
      ...IDENTITY,
      "commit",
      "-q",
      "--allow-empty",
      "--no-verify",
      "-m",
      `agent-eval: setup ${opts.label}`,
    ],
    dir,
  );
  const start = must(["rev-parse", "HEAD"], dir).trim();
  if (!opts["no-install"]) sh(config.install, dir);
  fs.mkdirSync(RUNS, { recursive: true });
  const run = {
    task: id,
    label: opts.label,
    trial: Number(opts.trial),
    dir,
    start,
    startedAt: Date.now(),
  };
  fs.writeFileSync(runFile(name), `${JSON.stringify(run, null, 2)}\n`);
  if (opts.agent) {
    const quoted = `'${task.prompt.replaceAll("'", `'\\''`)}'`;
    run.agentOk = sh(`${opts.agent} ${quoted}`, dir, 90);
    run.minutes = (Date.now() - run.startedAt) / 60_000;
    fs.writeFileSync(runFile(name), `${JSON.stringify(run, null, 2)}\n`);
    return score(config, id, opts);
  }
  console.log(
    `\nRun folder: ${dir}\nOpen your agent there with only this prompt, then run "score":\n\n${task.prompt}\n`,
  );
}

function checkFiles(config, id) {
  const base = path.join(config.checksDir, id);
  const walk = (d) =>
    fs
      .readdirSync(d, { withFileTypes: true })
      .flatMap((e) => (e.isDirectory() ? walk(path.join(d, e.name)) : [path.join(d, e.name)]));
  return fs.existsSync(base)
    ? walk(base).map((abs) => ({ abs, rel: path.relative(base, abs) }))
    : [];
}

/** Copy the hidden checks in, run them, and take them out again. */
function runCheck(config, task, dir) {
  const files = checkFiles(config, task.id);
  const backups = [];
  for (const f of files) {
    const dest = path.join(dir, f.rel);
    if (fs.existsSync(dest)) backups.push({ dest, text: fs.readFileSync(dest) });
    fs.mkdirSync(path.dirname(dest), { recursive: true });
    fs.copyFileSync(f.abs, dest);
  }
  const ok = sh(task.check, dir);
  for (const f of files) fs.rmSync(path.join(dir, f.rel), { force: true });
  for (const b of backups) fs.writeFileSync(b.dest, b.text);
  return ok;
}

function globToRegExp(glob) {
  const re = glob
    .replace(/[.+^${}()|[\]\\]/g, "\\$&")
    .replace(/\*\*\/?/g, "\u0000")
    .replace(/\*/g, "[^/]*")
    .replace(/\?/g, "[^/]")
    .replaceAll("\u0000", ".*");
  return new RegExp(`^${re}$`);
}

function changedFiles(dir, start) {
  const tracked = must(["diff", "--name-only", start], dir).split("\n");
  const untracked = must(["ls-files", "--others", "--exclude-standard"], dir).split("\n");
  return [...new Set([...tracked, ...untracked])].filter(Boolean);
}

function score(config, id, opts) {
  const task = taskById(config, id);
  const name = runName(id, opts.label, opts.trial);
  if (!fs.existsSync(runFile(name)))
    throw new Error(`No prepared run ${name}. Run "prepare" first.`);
  const run = JSON.parse(fs.readFileSync(runFile(name), "utf8"));
  const changed = changedFiles(run.dir, run.start);
  const scope = (task.scope ?? []).map(globToRegExp);
  const outOfScope = scope.length ? changed.filter((f) => !scope.some((re) => re.test(f))) : [];
  const check = changed.length > 0 && runCheck(config, task, run.dir);
  const verify = changed.length > 0 && sh(config.verify, run.dir);
  const hasGuard = fs.existsSync(path.join(run.dir, "scripts/guard.mjs"));
  const guard = hasGuard ? sh(`node scripts/guard.mjs ${run.start}`, run.dir) : null;
  const minutes =
    opts.minutes !== undefined
      ? Number(opts.minutes)
      : (run.minutes ?? (Date.now() - run.startedAt) / 60_000);
  const result = {
    task: id,
    split: task.split ?? "dev",
    label: opts.label,
    trial: Number(opts.trial),
    solved: check && verify,
    outcome: outcomeOf({ changed, check, verify, agentOk: run.agentOk }),
    check,
    verify,
    guard,
    changedFiles: changed.length,
    outOfScope,
    minutes: Math.round(minutes * 10) / 10,
    tokens: opts.tokens === undefined ? null : Number(opts.tokens),
    at: new Date().toISOString(),
  };
  fs.appendFileSync(RESULTS, `${JSON.stringify(result)}\n`);
  console.log(
    `\n${name}: ${result.outcome} (check ${check ? "pass" : "fail"}, verify ${verify ? "pass" : "fail"})`,
  );
  console.log(`Remove the run folder when done: git worktree remove --force "${run.dir}"`);
}

/** Why a run lost, not only that it did: each class needs a different fix. */
function outcomeOf({ changed, check, verify, agentOk }) {
  if (agentOk === false && changed.length === 0) return "agent-failed";
  if (changed.length === 0) return "no-change";
  if (check && verify) return "solved";
  if (check) return "checks-fail";
  return verify ? "wrong" : "wrong-and-checks-fail";
}

const mean = (xs) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0);
const sd = (xs) =>
  xs.length > 1
    ? Math.sqrt(mean(xs.map((x) => (x - mean(xs)) ** 2)) * (xs.length / (xs.length - 1)))
    : 0;
const pct = (x) => `${(x * 100).toFixed(1)}%`;

/** Solve rate per trial (across tasks), plus cost and behaviour figures for one setup. */
function summarise(rows) {
  const trials = [...new Set(rows.map((r) => r.trial))].sort((a, b) => a - b);
  const perTrial = trials.map((t) =>
    mean(rows.filter((r) => r.trial === t).map((r) => (r.solved ? 1 : 0))),
  );
  const tokens = rows.map((r) => r.tokens).filter((t) => typeof t === "number");
  return {
    runs: rows.length,
    trials: trials.length,
    rate: mean(rows.map((r) => (r.solved ? 1 : 0))),
    noise: sd(perTrial),
    minutes: mean(rows.map((r) => r.minutes)),
    tokens: tokens.length ? mean(tokens) : null,
    outOfScope: mean(rows.map((r) => r.outOfScope.length)),
    guardFails: rows.filter((r) => r.guard === false).length,
    outcomes: rows.reduce((acc, r) => ({ ...acc, [r.outcome]: (acc[r.outcome] ?? 0) + 1 }), {}),
  };
}

function verdict(a, b, minDelta, minTrials) {
  const delta = (b.rate - a.rate) * 100;
  const noise = Math.max(a.noise, b.noise) * 100;
  if (Math.min(a.trials, b.trials) < minTrials)
    return `Not enough trials: run each task ${minTrials} times per setup first.`;
  if (b.guardFails > a.guardFails)
    return "Reject: the new setup weakens checks more often (guard failures).";
  if (delta >= minDelta && delta > 2 * noise)
    return `Keep: +${delta.toFixed(1)} points, above the ${minDelta}-point bar and the noise (${noise.toFixed(1)}).`;
  if (delta <= -minDelta) return `Reject: ${delta.toFixed(1)} points.`;
  return `No clear difference (${delta >= 0 ? "+" : ""}${delta.toFixed(1)} points, noise ${noise.toFixed(1)}). Keep the current setup unless the change is simpler.`;
}

function compare(config, opts) {
  const split = opts.split ?? "dev";
  const rows = fs.existsSync(RESULTS)
    ? fs
        .readFileSync(RESULTS, "utf8")
        .split("\n")
        .filter(Boolean)
        .map((l) => JSON.parse(l))
    : [];
  const pick = (label) => rows.filter((r) => r.label === label && r.split === split);
  const [ra, rb] = [pick(opts.a), pick(opts.b)];
  if (!ra.length || !rb.length)
    throw new Error(`No ${split} results for "${opts.a}" and "${opts.b}" yet.`);
  const [a, b] = [summarise(ra), summarise(rb)];
  const fmt = (s) => [
    pct(s.rate),
    `${s.runs} (${s.trials} trials)`,
    s.minutes.toFixed(1),
    s.tokens === null ? "-" : Math.round(s.tokens),
    s.outOfScope.toFixed(1),
    s.guardFails,
  ];
  console.log(`## ${opts.a} vs ${opts.b} (${split})\n`);
  console.log("| setup | solved | runs | minutes | tokens | files out of scope | guard failures |");
  console.log("| --- | --- | --- | --- | --- | --- | --- |");
  console.log(`| ${opts.a} | ${fmt(a).join(" | ")} |`);
  console.log(`| ${opts.b} | ${fmt(b).join(" | ")} |`);
  const outcomes = (s) =>
    Object.entries(s.outcomes)
      .map(([k, n]) => `${k} ${n}`)
      .join(", ");
  console.log(`\nOutcomes: ${opts.a}: ${outcomes(a)}. ${opts.b}: ${outcomes(b)}.`);
  if (split !== "holdout") perTask(ra, rb, opts);
  console.log(`\n${verdict(a, b, Number(opts["min-delta"] ?? config.minDelta), config.trials)}`);
}

/** Per-task table, so one task flipping can't hide inside an average. Not shown for holdout. */
function perTask(ra, rb, opts) {
  const tasks = [...new Set([...ra, ...rb].map((r) => r.task))].sort();
  const solved = (rows, t) =>
    rows
      .filter((r) => r.task === t)
      .map((r) => (r.solved ? "1" : "0"))
      .join("");
  console.log(`\n| task | ${opts.a} | ${opts.b} |\n| --- | --- | --- |`);
  for (const t of tasks)
    console.log(`| ${t} | ${solved(ra, t) || "-"} | ${solved(rb, t) || "-"} |`);
}

function main() {
  const { values: opts, positionals } = parseArgs({
    args: process.argv.slice(2),
    allowPositionals: true,
    options: {
      label: { type: "string" },
      trial: { type: "string", default: "1" },
      "setup-ref": { type: "string" },
      setup: { type: "string" },
      agent: { type: "string" },
      "no-install": { type: "boolean", default: false },
      minutes: { type: "string" },
      tokens: { type: "string" },
      a: { type: "string" },
      b: { type: "string" },
      split: { type: "string" },
      "min-delta": { type: "string" },
    },
  });
  const [command, id] = positionals;
  const config = loadConfig();
  if (command === "list") return list(config);
  if (command === "compare") return compare(config, opts);
  if (!["prepare", "score"].includes(command) || !id || !opts.label) {
    throw new Error(
      "Usage: agent-eval <list | prepare <task> | score <task> | compare> --label <name> --trial <n>",
    );
  }
  return command === "prepare" ? prepare(config, id, opts) : score(config, id, opts);
}

try {
  main();
} catch (err) {
  console.error(`agent-eval: ${err instanceof Error ? err.message : String(err)}`);
  process.exitCode = 1;
}
