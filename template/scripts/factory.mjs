#!/usr/bin/env node
// factory: take one written task to a draft pull request, with plain code in charge.
//
// The agent only does the two jobs that need judgment: building, and reviewing in a fresh
// session. This script does the rest: checks the task is ready, limits what a run may touch,
// runs the checks, counts the rounds and writes to GitHub. It never merges.
//
//   node scripts/factory.mjs check-spec <issue | file.md>     is this task ready to build?
//   node scripts/factory.mjs run <issue | file.md> [--pr]     build it here, in a git worktree
//   node scripts/factory.mjs gate --spec <file> [--base <ref>] [--static]
//   node scripts/factory.mjs status                           what is queued, building, waiting
//   node scripts/factory.mjs labels                           create the labels on GitHub
//
// Used by .github/workflows/factory.yml: admit, build, publish, handoff.
//
// Settings: factory/config.json. Prompts: factory/build.md and factory/review.md. All three are
// read from beside this script, not from the code being built, so a run can't change its own
// rules. Guide: https://maskeynihal.github.io/agent-ready/guide/software-factory
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";

const HOME = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const WORK = ".factory"; // gitignored: the task, the feedback and the results of one run
const LABELS = {
  ready: ["factory:ready", "0e8a16", "A person approved this task: build it"],
  building: ["factory:building", "fbca04", "The factory is working on it"],
  review: ["factory:review", "1d76db", "Draft pull request open: a person reviews and merges"],
  human: ["factory:needs-human", "d93f0b", "The factory stopped: read its comment"],
};
const LOCKFILE = /(^|\/)(package-lock\.json|pnpm-lock\.yaml|yarn\.lock|bun\.lockb?)$/;
const CODE = /\.[cm]?[jt]sx?$/;
const TEST = /(\.(test|spec)\.[cm]?[jt]sx?$)|((^|\/)e2e\/)/;
const EXIT = { PASS: 0, FAIL: 1, MISCONFIGURED: 2 };

class Stop extends Error {} // an expected end, shown without a stack trace

function exec(cmd, args, opts = {}) {
  return spawnSync(cmd, args, { encoding: "utf8", maxBuffer: 256 * 1024 * 1024, ...opts });
}

function must(cmd, args, opts) {
  const res = exec(cmd, args, opts);
  if (res.error) throw new Stop(`Can't run ${cmd}: ${res.error.message}`);
  if (res.status !== 0) throw new Stop(`${cmd} ${args.join(" ")} failed:\n${res.stderr}`);
  return res.stdout;
}

const git = (args, opts) => must("git", args, opts);
const gh = (args) => must("gh", args);
const readText = (file) => (fs.existsSync(file) ? fs.readFileSync(file, "utf8") : "");

function writeWork(dir, name, content) {
  fs.mkdirSync(path.join(dir, WORK), { recursive: true });
  const text = typeof content === "string" ? content : `${JSON.stringify(content, null, 2)}\n`;
  fs.writeFileSync(path.join(dir, WORK, name), text);
}

function loadConfig() {
  const file = path.join(HOME, "factory/config.json");
  if (!fs.existsSync(file)) throw new Stop("No factory/config.json beside scripts/factory.mjs.");
  const config = JSON.parse(fs.readFileSync(file, "utf8"));
  if (!config.agents?.[config.agent])
    throw new Stop(`factory/config.json: no agent "${config.agent}".`);
  return config;
}

// ---- The task ------------------------------------------------------------------------------

/** Sections of an issue form or a Markdown file: "### Heading" then text. */
function sections(body) {
  const out = {};
  let name = null;
  for (const line of body
    .replace(/\r/g, "")
    .replace(/<!--[\s\S]*?-->/g, "")
    .split("\n")) {
    const heading = /^#{2,4}\s+(.+?)\s*$/.exec(line);
    if (heading) {
      name = heading[1].toLowerCase();
      out[name] = "";
    } else if (name) out[name] += `${line}\n`;
  }
  for (const key of Object.keys(out)) {
    out[key] = out[key].trim();
    if (out[key] === "_No response_") out[key] = "";
  }
  return out;
}

