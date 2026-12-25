// `agent-ready doctor`: check that the agent setup in a repo is wired up.
//
// A harness that never hands the agent its instructions, or a definition of done that
// silently lost a check, fails quietly: agents still run, they just do worse. These checks
// catch that kind of wiring fault, the way a test catches a broken import.
import fs from "node:fs";
import path from "node:path";
import { claudeEntries, isShared, splitFrontmatter } from "./claude.mjs";

const CHECKS = ["typecheck", "lint", "test", "guard", "format:check", "lint:deps", "test:int", "knip", "dup", "test:e2e"];
const RUN = /\b(?:npm|pnpm|yarn|bun) run ([\w:-]+)/g;
const AGENTS_MAX_LINES = 150;

const read = (p) => (fs.existsSync(p) ? fs.readFileSync(p, "utf8") : null);

function walk(dir, keep) {
  if (!fs.existsSync(dir)) return [];
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const full = path.join(dir, e.name);
    if (e.isDirectory()) return e.name === "node_modules" ? [] : walk(full, keep);
    return keep(full) ? [full] : [];
  });
}

/** Files agents or hooks read that may name package scripts. */
function agentFiles(root) {
  const fixed = ["AGENTS.md", "CLAUDE.md", "docs/inventory.md", ".cursor/BUGBOT.md"].map((f) => path.join(root, f));
  const dirs = [".agents", ".cursor/rules", ".cursor/hooks", ".claude/hooks", ".claude/skills", ".claude/rules", ".github/workflows"];
  const walked = dirs.flatMap((d) => walk(path.join(root, d), (f) => /\.(md|mdc|sh|ya?ml)$/.test(f)));
  return [...fixed.filter((f) => fs.existsSync(f)), ...walked];
}

/** Every `x` in `npm run x` must be a script, or the agent is told to run something that isn't there. */
function scriptsNamed(root, scripts, out) {
  for (const file of agentFiles(root)) {
    const text = read(file);
    const rel = path.relative(root, file);
    for (const [, name] of text.matchAll(RUN)) {
      if (!(name in scripts)) out.error(`${rel} runs "${name}", but package.json has no such script.`);
    }
  }
}

function runsOf(scripts, name, seen = new Set()) {
  if (seen.has(name) || !(name in scripts)) return seen;
  seen.add(name);
  for (const [, step] of String(scripts[name]).matchAll(/\brun\s+([\w:-]+)/g)) runsOf(scripts, step, seen);
  return seen;
}

/** verify is the definition of done: it must run every check the repo has. */
function verifyComplete(scripts, out) {
  if (!scripts.verify) {
    out.error('No "verify" script: agents have no single command that means done.');
    return;
  }
  const runs = runsOf(scripts, "verify");
  for (const check of CHECKS) {
    if (check in scripts && !runs.has(check)) out.error(`"verify" doesn't run "${check}", so an agent can pass verify while ${check} fails.`);
  }
  if (!scripts["verify:fast"]) out.warn('No "verify:fast" script: the stop hooks run it.');
}

function executable(root, rel, from, out) {
  const file = path.join(root, rel);
  if (!fs.existsSync(file)) out.error(`${from} runs ${rel}, which doesn't exist.`);
  else if (process.platform !== "win32" && !(fs.statSync(file).mode & 0o111)) out.error(`${rel} isn't executable (chmod +x ${rel}).`);
}

