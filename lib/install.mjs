// Core of `agent-ready init`: work out a plan for a target repo, then apply it.
// No dependencies, so it runs straight from `npx github:...` without an install step.
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { claudeEntries, isShared } from "./claude.mjs";
import { MODULES, MODULE_NAMES } from "./modules.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));
export const TEMPLATE_DIR = path.join(HERE, "..", "template");
export const RECORD_FILE = ".agent-ready.json";
const VERSION = JSON.parse(fs.readFileSync(path.join(HERE, "..", "package.json"), "utf8")).version;

const WEB_CANDIDATES = ["apps/web", "apps/frontend", "apps/client", "packages/web", "frontend", "client", "web"];
const API_CANDIDATES = ["apps/api", "apps/backend", "apps/server", "packages/api", "backend", "server", "api"];

const PM = {
  npm: { run: "npm run", exec: "npx", execLocal: "npx --no-install", installCi: "npm ci", install: ["npm", ["install"]] },
  pnpm: { run: "pnpm run", exec: "pnpm exec", execLocal: "pnpm exec", installCi: "pnpm install --frozen-lockfile", install: ["pnpm", ["install"]] },
  yarn: { run: "yarn run", exec: "yarn", execLocal: "yarn", installCi: "yarn install --immutable", install: ["yarn", ["install"]] },
  bun: { run: "bun run", exec: "bunx", execLocal: "bunx", installCi: "bun install --frozen-lockfile", install: ["bun", ["install"]] },
};

const toPosix = (p) => p.split(path.sep).join("/");
const exists = (p) => fs.existsSync(p);
const readJson = (p) => JSON.parse(fs.readFileSync(p, "utf8"));

/** Work out which package manager the target repo uses. */
export function detectPackageManager(root, pkg) {
  const field = typeof pkg?.packageManager === "string" ? pkg.packageManager.split("@")[0] : "";
  if (field && field in PM) return field;
  if (exists(path.join(root, "pnpm-lock.yaml"))) return "pnpm";
  if (exists(path.join(root, "yarn.lock"))) return "yarn";
  if (exists(path.join(root, "bun.lock")) || exists(path.join(root, "bun.lockb"))) return "bun";
  return "npm";
}

function hasWorkspaces(root, pkg) {
  return Boolean(pkg?.workspaces) || exists(path.join(root, "pnpm-workspace.yaml"));
}

function firstExisting(root, candidates) {
  return candidates.find((c) => exists(path.join(root, c)));
}

/** All files under template/, as posix paths relative to it. */
function templateFiles(dir = TEMPLATE_DIR, prefix = "") {
  const out = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const rel = prefix ? `${prefix}/${entry.name}` : entry.name;
    if (entry.isDirectory()) out.push(...templateFiles(path.join(dir, entry.name), rel));
    else out.push(rel);
  }
  return out.sort();
}

function moduleOwns(mod, file) {
  return mod.files.some((f) => (f.endsWith("/") ? file.startsWith(f) : file === f));
}

