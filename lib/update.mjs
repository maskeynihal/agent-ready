// `agent-ready update`: bring an installed kit up to this version without losing anyone's edits.
//
// .agent-ready.json records, for each file, a hash of what the kit offered and of what was on
// disk afterwards. So for each file we know two things: did you change it, and did we?
//
//   you didn't, we did   replaced
//   you did, we did      yours stays; ours goes to .agent-ready-updates/ for you to compare
//   we didn't            nothing to do
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { isEntry } from "./claude.mjs";
import { formatFiles, hash, makePlan, RECORD_FILE, saveRecord, withClaudeEntries } from "./install.mjs";

export const UPDATES_DIR = ".agent-ready-updates";

function fileAction(file, known, disk) {
  if (disk === null) return known ? "removed" : "add";
  if (!known) return "yours";
  if (hash(disk) === hash(file.content)) return "same";
  if (!known.source) return "compare"; // installed before hashes were kept: can't tell who changed it
  if (known.source === hash(file.content)) return "same";
  return known.disk === hash(disk) ? "replace" : "compare";
}

/** The same rule for a script or a version range in package.json. */
function valueAction(value, current, ours, known) {
  if (current === value) return "same";
  if (current === undefined) return known ? "removed" : "add";
  if (!known) return "yours";
  if (ours === undefined) return "compare";
  if (ours === value) return "same";
  return current === ours ? "replace" : "compare";
}

export function planUpdate(target = ".") {
  const root = path.resolve(target);
  const recordPath = path.join(root, RECORD_FILE);
  if (!fs.existsSync(recordPath)) throw new Error(`No ${RECORD_FILE} in ${root}. Run "agent-ready init" first.`);
  const record = JSON.parse(fs.readFileSync(recordPath, "utf8"));
  const plan = makePlan({ target: root, only: record.parts.join(","), web: record.web, api: record.api, pm: record.packageManager, force: true });
  const installed = { files: {}, scripts: {}, devDependencies: {}, ...record.installed };

  const withAction = (f) => {
    const full = path.join(root, f.path);
    const disk = fs.existsSync(full) ? fs.readFileSync(full, "utf8") : null;
    const known = installed.files[f.path] ?? (record.files?.includes(f.path) ? {} : null);
    return { ...f, action: fileAction(f, known, disk) };
  };
  // Your edits to a skill or rule stay, so its Claude Code entry is made from your version.
  const kit = plan.files.filter((f) => !isEntry(f.path)).map(withAction);
  const files = withClaudeEntries(plan, kit, (f) => ["add", "replace"].includes(f.action)).map((f) => (f.action ? f : withAction(f)));
  const current = plan.pkg ?? {};
  const have = { ...current.dependencies, ...current.devDependencies };
  const values = (wanted, now, ours, names = []) =>
    Object.entries(wanted).map(([name, value]) => ({
      name,
      value,
      current: now[name],
      action: valueAction(value, now[name], ours[name], names.includes(name)),
    }));
  return {
    ...plan,
    from: record.version,
    record,
    files,
    scripts: values(plan.wantedScripts, current.scripts ?? {}, installed.scripts, record.scripts),
    devDependencies: values(plan.wantedDevDependencies, have, installed.devDependencies, record.devDependencies),
  };
}

function write(root, rel, content, mode) {
  const full = path.join(root, rel);
  fs.mkdirSync(path.dirname(full), { recursive: true });
  fs.writeFileSync(full, content);
  if (mode) fs.chmodSync(full, mode);
}

/** Put our version of each edited file beside the repo's, formatted alike, so a diff is short. */
function writeProposals(plan) {
  const dir = path.join(plan.root, UPDATES_DIR);
  fs.rmSync(dir, { recursive: true, force: true });
  const offered = plan.files.filter((f) => f.action === "compare");
  if (!offered.length) return [];
  write(plan.root, `${UPDATES_DIR}/.gitignore`, "*\n");
  for (const f of offered) write(plan.root, `${UPDATES_DIR}/${f.path}`, f.content);
  formatFiles(plan, offered.map((f) => `${UPDATES_DIR}/${f.path}`), ["--ignore-path", "/dev/null"]);
  const different = [];
  for (const f of offered) {
    const from = path.join(dir, f.path);
    const same = fs.readFileSync(from, "utf8") === fs.readFileSync(path.join(plan.root, f.path), "utf8");
    // A ".new" name keeps linters, test runners and TypeScript away from it.
    if (same) fs.rmSync(from);
    else fs.renameSync(from, `${from}.new`);
    if (!same) different.push(f.path);
  }
  if (!different.length) fs.rmSync(dir, { recursive: true, force: true });
  return different;
}

export function applyUpdate(plan, { install = true, log = console.log } = {}) {
  const changed = plan.files.filter((f) => ["add", "replace"].includes(f.action));
  for (const f of changed) write(plan.root, f.path, f.content, f.mode);
  const pick = (list) => list.filter((x) => ["add", "replace"].includes(x.action));
  const pkg = JSON.parse(fs.readFileSync(plan.pkgPath, "utf8"));
  for (const s of pick(plan.scripts)) (pkg.scripts ??= {})[s.name] = s.value;
  for (const d of pick(plan.devDependencies)) (pkg.devDependencies ??= {})[d.name] = d.value;
  if (pick(plan.scripts).length || pick(plan.devDependencies).length) fs.writeFileSync(plan.pkgPath, `${JSON.stringify(pkg, null, 2)}\n`);
  if (plan.gitignore.length) {
    const file = path.join(plan.root, ".gitignore");
    const before = fs.existsSync(file) ? fs.readFileSync(file, "utf8").replace(/\n?$/, "\n") : "";
    fs.writeFileSync(file, `${before}${plan.gitignore.join("\n")}\n`);
  }

  let installOk = true;
  if (install && pick(plan.devDependencies).length) {
    const [cmd, args] = plan.installCommand;
    log(`\nRunning ${cmd} ${args.join(" ")} ...`);
    installOk = spawnSync(cmd, args, { cwd: plan.root, stdio: "inherit", shell: process.platform === "win32" }).status === 0;
  }
  formatFiles(plan, changed.map((f) => f.path));
  const compare = writeProposals(plan);
  // What we offered counts as seen, so the next update only mentions a file if it changes again.
  saveRecord(plan, {
    offered: plan.files.filter((f) => !["yours", "removed"].includes(f.action)),
    written: changed.map((f) => f.path),
    scripts: plan.scripts.filter((s) => !["yours", "removed"].includes(s.action)),
    devDependencies: plan.devDependencies.filter((d) => !["yours", "removed"].includes(d.action)),
  });
  return { changed: changed.map((f) => f.path), compare, installOk };
}