function hooks(root, out) {
  for (const tool of [".claude", ".cursor"]) {
    const hook = `${tool}/hooks/verify-on-stop.sh`;
    const shared = ".agents/hooks/verify-state.sh";
    if (read(path.join(root, hook))?.includes(shared)) executable(root, shared, hook, out);
  }
  const claude = read(path.join(root, ".claude/settings.json"));
  if (claude) {
    for (const [, rel] of claude.matchAll(/CLAUDE_PROJECT_DIR\\?"?\/([\w./-]+)/g)) executable(root, rel, ".claude/settings.json", out);
  }
  const cursor = read(path.join(root, ".cursor/hooks.json"));
  if (cursor) {
    for (const [, rel] of cursor.matchAll(/"command"\s*:\s*"(?:\.\/)?([\w./-]+\.sh)"/g)) executable(root, rel, ".cursor/hooks.json", out);
  }
}

function briefs(root, out) {
  const agents = read(path.join(root, "AGENTS.md"));
  if (!agents) {
    out.error("No AGENTS.md: most coding agents look for it first.");
    return;
  }
  const claude = read(path.join(root, "CLAUDE.md"));
  if (claude !== null && !/@AGENTS\.md\b/.test(claude)) out.error("CLAUDE.md doesn't import @AGENTS.md, so Claude Code never reads it.");
  if (agents.includes("<One paragraph")) out.warn("AGENTS.md still has the placeholder project paragraph.");
  const lines = agents.split("\n").length;
  if (lines > AGENTS_MAX_LINES) out.warn(`AGENTS.md is ${lines} lines. Every agent reads all of it on every task; move detail into skills or rules.`);
}

function skills(root, out) {
  const dir = path.join(root, ".agents/skills");
  if (!fs.existsSync(dir)) return;
  for (const e of fs.readdirSync(dir, { withFileTypes: true }).filter((d) => d.isDirectory())) {
    const text = read(path.join(dir, e.name, "SKILL.md"));
    const rel = `.agents/skills/${e.name}/SKILL.md`;
    if (text === null) {
      out.error(`${rel} is missing.`);
      continue;
    }
    const front = /^---\n([\s\S]*?)\n---/.exec(text)?.[1] ?? "";
    const name = /^name:\s*(.+)$/m.exec(front)?.[1]?.trim();
    if (name !== e.name) out.error(`${rel}: "name" should be "${e.name}", found "${name ?? "nothing"}".`);
    const description = /^description:\s*(\S.*)$/m.exec(front)?.[1];
    if (text.includes(`Read \`${rel}\` and follow it`)) out.error(`${rel} points at itself, so its steps are lost. Restore it from Git.`);
    if (!description) out.error(`${rel} has no description, so agents can't tell when to use it.`);
  }
}

/** Claude Code finds skills and path rules only through their entries under .claude. */
function claudeCode(root, out) {
  if (!fs.existsSync(path.join(root, "CLAUDE.md"))) return;
  const shared = [".agents/skills", ".cursor/rules"].flatMap((d) => walk(path.join(root, d), (f) => /(?:SKILL\.md|\.mdc)$/.test(f)));
  const texts = new Map(shared.map((f) => [path.relative(root, f).split(path.sep).join("/"), read(f)]));
  for (const { path: rel, content } of claudeEntries(new Map([...texts].filter(([f]) => isShared(f))))) {
    const source = /`([^`]+)`/.exec(content.split("\n---\n")[1])[1];
    const what = rel.includes("/skills/") ? "skill" : "rule";
    const entry = read(path.join(root, rel));
    const fix = "Run `agent-ready update`, or copy the change over.";
    if (entry === null) out.warn(`Claude Code won't load ${source} by itself: there is no ${rel}. ${fix}`);
    else if (entry.includes(source) && !sameScope(entry, content)) out.warn(`${rel} has ${what === "skill" ? "a different description" : "different paths"} from ${source}, so Claude Code loads the ${what} at the wrong time. ${fix}`);
  }
}