/** Bulleted or numbered items with the lines that continue them, or else every line. */
function items(text = "") {
  const out = [];
  for (const line of text.split("\n")) {
    const item = /^\s{0,3}(?:[-*]|\d+[.)])\s+(?:\[[ xX]\]\s+)?(.+)$/.exec(line);
    if (item) out.push(item[1].trim());
    else if (out.length && line.trim()) out[out.length - 1] += ` ${line.trim()}`;
  }
  return out.length
    ? out
    : text
        .split("\n")
        .map((l) => l.trim())
        .filter(Boolean);
}

function parseSpec(body, { title = "", issue = null } = {}) {
  const s = sections(body);
  return {
    issue,
    title: title.replace(/^\[factory\]:?\s*/i, "").trim(),
    problem: s.problem ?? "",
    criteria: items(s["acceptance criteria"]),
    scope: items(s.scope).map((p) => p.replace(/`/g, "").trim().replace(/^\.\//, "")),
    size: (s.size ?? "").toLowerCase().split(/[\s:]/)[0],
    plan: s.plan ?? "",
    outOfScope: s["out of scope"] ?? "",
    body,
  };
}

/** Why a task isn't ready. An unclear task costs least when it is caught here. */
function specProblems(spec) {
  const out = [];
  if (!spec.title) out.push("It has no title.");
  if (spec.problem.length < 20)
    out.push("**Problem** is missing or too short: who needs what, and why?");
  if (!spec.criteria.length)
    out.push("**Acceptance criteria** is empty: list what must be true when it is done.");
  for (const c of spec.criteria) {
    if (!/\bproof:\s*\S.{2,}/i.test(c))
      out.push(`This criterion names no proof: "${c.slice(0, 80)}". Add "Proof: <test or check>".`);
  }
  if (!spec.scope.length) out.push("**Scope** is empty: list the paths this may change.");
  for (const p of spec.scope) {
    if (/^[*.]*(\/|$)|^\*/.test(p))
      out.push(`Scope "${p}" is too broad: start it with a folder or file name.`);
    else if (/[{}[\]!?\\\s]|\.\./.test(p))
      out.push(`Scope "${p}": use one plain path per line, with * and ** only.`);
  }
  if (spec.size === "medium" && spec.plan.length < 40)
    out.push(
      "A medium task needs a **Plan** that a person has read: the approach, contracts and order of work.",
    );
  else if (!["small", "medium"].includes(spec.size))
    out.push(
      "**Size** must be small or medium. Split anything larger into tasks that each work on their own.",
    );
  return out;
}

function loadSpec(target) {
  if (!target) throw new Stop("Name a task: an issue number or a Markdown file.");
  if (/^#?\d+$/.test(target)) {
    const issue = Number(target.replace("#", ""));
    const data = JSON.parse(gh(["issue", "view", String(issue), "--json", "title,body"]));
    return parseSpec(data.body, { title: data.title, issue });
  }
  if (!fs.existsSync(target)) throw new Stop(`No such file: ${target}`);
  const text = fs.readFileSync(target, "utf8");
  if (target.endsWith(".json")) return JSON.parse(text);
  const title = /^#\s+(.+)$/m.exec(text)?.[1] ?? path.basename(target, ".md");
  return parseSpec(text, { title });
}

// ---- The gate ------------------------------------------------------------------------------

function globToRegExp(glob) {
  const source = glob
    .replace(/[.+^${}()|[\]\\]/g, "\\$&")
    .replace(/\*\*\/?|\*|\?/g, (m) => ({ "*": "[^/]*", "?": "[^/]" })[m] ?? ".*");
  return new RegExp(`^${source}$`);
}
const matches = (file, globs) => globs.some((g) => globToRegExp(g).test(file));

/** Stage everything but the factory's own working files, ignored or not. */
function stage(opts) {
  git(["add", "-A", "--", "."], opts);
  git(["rm", "-r", "-q", "--cached", "--ignore-unmatch", "--", WORK], opts);
}

/** The tree git would commit now, without touching the real index. */
function snapshot(dir) {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "factory-"));
  const index = path.join(tmp, "index");
  const real = path.resolve(dir, git(["rev-parse", "--git-path", "index"], { cwd: dir }).trim());
  if (fs.existsSync(real)) {
    fs.copyFileSync(real, index);
    // Git trusts file times unless the index is older than the file. A fresh copy looks new, and
    // would hide an edit that kept its size and time. An old date makes git compare contents.
    fs.utimesSync(index, 100_000, 100_000);
  }
  const opts = { cwd: dir, env: { ...process.env, GIT_INDEX_FILE: index } };
  try {
    stage(opts);
    return git(["write-tree"], opts).trim();
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
}

/** Changed files between the base and a tree: { path, mode, lines }. Renames count as both. */
function changes(dir, base, tree) {
  const diff = (flag) =>
    git(["diff", flag, "-z", "--no-renames", "--relative", base, tree], { cwd: dir }).split("\0");
  const lines = new Map();
  for (const row of diff("--numstat")) {
    const [added, removed, file] = row.split("\t");
    if (file) lines.set(file, (Number(added) || 0) + (Number(removed) || 0));
  }
  const out = [];
  const raw = diff("--raw");
  for (let i = 0; i + 1 < raw.length; i += 2) {
    out.push({ path: raw[i + 1], mode: raw[i].split(" ")[1], lines: lines.get(raw[i + 1]) ?? 0 });
  }
  return out;
}

function pathProblems(files, spec, config) {
  const out = [];
  for (const f of files) {
    if (matches(f.path, config.never))
      out.push(`${f.path}: the factory may never change this file`);
    else if (["120000", "160000"].includes(f.mode))
      out.push(`${f.path}: links and submodules aren't allowed`);
    else if (matches(f.path, config.always)) continue;
    else if (matches(f.path, config.askFirst) && !spec.scope.includes(f.path))
      out.push(`${f.path}: needs a person's yes, so the task's Scope must name this exact path`);
    else if (!matches(f.path, spec.scope)) out.push(`${f.path}: outside the task's Scope`);
  }
  return out;
}

function sizeProblems(files, config) {
  const counted = files.filter((f) => !LOCKFILE.test(f.path));
  const lines = counted.reduce((n, f) => n + f.lines, 0);
  const out = [];
  if (counted.length > config.limits.files)
    out.push(
      `${counted.length} files changed, the limit is ${config.limits.files}: split the task`,
    );
  if (lines > config.limits.lines)
    out.push(`${lines} lines changed, the limit is ${config.limits.lines}: split the task`);
  return { lines, out };
}

/** Everything that can be judged without running the changed code. */
function staticGate(dir, base, tree, spec, config) {
  const files = changes(dir, base, tree);
  const { lines, out } = sizeProblems(files, config);
  const problems = [...pathProblems(files, spec, config), ...out];
  if (!files.some((f) => !matches(f.path, config.always))) problems.push("nothing changed");
  const code = files.some((f) => CODE.test(f.path) && !TEST.test(f.path));
  if (code && !files.some((f) => TEST.test(f.path)))
    problems.push("code changed but no test did: each criterion needs its proof");
  return { files: files.length, lines, problems };
}

/** The environment for a child process, without the keys and GitHub handles it has no need for. */
function cleanEnv(config, keep) {
  const secrets = Object.values(config.agents).map((a) => a.secret);
  const drop = (k) =>
    (secrets.includes(k) && k !== keep) || /^(GH_|GITHUB_|ACTIONS_|RUNNER_|FACTORY_)/.test(k);
  return Object.fromEntries(Object.entries(process.env).filter(([k]) => !drop(k)));
}

/** Run the guard and the repo's own checks. Not being able to run one is never a pass. */
function checks(dir, base, config) {
  const env = { ...cleanEnv(config), CI: "true", GUARD_BASE: base, GUARD_APPROVAL: "required" };
  const guard = path.join(HOME, "scripts/guard.mjs");
  if (!fs.existsSync(guard))
    return { status: "MISCONFIGURED", log: "scripts/guard.mjs is missing." };
  const pkg = JSON.parse(readText(path.join(dir, "package.json")) || "{}");
  const wanted = [...(config.verify ?? "").matchAll(/\brun\s+([\w:-]+)/g)].map((m) => m[1]);
  const missing = wanted.find((name) => !pkg.scripts?.[name]);
  if (!config.verify || missing)
    return { status: "MISCONFIGURED", log: `package.json has no "${missing ?? "verify"}" script.` };
  const guarded = exec("node", [guard, base], { cwd: dir, env });
  if (guarded.status !== 0) return { status: "FAIL", log: guarded.stdout + guarded.stderr };
  const timeout = config.limits.minutes * 60_000;
  const res = exec(config.verify, [], { cwd: dir, env, shell: true, timeout });
  const log = `$ ${config.verify}\n${res.stdout}${res.stderr}`;
  if (res.status === 127) return { status: "MISCONFIGURED", log };
  if (res.error) return { status: "FAIL", log: `${log}\n${res.error.message}` };
  return { status: res.status === 0 ? "PASS" : "FAIL", log };
}

/** Ends with one machine line, so nobody has to take an agent's word for the result. */
function gate(dir, base, spec, config, { staticOnly = false, tree = snapshot(dir) } = {}) {
  const found = staticGate(dir, base, tree, spec, config);
  let status = found.problems.length ? "FAIL" : "PASS";
  let log = found.problems.map((p) => `x ${p}`).join("\n");
  if (status === "PASS" && !staticOnly) ({ status, log } = checks(dir, base, config));
  const level = staticOnly ? "static" : "full";
  const line = `FACTORY_GATE level=${level} status=${status} files=${found.files} lines=${found.lines} base=${base.slice(0, 7)}`;
  return { status, log, line, tree };
}

// ---- Build and review ----------------------------------------------------------------------

function runAgent(role, dir, prompt, config) {
  const agent = config.agents[config.agent];
  const [cmd, ...args] = agent[role];
  const res = spawnSync(cmd, args, {
    cwd: dir,
    input: prompt,
    encoding: "utf8",
    env: cleanEnv(config, agent.secret),
    stdio: ["pipe", role === "build" ? "inherit" : "pipe", "inherit"],
    timeout: config.limits.minutes * 60_000,
    maxBuffer: 64 * 1024 * 1024,
  });
  if (res.error?.code === "ENOENT")
    throw new Stop(`Can't find "${cmd}". Install it, or change factory/config.json.`);
  return { ok: res.status === 0, text: res.stdout ?? "" };
}

const prompt = (role) => fs.readFileSync(path.join(HOME, "factory", `${role}.md`), "utf8");

/** The last JSON object with a verdict. Anything else is "unknown", never a pass. */
function parseReview(text) {
  for (let at = text.lastIndexOf("{"); at >= 0; at = at ? text.lastIndexOf("{", at - 1) : -1) {
    try {
      const json = JSON.parse(text.slice(at, text.lastIndexOf("}") + 1));
      if (["pass", "fail"].includes(json.verdict))
        return {
          verdict: json.verdict,
          findings: Array.isArray(json.findings) ? json.findings : [],
        };
    } catch {
      // keep looking further left for the start of the object
    }
  }
  return { verdict: "unknown", findings: [] };
}

const findingLines = (review) =>
  review.findings
    .map((f) => `- ${f.severity ?? "?"} · ${f.file ?? "?"}: ${f.problem ?? ""}`)
    .join("\n");

function review(dir, base, tree, config) {
  writeWork(dir, "change.patch", patchOf(dir, base, tree));
  return parseReview(runAgent("review", dir, prompt("review"), config).text);
}

const patchOf = (dir, base, tree) =>
  git(["diff", "--binary", "--no-renames", "--relative", base, tree], { cwd: dir });

// Timings differ between runs of the same failure.
const signature = (log) => log.replace(/\d+(\.\d+)?\s*m?s\b/g, "");

/**
 * Build, gate, review; send problems back at most `rounds` times, then hand over to a person.
 * A builder that says it is blocked ends the run at once: another round can't answer it.
 */
function build(dir, base, spec, config) {
  let feedback = "";
  let last = null;
  const report = { status: "FAIL", rounds: 0, reason: "", gate: "", review: null };
  writeWork(dir, "spec.md", `# ${spec.title}\n\n${spec.body}\n`);
  while (report.rounds <= config.limits.rounds) {
    report.rounds += 1;
    console.log(`\nfactory: round ${report.rounds}, building with ${config.agent}`);
    writeWork(dir, "feedback.md", feedback);
    writeWork(dir, "blocked.md", "");
    const agent = runAgent("build", dir, prompt("build"), config);
    const blocked = readText(path.join(dir, WORK, "blocked.md")).trim();
    if (blocked) {
      Object.assign(report, { status: "FAIL", gate: "", review: null });
      writeWork(dir, "change.patch", patchOf(dir, base, snapshot(dir)));
      return end(report, `The builder is blocked:\n${blocked.slice(0, 1400)}`);
    }
    const result = gate(dir, base, spec, config);
    console.log(`${result.log.slice(-4000)}\n${result.line}`);
    Object.assign(report, { status: result.status, gate: result.line, review: null });
    writeWork(dir, "change.patch", patchOf(dir, base, result.tree));
    if (result.status === "MISCONFIGURED") return end(report, result.log);
    if (!agent.ok && /nothing changed/.test(result.log))
      return end(report, "The agent failed without changing anything.");
    if (result.status === "FAIL") {
      if (last === signature(result.log))
        return end(report, `The same failure twice:\n${result.log.slice(-1500)}`);
      last = signature(result.log);
      feedback = `The gate failed. Fix the cause, inside the task's Scope.\n\n${result.log.slice(-6000)}\n`;
      report.reason = result.log.slice(-1500);
      continue;
    }
    report.reason = "";
    report.review = review(dir, base, result.tree, config);
    console.log(`factory: review ${report.review.verdict}\n${findingLines(report.review)}`);
    if (report.review.verdict !== "fail") return report;
    feedback = `The checks pass, but a reviewer found problems. Fix the real ones. If one is wrong, say why in ${WORK}/summary.md.\n\n${findingLines(report.review)}\n`;
  }
  return report;
}

function end(report, reason) {
  return { ...report, reason };
}

// ---- GitHub --------------------------------------------------------------------------------

/** Text from an agent, made safe to show: no pings, no hidden comments, not too long. */
function quoted(text, max = 4000) {
  return String(text ?? "")
    .replace(/<!--[\s\S]*?(-->|$)/g, "")
    .replace(/@(?=\w)/g, "@\u200b")
    .replace(/\b(close[sd]?|fix(?:e[sd])?|resolve[sd]?)(:?\s+)(?=\S*#?\d)/gi, "$1\u200b$2")
    .slice(0, max)
    .trim();
}

function prBody(spec, report, summary, runUrl) {
  const verdict = report.review?.verdict ?? "unknown";
  const findings = quoted(findingLines(report.review ?? { findings: [] }));
  return [
    spec.issue ? `Closes #${spec.issue}\n` : "",
    "Built by the factory from a task a person approved. **A person must review and merge this.**\n",
    "## Acceptance criteria\n",
    ...spec.criteria.map((c) => `- [ ] ${quoted(c, 500)}`),
    "\n## Checks\n",
    `- Gate: passed. \`${quoted(report.gate, 200)}\``,
    `- Rounds used: ${Number(report.rounds) || "?"}`,
    `- Reviewer agent: **${["pass", "fail"].includes(verdict) ? verdict : "unknown"}**. This is advice, not approval.`,
    findings ? `\n${findings}` : "",
    runUrl ? `- [Factory run](${runUrl})` : "",
    "\n## The builder's own summary\n",
    quoted(summary) || "None written.",
    "",
  ].join("\n");
}

function label(issue, state) {
  const others = Object.values(LABELS)
    .map(([name]) => name)
    .filter((n) => n !== LABELS[state][0]);
  const have = JSON.parse(gh(["issue", "view", String(issue), "--json", "labels"])).labels.map(
    (l) => l.name,
  );
  const remove = others.filter((n) => have.includes(n)).flatMap((n) => ["--remove-label", n]);
  gh(["issue", "edit", String(issue), "--add-label", LABELS[state][0], ...remove]);
}

function comment(issue, text) {
  gh(["issue", "comment", String(issue), "--body", text]);
}

const runUrl = () =>
  process.env.GITHUB_RUN_ID
    ? `${process.env.GITHUB_SERVER_URL}/${process.env.GITHUB_REPOSITORY}/actions/runs/${process.env.GITHUB_RUN_ID}`
    : "";

function output(name, value) {
  if (process.env.GITHUB_OUTPUT) fs.appendFileSync(process.env.GITHUB_OUTPUT, `${name}=${value}\n`);
  console.log(`factory: ${name}=${value}`);
}

const openWith = (state) =>
  JSON.parse(
    gh([
      "issue",
      "list",
      "--state",
      "open",
      "--label",
      LABELS[state][0],
      "--json",
      "number,title",
      "--limit",
      "100",
    ]),
  );

/** First job of the workflow: may this person start a run, is there room, is the task ready? */
function admit(config) {
  const event = JSON.parse(fs.readFileSync(process.env.GITHUB_EVENT_PATH, "utf8"));
  const { number, title, body } = event.issue;
  const refuse = (why) => {
    label(number, "human");
    comment(
      number,
      `The factory didn't start.\n\n${why}\n\nWhen that is sorted, add the \`${LABELS.ready[0]}\` label again.`,
    );
    output("admitted", "false");
  };
  const who = event.sender.login;
  const access = JSON.parse(
    gh(["api", `repos/${process.env.GITHUB_REPOSITORY}/collaborators/${who}/permission`]),
  );
  if (!["admin", "maintain", "write"].includes(access.permission))
    return refuse("Only someone with write access can start a run.");
  // Use the text from the event: it is what the person who added the label could see.
  const spec = parseSpec(body ?? "", { title, issue: number });
  const problems = specProblems(spec);
  if (problems.length)
    return refuse(
      `The task isn't ready:\n\n${problems.map((p) => `- ${quoted(p, 300)}`).join("\n")}`,
    );
  const busy = [...openWith("building"), ...openWith("review")].filter((i) => i.number !== number);
  if (busy.length >= config.limits.open)
    return refuse(
      `${busy.length} tasks are already building or waiting for review, and the limit is ${config.limits.open}. Review those first.`,
    );
  writeWork(".", "spec.json", spec);
  label(number, "building");
  output("admitted", "true");
}

/** Commit the change on a new branch and open a draft pull request. Never runs the new code. */
function publish(dir, base, spec, report, config, branch) {
  const tree = snapshot(dir);
  const result = gate(dir, base, spec, config, { staticOnly: true, tree });
  console.log(`${result.log}\n${result.line}`);
  if (result.status !== "PASS")
    throw new Stop("The change breaks the task's limits: not published.");
  const summary = readText(path.join(dir, WORK, "summary.md"));
  commit(dir, spec, branch);
  git(["push", "origin", `HEAD:refs/heads/${branch}`], { cwd: dir });
  writeWork(dir, "pr.md", prBody(spec, report, summary, runUrl()));
  const url = must(
    "gh",
    [
      "pr",
      "create",
      "--draft",
      "--head",
      branch,
      "--title",
      quoted(spec.title, 200),
      "--body-file",
      path.join(WORK, "pr.md"),
    ],
    { cwd: dir },
  ).trim();
  if (spec.issue) label(spec.issue, "review");
  console.log(`factory: draft pull request ${url}`);
}

function commit(dir, spec, branch) {
  if (git(["branch", "--show-current"], { cwd: dir }).trim() !== branch)
    git(["checkout", "-q", "-b", branch], { cwd: dir });
  stage({ cwd: dir });
  const refs = spec.issue ? `\n\nRefs #${spec.issue}` : "";
  git(["commit", "-q", "--no-verify", "-m", `${spec.title}${refs}`], { cwd: dir });
}

// ---- Commands ------------------------------------------------------------------------------

function checkSpec(target) {
  const problems = specProblems(loadSpec(target));
  if (!problems.length) return console.log("factory: the task is ready to build.");
  console.log(`factory: not ready.\n${problems.map((p) => `  x ${p}`).join("\n")}`);
  process.exitCode = 1;
}

/** The whole line on this machine, in its own worktree. */
function runLocal(target, opts, config) {
  const spec = loadSpec(target);
  const problems = specProblems(spec);
  if (problems.length)
    throw new Stop(`The task isn't ready:\n${problems.map((p) => `  x ${p}`).join("\n")}`);
  const slug = spec.title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 40);
  const name = spec.issue ? `issue-${spec.issue}` : slug || "task";
  const top = git(["rev-parse", "--show-toplevel"]).trim();
  const dir = path.resolve(top, `../${path.basename(top)}-factory`, name);
  if (fs.existsSync(dir))
    throw new Stop(`${dir} exists. Remove it with: git worktree remove --force "${dir}"`);
  const base = git(["rev-parse", "--verify", `${opts.base ?? "HEAD"}^{commit}`]).trim();
  git(["worktree", "add", "-q", "-b", `factory/${name}`, dir, base]);
  const cwd = path.join(dir, git(["rev-parse", "--show-prefix"]).trim());
  if (
    config.install &&
    exec(config.install, [], { cwd, shell: true, stdio: "inherit" }).status !== 0
  )
    throw new Stop(`"${config.install}" failed in ${cwd}.`);
  const report = build(cwd, base, spec, config);
  writeWork(cwd, "report.json", report);
  if (report.status !== "PASS") {
    throw new Stop(
      `Stopped after ${report.rounds} round(s): a person is needed.\n${report.reason}\nThe work so far is in ${cwd}`,
    );
  }
  if (opts.pr) return publish(cwd, base, spec, report, config, `factory/${name}`);
  commit(cwd, spec, `factory/${name}`);
  console.log(
    `\nfactory: done on branch factory/${name}, in ${cwd}\nReview it, then push it and open a pull request.`,
  );
}

function gateCommand(opts, config) {
  const base = git(["rev-parse", "--verify", `${opts.base ?? "HEAD"}^{commit}`]).trim();
  const result = gate(".", base, loadSpec(opts.spec), config, { staticOnly: opts.static });
  console.log(`${result.log.slice(-8000)}\n${result.line}`);
  process.exitCode = EXIT[result.status];
}

function buildCommand(opts, config) {
  const base = git(["rev-parse", "HEAD"]).trim();
  const report = build(".", base, loadSpec(opts.spec), config);
  writeWork(".", "report.json", report);
  output("status", report.status);
  process.exitCode = EXIT[report.status];
}

function publishCommand(opts, config) {
  const base = git(["rev-parse", "HEAD"]).trim();
  const spec = loadSpec(opts.spec);
  const report = JSON.parse(readText(path.join(WORK, "report.json")) || "{}");
  git(["apply", "--binary", path.join(WORK, "change.patch")]);
  publish(
    ".",
    base,
    spec,
    report,
    config,
    `factory/issue-${spec.issue}-${process.env.GITHUB_RUN_ID ?? "local"}`,
  );
}

/** Last job when anything went wrong: say so on the issue, so no task stops silently. */
function handoff(issue) {
  const report = JSON.parse(readText(path.join(WORK, "report.json")) || "{}");
  const why = quoted(report.reason, 1500).replace(/```/g, "'''");
  label(issue, "human");
  comment(
    issue,
    `The factory stopped and a person is needed.\n\n${why ? `\`\`\`\n${why}\n\`\`\`\n\n` : ""}[Run and its files](${runUrl()}). ` +
      `Often the task needs a clearer criterion or a smaller scope. Edit it, then add \`${LABELS.ready[0]}\` again.`,
  );
}

function status() {
  for (const state of Object.keys(LABELS)) {
    const found = openWith(state);
    console.log(`${LABELS[state][0]} (${found.length})`);
    for (const i of found) console.log(`  #${i.number} ${i.title}`);
  }
}

function labels() {
  for (const [name, color, description] of Object.values(LABELS))
    gh(["label", "create", name, "--color", color, "--description", description, "--force"]);
  console.log(`factory: created ${Object.keys(LABELS).length} labels.`);
}

function main() {
  const { values: opts, positionals } = parseArgs({
    allowPositionals: true,
    options: {
      spec: { type: "string" },
      base: { type: "string" },
      static: { type: "boolean", default: false },
      pr: { type: "boolean", default: false },
    },
  });
  const [command, target] = positionals;
  const commands = {
    "check-spec": () => checkSpec(target),
    run: () => runLocal(target, opts, loadConfig()),
    gate: () => gateCommand(opts, loadConfig()),
    build: () => buildCommand(opts, loadConfig()),
    admit: () => admit(loadConfig()),
    publish: () => publishCommand(opts, loadConfig()),
    handoff: () => handoff(target),
    status,
    labels,
  };
  if (!commands[command]) throw new Stop(`Usage: factory <${Object.keys(commands).join(" | ")}>`);
  commands[command]();
}

try {
  main();
} catch (err) {
  console.error(`factory: ${err instanceof Stop ? err.message : (err.stack ?? err)}`);
  process.exitCode = 2;
}