/** Keep or drop `@if name` ... `@endif` blocks (comment lines starting with # or //). */
export function applyConditions(text, flags) {
  const out = [];
  const stack = [];
  for (const line of text.split("\n")) {
    const open = line.match(/^\s*(?:#|\/\/)\s*@if\s+(!?)([\w-]+)\s*$/);
    if (open) {
      const on = flags.has(open[2]);
      stack.push(open[1] ? !on : on);
      continue;
    }
    if (/^\s*(?:#|\/\/)\s*@endif\s*$/.test(line)) {
      stack.pop();
      continue;
    }
    if (stack.every(Boolean)) out.push(line);
  }
  return out.join("\n");
}

function replaceTokens(text, tokens) {
  return text.replace(/__([A-Z_]+?)__/g, (m, key) => (key in tokens ? tokens[key] : m));
}

/** Split "a,b" option values and check them against the module list. */
function parseModuleList(value, label) {
  if (!value) return [];
  const names = String(value).split(",").map((s) => s.trim()).filter(Boolean);
  const unknown = names.filter((n) => !MODULE_NAMES.includes(n));
  if (unknown.length) {
    throw new Error(`Unknown ${label} part(s): ${unknown.join(", ")}. Parts: ${MODULE_NAMES.join(", ")}`);
  }
  return names;
}

function knipConfig({ webDir, apiDir, workspaces, srcDirs }) {
  const schema = "https://unpkg.com/knip@6/schema.json";
  const apiEntry = ["src/{main,index,server,app,lambda,handler}.ts"];
  const webEntry = ["src/main.{ts,tsx}"];
  if (workspaces) {
    return {
      $schema: schema,
      workspaces: {
        ".": { entry: ["scripts/*.mjs"], project: ["test/**/*.ts", "e2e/**/*.ts", "scripts/**/*.mjs"] },
        [apiDir]: { entry: apiEntry, project: ["src/**/*.ts"] },
        [webDir]: { entry: webEntry, project: ["src/**/*.{ts,tsx}"] },
        "packages/*": { project: ["src/**/*.ts"] },
      },
    };
  }
  return {
    $schema: schema,
    entry: [...apiEntry.map((e) => `${apiDir}/${e}`), ...webEntry.map((e) => `${webDir}/${e}`)],
    project: [...srcDirs.map((d) => `${d}/**/*.{ts,tsx}`), "test/**/*.ts", "e2e/**/*.ts"],
  };
}

/** Template text. A Windows clone of the kit may have CRLF line endings. */
const readTemplate = (rel) => fs.readFileSync(path.join(TEMPLATE_DIR, rel), "utf8").replace(/\r\n/g, "\n");

/** The repo's own skills and Cursor rules, the kit's and any the team wrote: path -> text. */
function sharedOnDisk(root) {
  const found = new Map();
  for (const [dir, file] of [[".agents/skills", "/SKILL.md"], [".cursor/rules", ""]]) {
    const full = path.join(root, dir);
    for (const name of exists(full) ? fs.readdirSync(full).sort() : []) {
      const rel = `${dir}/${name}${file}`;
      if (isShared(rel) && exists(path.join(root, rel))) found.set(rel, fs.readFileSync(path.join(root, rel), "utf8"));
    }
  }
  return found;
}

/** Where a path really leads, following links even when what they point at doesn't exist yet. */
function realPath(root, rel) {
  let at = fs.realpathSync(root);
  let parts = rel.split("/");
  for (let links = 0; parts.length; ) {
    const next = path.resolve(at, parts.shift());
    if (!fs.lstatSync(next, { throwIfNoEntry: false })?.isSymbolicLink()) at = next;
    else if (++links > 40) return next;
    else {
      const target = path.resolve(at, fs.readlinkSync(next));
      at = path.parse(target).root;
      parts = [...target.slice(at.length).split(path.sep), ...parts].filter(Boolean);
    }
  }
  return at;
}

/**
 * Swap the plan's Claude Code entries for ones that match the skills and rules the repo will have
 * once the plan is applied. `writes(file)` says whether the plan writes a file.
 */
export function withClaudeEntries(plan, files, writes) {
  if (!plan.claude) return files;
  const shared = sharedOnDisk(plan.root);
  for (const f of files) if (isShared(f.path) && writes(f)) shared.set(f.path, f.content);
  // Teams often link .claude/skills to .agents/skills. Claude Code finds those skills already, and
  // an entry would overwrite the skill it points at.
  const taken = new Set([...shared.keys()].map((rel) => realPath(plan.root, rel)));
  const entries = claudeEntries(shared, plan.ruleTexts).filter((e) => !taken.has(realPath(plan.root, e.path)));
  return [...files, ...entries.map((e) => ({ ...e, mode: 0o644, module: "claude" }))];
}

/**
 * Build the plan: every file to write or skip, and the package.json changes.
 * Nothing is written here.
 */
// Packages whose major version must match the kit's companions (peer dependencies).
const MUST_MATCH_MAJOR = ["vitest"];

function majorOf(range) {
  const m = /(\d+)/.exec(String(range));
  return m ? Number(m[1]) : 0;
}

export function makePlan(options = {}) {
  const root = path.resolve(options.target ?? ".");
  if (!exists(root) || !fs.statSync(root).isDirectory()) throw new Error(`No such folder: ${root}`);
  const pkgPath = path.join(root, "package.json");
  const pkg = exists(pkgPath) ? readJson(pkgPath) : null;

  const pm = options.pm ?? detectPackageManager(root, pkg);
  if (!(pm in PM)) throw new Error(`Unsupported package manager: ${pm}. Use npm, pnpm, yarn or bun.`);
  const workspaces = hasWorkspaces(root, pkg);
  const webDir = toPosix(options.web ?? firstExisting(root, WEB_CANDIDATES) ?? "apps/web").replace(/\/$/, "");
  const apiDir = toPosix(options.api ?? firstExisting(root, API_CANDIDATES) ?? "apps/api").replace(/\/$/, "");
  const warnings = [];
  if (!exists(path.join(root, webDir))) warnings.push(`No front-end folder found; using ${webDir}. Pass --web <dir> to change it.`);
  if (!exists(path.join(root, apiDir))) warnings.push(`No API folder found; using ${apiDir}. Pass --api <dir> to change it.`);

  // Which parts to install.
  const only = parseModuleList(options.only, "--only");
  const skip = parseModuleList(options.skip, "--skip");
  const extra = parseModuleList(options.with, "--with");
  let enabled = only.length ? [...only] : MODULES.filter((m) => !m.optional).map((m) => m.name);
  enabled = MODULE_NAMES.filter((n) => enabled.includes(n) || extra.includes(n));
  enabled = enabled.filter((n) => !skip.includes(n));
  const recordFile = path.join(root, RECORD_FILE);
  const installed = exists(recordFile) ? (readJson(recordFile).parts ?? []) : [];
  for (const mod of MODULES) {
    for (const req of mod.requires ?? []) {
      if (enabled.includes(mod.name) && !enabled.includes(req) && !installed.includes(req)) {
        throw new Error(`"${mod.name}" needs "${req}". Add it, or skip "${mod.name}" too.`);
      }
    }
  }
  const mods = MODULES.filter((m) => enabled.includes(m.name));

  // Top-level source folders for the guards (e.g. "apps packages").
  const srcDirs = [...new Set([webDir, apiDir].map((d) => d.split("/")[0]))];
  if (exists(path.join(root, "packages")) && !srcDirs.includes("packages")) srcDirs.push("packages");

  const flags = new Set([...enabled, pm, ...(workspaces ? ["workspaces"] : [])]);
  const p = PM[pm];
  const tokens = {
    WEB_DIR: webDir,
    API_DIR: apiDir,
    RUN: p.run,
    EXEC: p.exec,
    EXEC_LOCAL: p.execLocal,
    INSTALL_CI: p.installCi,
    PM: pm,
    SRC_DIRS: srcDirs.join(" "),
    SRC_DIRS_JSON: JSON.stringify(srcDirs),
  };

  // package.json scripts.
  const tsconfigDirs = [apiDir, webDir]
    .filter((d) => exists(path.join(root, d)))
    .concat(listPackageDirs(root).filter((d) => exists(path.join(root, d, "tsconfig.json"))));
  const typecheck = [...new Set(tsconfigDirs), "."].map((d) => `tsc -p ${d}`).join(" && ");
  const projects = ["unit", "web"].map((n) => `--project ${n}`).join(" ");
  const scriptTokens = {
    ...tokens,
    TYPECHECK: typecheck,
    TEST: `vitest run ${projects}`,
    TEST_WATCH: `vitest ${projects}`,
  };
  const wanted = {};
  for (const mod of mods) {
    for (const [k, v] of Object.entries(mod.scripts ?? {})) wanted[k] = replaceTokens(v, scriptTokens);
  }
  // verify and verify:fast chain every check the repo has, not only the parts in this run, so a
  // partial re-run (--only tests,dynamodb --force) never drops typecheck, lint or e2e from them.
  const existingScripts = pkg?.scripts ?? {};
  const CHECKS = ["typecheck", "lint", "test", "guard", "format:check", "lint:deps", "test:int", "knip", "dup", "test:e2e"];
  const FAST = 4; // the first four make verify:fast
  const addsChecks = CHECKS.some((s) => s in wanted);
  const has = (s) => s in wanted || (addsChecks && s in existingScripts);
  const fast = CHECKS.slice(0, FAST).filter(has);
  const full = CHECKS.slice(FAST).filter(has);
  if (fast.length) wanted["verify:fast"] = fast.map((s) => `${p.run} ${s}`).join(" && ");
  if (fast.length || full.length) {
    wanted.verify = [...(fast.length ? ["verify:fast"] : []), ...full].map((s) => `${p.run} ${s}`).join(" && ");
  }
  // Agent files without the tooling parts: the hooks and the brief still need verify:fast and
  // verify, so build them from the checks the repo already has.
  if (!addsChecks && ["agents", "cursor", "claude"].some((n) => enabled.includes(n))) {
    const found = ownChecks(existingScripts);
    // A bare "vitest" watches; --run makes it run once.
    const once = (s) => `${p.run} ${s}${BARE_VITEST.test(existingScripts[s] ?? "") ? (pm === "npm" ? " -- --run" : " --run") : ""}`;
    if (!existingScripts["verify:fast"] && (found.length || existingScripts.verify)) {
      wanted["verify:fast"] = (found.length ? found : ["verify"]).map(once).join(" && ");
    }
    if (!existingScripts.verify && (found.length || existingScripts["verify:fast"])) {
      const slow = CHECKS.slice(FAST).filter((s) => usable(existingScripts, s));
      wanted.verify = ["verify:fast", ...slow].map(once).join(" && ");
    }
    if (!found.length && !existingScripts.verify && !existingScripts["verify:fast"]) {
      warnings.push(
        `No check scripts found, so agents have nothing that means "done" and the stop hooks can't check their work. Add "verify:fast" and "verify" scripts that run your typecheck, lint and tests, or install the quality and tests parts.`,
      );
    } else if (wanted["verify:fast"] && WATCHES.test(existingScripts.test ?? "") && !found.includes("test")) {
      warnings.push(`"test" watches for changes, so verify:fast leaves it out. Add a run-once test command to verify:fast.`);
    }
  }
  // The e2e config starts the app with dev:api and dev:web. Point them at workspace scripts if we can.
  if (enabled.includes("e2e")) {
    for (const [script, dir] of [["dev:api", apiDir], ["dev:web", webDir]]) {
      const wsPkg = path.join(root, dir, "package.json");
      if (workspaces && exists(wsPkg) && readJson(wsPkg).scripts?.dev) {
        wanted[script] = pm === "npm" ? `npm run dev -w ${dir}` : pm === "pnpm" ? `pnpm --dir ${dir} run dev` : `cd ${dir} && ${p.run} dev`;
      }
    }
  }
  const current = pkg?.scripts ?? {};
  const scripts = Object.entries(wanted).map(([name, value]) => ({
    name,
    value,
    action: !(name in current) ? "add" : current[name] === value ? "same" : options.force ? "overwrite" : "keep",
    existing: current[name],
  }));

  // Conditions on what the repo will have, not on the parts in this run, so the agent files only
  // name commands that exist: "@if script-test-int", "@if uses-dynamodb".
  for (const name of [...Object.keys(current), ...Object.keys(wanted)]) flags.add(`script-${name.replaceAll(":", "-")}`);
  const deps = [pkg, readPackage(path.join(root, apiDir))].flatMap((j) => Object.keys({ ...j?.dependencies, ...j?.devDependencies }));
  if (enabled.includes("tests") || deps.includes("vitest")) flags.add("uses-vitest");
  if (flags.has("script-test-int") || deps.some((d) => d.startsWith("@aws-sdk/") && d.includes("dynamodb"))) flags.add("uses-dynamodb");

  // "@if part-agents": the repo has the part, from this run or an earlier one.
  for (const name of [...enabled, ...installed]) flags.add(`part-${name}`);

  // Files.
  let files = [];
  for (const rel of templateFiles()) {
    // An optional part's files belong to it alone, even inside a folder another part owns.
    const owner = MODULES.find((m) => m.optional && moduleOwns(m, rel));
    const mod = owner ? mods.find((m) => m === owner) : mods.find((m) => moduleOwns(m, rel));
    if (!mod) continue;
    if (rel.startsWith(".cursor/") && !enabled.includes("cursor")) continue;
    if (rel === ".github/workflows/guard.yml" && !enabled.includes("guards") && !exists(path.join(root, "scripts/guard.mjs"))) continue;
    const dest = replaceTokens(rel, tokens);
    const rootRel = toPosix(path.relative(path.dirname(path.join(root, dest)), root)) || ".";
    const raw = readTemplate(rel);
    const content = replaceTokens(applyConditions(raw, flags), { ...tokens, ROOT_REL: rootRel });
    const mode = fs.statSync(path.join(TEMPLATE_DIR, rel)).mode & 0o111 ? 0o755 : 0o644;
    files.push({ path: dest, content, mode, module: mod.name });
  }
  if (enabled.includes("guards")) {
    const knip = knipConfig({ webDir, apiDir, workspaces, srcDirs });
    files.push({ path: "knip.json", content: `${JSON.stringify(knip, null, 2)}\n`, mode: 0o644, module: "guards" });
  }
  for (const f of files) f.action = !exists(path.join(root, f.path)) ? "create" : options.force ? "overwrite" : "skip";

  // Claude Code's entries for the shared skills and rules, also when a later run adds a part.
  const claude = flags.has("part-claude") && !skip.includes("claude");
  const known = exists(recordFile) ? (readJson(recordFile).installed?.files ?? {}) : {};
  // Rules this repo gets no Cursor copy of, so Claude Code's entry has to hold the text. One you deleted stays deleted.
  const ruleTexts = new Map();
  for (const rel of templateFiles().filter((f) => f.startsWith(".cursor/rules/"))) {
    if (known[rel] || files.some((f) => f.path === rel)) continue;
    if (rel.endsWith("/dynamodb.mdc") && !flags.has("uses-dynamodb")) continue;
    ruleTexts.set(rel, replaceTokens(applyConditions(readTemplate(rel), flags), tokens));
  }
  const planned = files.length;
  files = withClaudeEntries({ root, claude, ruleTexts }, files, (f) => f.action !== "skip");
  for (const f of files.slice(planned)) {
    const target = path.join(root, f.path);
    // An entry nobody edited follows its source: it may have pointed elsewhere before this run.
    const stale = exists(target) && known[f.path]?.disk === hash(fs.readFileSync(target, "utf8")) && known[f.path].source !== hash(f.content);
    f.action = !exists(target) ? "create" : options.force || stale ? "overwrite" : "skip";
  }

  // Dev dependencies.
  const have = { ...pkg?.dependencies, ...pkg?.devDependencies };
  const devDependencies = [];
  for (const mod of mods) {
    for (const [name, range] of Object.entries(mod.devDependencies ?? {})) {
      if (devDependencies.some((d) => d.name === name)) continue;
      if (!(name in have)) {
        devDependencies.push({ name, range });
      } else if (MUST_MATCH_MAJOR.includes(name) && majorOf(have[name]) < majorOf(range)) {
        // e.g. Vitest 3 with our @vitest/coverage-v8 5: npm refuses to install. Upgrade it and say so.
        devDependencies.push({ name, range, upgradeFrom: have[name] });
        warnings.push(`Upgrading ${name} from ${have[name]} to ${range}: the kit's test tooling needs it. Check its changelog for breaking changes.`);
      }
    }
  }

  const wantedDevDependencies = Object.assign({}, ...mods.map((m) => m.devDependencies ?? {}));

  // .gitignore lines.
  const gitignorePath = path.join(root, ".gitignore");
  const ignored = exists(gitignorePath) ? fs.readFileSync(gitignorePath, "utf8").split(/\r?\n/).map((l) => l.trim()) : [];
  const gitignore = [...new Set(mods.flatMap((m) => m.gitignore ?? []))].filter(
    (l) => !ignored.includes(l) && !ignored.includes(l.replace(/\/$/, "")),
  );

  if (enabled.includes("e2e") && !wanted["dev:api"] && !current["dev:api"]) {
    warnings.push(`Add "dev:api" and "dev:web" scripts that start your API on :3000 and web app on :5173 (Playwright uses them).`);
  }
  if (files.some((f) => f.path === "tsconfig.base.json" && f.action === "skip")) {
    warnings.push(
      "Your tsconfig.base.json was kept. .cursor/rules/typescript.mdc describes the kit's strict flags, and the web tsconfig may lack the jest-dom types: make the rule match your config, or adopt the kit's (--force --only quality).",
    );
  }
  if (enabled.includes("factory")) {
    warnings.push(
      "The factory stays off until you set it up: run `scripts/factory.mjs labels`, add the agent's key as a secret and set the variable FACTORY_ENABLED=true. Read the security notes first: https://maskeynihal.github.io/agent-ready/guide/software-factory",
    );
    if (!wanted["verify:fast"] && !current["verify:fast"]) warnings.push(`factory/config.json runs verify:fast, which this repo doesn't have. Add it, or change "verify".`);
  }
  if (enabled.includes("dynamodb") && !exists(path.join(root, apiDir, "src/db/table.ts"))) {
    warnings.push(`test/dynamodb/helpers.ts imports ${apiDir}/src/db/table.ts. Point it at your table definition.`);
  }

  return { claude, ruleTexts, root, pkgPath, pkg, pm, workspaces, webDir, apiDir, enabled, files, scripts, devDependencies, gitignore, warnings, version: VERSION, wantedScripts: wanted, wantedDevDependencies, installCommand: p.install };
}

function readPackage(dir) {
  const file = path.join(dir, "package.json");
  return exists(file) ? readJson(file) : null;
}

// Test commands that never end by themselves would hang the stop hook.
const WATCHES = /--watch\b(?!=false)|--ui\b|(?:^|&&\s*)vitest(?!\s+(?:run|related)\b)/;

const BARE_VITEST = /^vitest(?:\s+(?!run\b|related\b|--ui|--watch)[^&|;]*)?$/;
const usable = (scripts, s) => s in scripts && (BARE_VITEST.test(scripts[s]) || !WATCHES.test(scripts[s])) && !/no test specified/.test(scripts[s]);

/** Quick checks a repo already has, in the order to run them. verify:fast is built from these. */
function ownChecks(scripts) {
  const typecheck = ["typecheck", "type-check", "check-types"].find((s) => s in scripts);
  return [typecheck, "lint", "test", "guard"].filter((s) => s && usable(scripts, s));
}

function listPackageDirs(root) {
  const dir = path.join(root, "packages");
  if (!exists(dir)) return [];
  return fs
    .readdirSync(dir, { withFileTypes: true })
    .filter((e) => e.isDirectory())
    .map((e) => `packages/${e.name}`);
}

/** Write the plan to disk. Returns the record that is saved as .agent-ready.json. */
export function applyPlan(plan) {
  const { root } = plan;
  const written = [];
  for (const f of plan.files) {
    if (f.action === "skip") continue;
    const target = path.join(root, f.path);
    fs.mkdirSync(path.dirname(target), { recursive: true });
    fs.writeFileSync(target, f.content);
    fs.chmodSync(target, f.mode);
    written.push(f.path);
  }

  const pkg = plan.pkg ?? { name: path.basename(root), private: true, version: "0.0.0" };
  pkg.scripts ??= {};
  const scriptsAdded = [];
  for (const s of plan.scripts) {
    if (s.action === "add" || s.action === "overwrite") {
      pkg.scripts[s.name] = s.value;
      scriptsAdded.push(s.name);
    }
  }
  pkg.devDependencies ??= {};
  for (const d of plan.devDependencies) pkg.devDependencies[d.name] = d.range;
  pkg.devDependencies = Object.fromEntries(Object.entries(pkg.devDependencies).sort(([a], [b]) => a.localeCompare(b)));
  fs.writeFileSync(plan.pkgPath, `${JSON.stringify(pkg, null, 2)}\n`);

  if (plan.gitignore.length) {
    const gi = path.join(root, ".gitignore");
    const before = exists(gi) ? fs.readFileSync(gi, "utf8") : "";
    const sep = before && !before.endsWith("\n") ? "\n" : "";
    fs.writeFileSync(gi, `${before}${sep}${before ? "\n" : ""}# agent-ready\n${plan.gitignore.join("\n")}\n`);
  }

  const record = saveRecord(plan, {
    offered: plan.files.filter((f) => f.action !== "skip"),
    written,
    scripts: plan.scripts.filter((s) => ["add", "overwrite"].includes(s.action)),
    devDependencies: plan.devDependencies.map((d) => ({ name: d.name, value: d.range })),
  });
  return { written, scriptsAdded, record };
}

export const hash = (text) => createHash("sha256").update(text).digest("hex").slice(0, 16);

/**
 * Remember what was installed. For each file: a hash of the kit's version (source) and of the
 * file on disk after formatting (disk), so `update` can tell your edits from ours.
 */
export function saveRecord(plan, { offered, written, scripts, devDependencies }) {
  const { root } = plan;
  const recordPath = path.join(root, RECORD_FILE);
  const previous = exists(recordPath) ? readJson(recordPath) : {};
  const files = { ...previous.installed?.files };
  for (const f of offered) {
    const disk = written.includes(f.path) || !files[f.path] ? hash(fs.readFileSync(path.join(root, f.path), "utf8")) : files[f.path].disk;
    files[f.path] = { source: hash(f.content), disk: written.includes(f.path) || files[f.path] ? disk : "edited" };
  }
  const named = (list) => Object.fromEntries(list.map((x) => [x.name, x.value]));
  const sorted = (o) => Object.fromEntries(Object.entries(o).sort(([a], [b]) => (a < b ? -1 : 1)));
  const union = (before = [], now) => [...new Set([...before, ...now])].sort();
  const record = {
    version: plan.version,
    parts: MODULE_NAMES.filter((n) => plan.enabled.includes(n) || previous.parts?.includes(n)),
    packageManager: plan.pm,
    web: plan.webDir,
    api: plan.apiDir,
    files: union(previous.files, written),
    scripts: union(previous.scripts, scripts.map((s) => s.name)),
    devDependencies: union(previous.devDependencies, devDependencies.map((d) => d.name)),
    installed: {
      files: sorted(files),
      scripts: sorted({ ...previous.installed?.scripts, ...named(scripts) }),
      devDependencies: sorted({ ...previous.installed?.devDependencies, ...named(devDependencies) }),
    },
  };
  fs.writeFileSync(recordPath, `${JSON.stringify(record, null, 2)}\n`);
  formatFiles(plan, [RECORD_FILE]);
  return record;
}

/** Format files with the repo's own Prettier, if the kit's quality part is there and installed. */
export function formatFiles(plan, files, extra = []) {
  const targets = files.filter((f) => /\.(m?[jt]sx?|cjs|json|md|ya?ml)$/.test(f));
  if (!targets.length || !plan.enabled.includes("quality") || !exists(path.join(plan.root, "node_modules/prettier"))) return;
  const [cmd, ...args] = PM[plan.pm].execLocal.split(" ");
  spawnSync(cmd, [...args, "prettier", "--write", "--log-level", "warn", ...extra, ...targets], {
    cwd: plan.root,
    stdio: "inherit",
    shell: process.platform === "win32",
  });
}

/** Run the package manager's install, then format the files we wrote. */
export function installAndFormat(plan, written, log = console.log) {
  const [cmd, args] = PM[plan.pm].install;
  log(`\nRunning ${cmd} ${args.join(" ")} ...`);
  const res = spawnSync(cmd, args, { cwd: plan.root, stdio: "inherit", shell: process.platform === "win32" });
  if (res.status !== 0) return { installed: false };
  formatFiles(plan, [...written, "package.json"]);
  // Formatting changed the files, so take their hashes again.
  saveRecord(plan, { offered: plan.files.filter((f) => written.includes(f.path)), written, scripts: [], devDependencies: [] });
  return { installed: true };
}

export { MODULES, PM };