/** Same description and paths, whatever the quoting and layout. */
function sameScope(a, b) {
  const [x, y] = [a, b].map(splitFrontmatter);
  const plain = (part) => part?.front.replace(/["'\s]/g, "");
  return plain(x) === plain(y);
}

/** Template tokens or condition markers left in installed files mean the install went wrong. */
function leftovers(root, record, out) {
  for (const rel of record?.files ?? []) {
    const text = read(path.join(root, rel));
    if (text === null) continue;
    if (/__(?:RUN|EXEC|EXEC_LOCAL|INSTALL_CI|PM|WEB_DIR|API_DIR|SRC_DIRS|SRC_DIRS_JSON|ROOT_REL)__/.test(text)) out.error(`${rel} still has an unfilled template token.`);
    if (/^\s*(?:#|\/\/)\s*@(?:if|endif)\b/m.test(text)) out.error(`${rel} still has an @if/@endif marker.`);
  }
}

function evals(root, out) {
  const text = read(path.join(root, "evals/tasks.json"));
  if (text === null) return;
  let config;
  try {
    config = JSON.parse(text);
  } catch {
    out.error("evals/tasks.json isn't valid JSON.");
    return;
  }
  const tasks = config.tasks ?? [];
  if (!tasks.length) out.warn("evals/tasks.json has no tasks yet, so setup changes can't be measured (see evals/README.md).");
  for (const t of tasks) {
    for (const key of ["id", "base", "prompt", "check"]) if (!t[key]) out.error(`evals task ${t.id ?? "?"} has no "${key}".`);
    if (t.split && !["dev", "holdout"].includes(t.split)) out.error(`evals task ${t.id}: split must be "dev" or "holdout".`);
  }
}

/** Paths that agent files name but the repo doesn't have: an agent follows them, or gives up. */
function stalePaths(root, out) {
  for (const file of agentFiles(root).filter((f) => /\.(md|mdc)$/.test(f))) {
    const named = [...read(file).matchAll(/`(?:\.\/)?((?:[\w.@-]+\/)+[\w.@-]+\.\w+)`/g)].map((m) => m[1]);
    const gone = [...new Set(named)].filter((p) => fs.existsSync(path.join(root, p.split("/")[0])) && !fs.existsSync(path.join(root, p)));
    if (gone.length) out.warn(`${path.relative(root, file)} names files that don't exist: ${gone.join(", ")}. Fix the path or remove the line.`);
  }
}

/** Every dependency of the root and of packages up to two folders down. */
function allDependencies(root) {
  const dirs = (dir) =>
    fs.readdirSync(dir, { withFileTypes: true }).filter((e) => e.isDirectory() && e.name !== "node_modules" && !e.name.startsWith(".")).map((e) => path.join(dir, e.name));
  const first = dirs(root);
  const found = new Set();
  for (const dir of [root, ...first, ...first.flatMap(dirs)]) {
    const text = read(path.join(dir, "package.json"));
    const pkg = text ? JSON.parse(text) : {};
    for (const name of [pkg.name, ...Object.keys({ ...pkg.dependencies, ...pkg.devDependencies })]) if (name) found.add(name);
  }
  return found;
}

/** Libraries the inventory tells agents to use ("Use" is the second column) but nobody installed. */
function staleInventory(root, out) {
  const section = /## Libraries[^\n]*\n([\s\S]*?)(?:\n## |$)/.exec(read(path.join(root, "docs/inventory.md")) ?? "")?.[1];
  if (!section) return;
  const installed = allDependencies(root);
  const named = section.split("\n").map((row) => /`((?:@[\w.-]+\/)?[\w.-]+)`/.exec(row.split("|")[2] ?? "")?.[1]).filter(Boolean);
  const missing = named.filter((name) => !installed.has(name));
  if (missing.length) out.warn(`docs/inventory.md tells agents to use ${missing.join(", ")}, which isn't installed. Update the list to match what you use.`);
}

/** The factory runs with nobody watching, so a broken setting should fail here instead. */
function factory(root, scripts, out) {
  const text = read(path.join(root, "factory/config.json"));
  if (text === null) return;
  let config;
  try {
    config = JSON.parse(text);
  } catch {
    out.error("factory/config.json isn't valid JSON.");
    return;
  }
  const agent = config.agents?.[config.agent];
  if (!Array.isArray(agent?.build) || !Array.isArray(agent?.review)) out.error(`factory/config.json: agent "${config.agent}" needs a "build" and a "review" command.`);
  if (!agent?.hosts?.length) out.error(`factory/config.json: agent "${config.agent}" has no "hosts", so the build job would stop. List the model's API host.`);
  const missing = [...(config.verify ?? "").matchAll(RUN)].map((m) => m[1]).find((name) => !(name in scripts));
  if (!config.verify) out.error('factory/config.json has no "verify" command, so nothing would check the work.');
  else if (missing) out.error(`factory/config.json runs "${missing}", but package.json has no such script.`);
  for (const key of ["rounds", "minutes", "open", "files", "lines"]) {
    if (!(config.limits?.[key] >= 0)) out.error(`factory/config.json: limits.${key} must be a number.`);
  }
  for (const rule of [".github/**", "factory/**", "scripts/factory.mjs", "scripts/guard.mjs"]) {
    if (!config.never?.includes(rule)) out.error(`factory/config.json: "never" must include "${rule}", or a run could change its own rules.`);
  }
  for (const f of ["scripts/factory.mjs", "scripts/guard.mjs", "factory/build.md", "factory/review.md", "factory/sandbox.sh", "factory/proxy.mjs"]) {
    if (!fs.existsSync(path.join(root, f))) out.error(`The factory needs ${f}, which doesn't exist.`);
  }
}

/** Run every check. Returns { errors, warnings } as lists of sentences. */
export function doctor(target = ".") {
  const root = path.resolve(target);
  const errors = [];
  const warnings = [];
  const out = { error: (m) => errors.push(m), warn: (m) => warnings.push(m) };
  const pkgText = read(path.join(root, "package.json"));
  if (pkgText === null) return { root, errors: ["No package.json here."], warnings };
  const scripts = JSON.parse(pkgText).scripts ?? {};
  const recordText = read(path.join(root, ".agent-ready.json"));
  const record = recordText ? JSON.parse(recordText) : null;
  if (!record) warnings.push("No .agent-ready.json: checking anyway.");

  briefs(root, out);
  scriptsNamed(root, scripts, out);
  verifyComplete(scripts, out);
  hooks(root, out);
  skills(root, out);
  claudeCode(root, out);
  leftovers(root, record, out);
  evals(root, out);
  factory(root, scripts, out);
  stalePaths(root, out);
  staleInventory(root, out);
  return { root, errors, warnings };
}
