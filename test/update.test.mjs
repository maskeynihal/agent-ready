import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { describe, it } from "node:test";
import { fileURLToPath } from "node:url";
import { doctor } from "../lib/doctor.mjs";
import { applyPlan, hash, makePlan } from "../lib/install.mjs";
import { applyUpdate, planUpdate, UPDATES_DIR } from "../lib/update.mjs";

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const RECORD = ".agent-ready.json";
const read = (dir, rel) => fs.readFileSync(path.join(dir, rel), "utf8");
const json = (dir, rel) => JSON.parse(read(dir, rel));
const has = (dir, rel) => fs.existsSync(path.join(dir, rel));
const write = (dir, rel, text) => {
  fs.mkdirSync(path.dirname(path.join(dir, rel)), { recursive: true });
  fs.writeFileSync(path.join(dir, rel), typeof text === "string" ? text : `${JSON.stringify(text, null, 2)}\n`);
};

/** A repo as an older kit left it: `old` maps files to the text that version installed. */
function installedBefore(old = {}, { scripts = {}, devDependencies = {}, options = {} } = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "agent-ready-u-"));
  write(dir, "package.json", { name: "demo" });
  write(dir, "apps/web/x", "");
  write(dir, "apps/api/x", "");
  applyPlan(makePlan({ target: dir, ...options }));
  const record = json(dir, RECORD);
  const pkg = json(dir, "package.json");
  record.version = "0.0.1";
  for (const [rel, text] of Object.entries(old)) {
    if (text === null) {
      fs.rmSync(path.join(dir, rel));
      delete record.installed.files[rel];
      record.files = record.files.filter((f) => f !== rel);
    } else {
      write(dir, rel, text);
      record.installed.files[rel] = { source: hash(text), disk: hash(text) };
    }
  }
  Object.assign(record.installed.scripts, scripts);
  Object.assign(pkg.scripts, scripts);
  Object.assign(record.installed.devDependencies, devDependencies);
  Object.assign(pkg.devDependencies, devDependencies);
  write(dir, RECORD, record);
  write(dir, "package.json", pkg);
  return dir;
}
const update = (dir) => applyUpdate(planUpdate(dir), { install: false, log: () => undefined });
const pending = (dir) => {
  const plan = planUpdate(dir);
  return [...plan.files, ...plan.scripts, ...plan.devDependencies].filter((x) => ["add", "replace", "compare"].includes(x.action));
};

describe("update", () => {
  it("has nothing to do straight after init", () => {
    assert.deepEqual(pending(installedBefore()), []);
  });
  it("makes Claude Code's entries from your skills and rules, not the kit's", () => {
    const dir = installedBefore();
    const record = json(dir, RECORD);
    for (const rel of Object.keys(record.installed.files).filter((f) => /^\.claude\/(skills|rules)\//.test(f))) {
      fs.rmSync(path.join(dir, rel));
      delete record.installed.files[rel];
      record.files = record.files.filter((f) => f !== rel);
    }
    write(dir, RECORD, record);
    const react = ".cursor/rules/react.mdc";
    write(dir, react, read(dir, react).replace("apps/web/**", "ui/**"));
    const bug = ".agents/skills/fix-bug/SKILL.md";
    write(dir, bug, read(dir, bug).replace(/^description: .*$/m, "description: Ours."));
    fs.rmSync(path.join(dir, ".agents/skills/retro"), { recursive: true });
    fs.rmSync(path.join(dir, ".cursor/rules/api.mdc"));
    update(dir);
    assert.match(read(dir, ".claude/rules/react.md"), /- "ui\/\*\*/);
    assert.match(read(dir, ".claude/skills/fix-bug/SKILL.md"), /description: Ours\./);
    assert.equal(has(dir, ".claude/skills/retro/SKILL.md"), false);
    assert.equal(has(dir, ".claude/rules/api.md"), false);
    assert.deepEqual(pending(dir), []);

    write(dir, react, read(dir, react).replace("ui/**", "web/**"));
    assert.ok(doctor(dir).warnings.some((w) => /react\.md has different paths/.test(w)));
    update(dir);
    assert.match(read(dir, ".claude/rules/react.md"), /- "web\/\*\*/);
  });
  it("replaces what you left alone, and keeps it runnable", () => {
    const dir = installedBefore({ "scripts/guard.mjs": "// old guard\n", ".claude/hooks/verify-on-stop.sh": "# old\n" });
    fs.chmodSync(path.join(dir, ".claude/hooks/verify-on-stop.sh"), 0o644);
    update(dir);
    assert.equal(read(dir, "scripts/guard.mjs"), read(ROOT, "template/scripts/guard.mjs"));
    assert.deepEqual(doctor(dir).errors, []);
    assert.deepEqual(pending(dir), []);
  });
  it("adds files that are new in this version", () => {
    const dir = installedBefore({ "scripts/affected.mjs": null });
    update(dir);
    assert.ok(has(dir, "scripts/affected.mjs"));
  });
  it("never overwrites your edits: it puts ours beside them, once", () => {
    const dir = installedBefore({ "AGENTS.md": "# old brief\n" });
    write(dir, "AGENTS.md", "# old brief\nOur app sells tea.\n");
    const { compare, changed } = update(dir);
    assert.deepEqual(compare, ["AGENTS.md"]);
    assert.ok(!changed.includes("AGENTS.md"));
    assert.match(read(dir, "AGENTS.md"), /sells tea/);
    assert.match(read(dir, `${UPDATES_DIR}/AGENTS.md.new`), /How we work/);
    assert.equal(read(dir, `${UPDATES_DIR}/.gitignore`), "*\n");
    assert.deepEqual(update(dir).compare, [], "offered once, until we change it again");
    assert.match(read(dir, "AGENTS.md"), /sells tea/);
  });
  it("says nothing about your edits when we didn't change the file", () => {
    const dir = installedBefore();
    write(dir, "AGENTS.md", `${read(dir, "AGENTS.md")}\nOur app sells tea.\n`);
    assert.deepEqual(pending(dir), []);
  });
  it("doesn't bring back what you deleted, or take over a file that was yours", () => {
    const dir = installedBefore();
    fs.rmSync(path.join(dir, ".cursor/BUGBOT.md"));
    update(dir);
    assert.ok(!has(dir, ".cursor/BUGBOT.md"));
    const mine = fs.mkdtempSync(path.join(os.tmpdir(), "agent-ready-u-"));
    write(mine, "package.json", { name: "m", scripts: { lint: "mine" } });
    write(mine, "eslint.config.mjs", "// mine\n");
    applyPlan(makePlan({ target: mine }));
    update(mine);
    assert.equal(read(mine, "eslint.config.mjs"), "// mine\n");
    assert.equal(json(mine, "package.json").scripts.lint, "mine");
  });
  it("treats scripts and versions the same way", () => {
    const dir = installedBefore({}, { scripts: { dup: "jscpd old", knip: "knip old" }, devDependencies: { knip: "^1.0.0", jscpd: "^1.0.0" } });
    const pkg = json(dir, "package.json");
    pkg.scripts.knip = "knip --mine";
    pkg.devDependencies.jscpd = "^2.0.0";
    delete pkg.scripts["blast-radius"];
    write(dir, "package.json", pkg);
    update(dir);
    const after = json(dir, "package.json");
    assert.equal(after.scripts.dup, "jscpd");
    assert.equal(after.scripts.knip, "knip --mine");
    assert.equal(after.scripts["blast-radius"], undefined);
    assert.notEqual(after.devDependencies.knip, "^1.0.0");
    assert.equal(after.devDependencies.jscpd, "^2.0.0");
  });
  it("only compares when an install is too old to say who changed a file", () => {
    const dir = installedBefore({ "scripts/guard.mjs": "// old guard\n" });
    const record = json(dir, RECORD);
    delete record.installed;
    write(dir, RECORD, record);
    const { compare } = update(dir);
    assert.deepEqual(compare, ["scripts/guard.mjs"]);
    assert.equal(read(dir, "scripts/guard.mjs"), "// old guard\n");
  });
  it("keeps to the parts and folders you installed", () => {
    const dir = installedBefore({}, { options: { skip: "dynamodb,e2e,evals" } });
    update(dir);
    assert.ok(!has(dir, "evals/README.md") && !has(dir, "scripts/factory.mjs") && !has(dir, "playwright.config.ts"));
  });
  it("needs an install to update", () => {
    assert.throws(() => planUpdate(fs.mkdtempSync(path.join(os.tmpdir(), "agent-ready-u-"))), /Run "agent-ready init" first/);
  });
});

describe("the example", () => {
  const dir = path.join(ROOT, "examples/monorepo");
  // Filled in by hand, as a user would.
  const OWN = ["AGENTS.md", "docs/inventory.md", "vitest.config.ts"];

  it("is up to date with the template (if not: node bin/cli.mjs update examples/monorepo)", () => {
    assert.deepEqual(pending(dir).map((x) => x.path ?? x.name), []);
  });
  it("has no edits to the kit's files except its own", () => {
    const { files } = json(dir, RECORD).installed;
    const edited = Object.keys(files).filter((f) => files[f].disk !== hash(read(dir, f)));
    assert.deepEqual(edited.sort(), OWN);
  });
});

describe("doctor: instructions that went out of date", () => {
  it("warns about paths and libraries that aren't there", () => {
    const dir = installedBefore();
    write(dir, "apps/api/src/lib/errors.ts", "x");
    write(dir, "docs/inventory.md", "## Libraries we use\n\n| Need | Use | Not |\n| --- | --- | --- |\n| Dates | `date-fns` | `moment` |\n| Tests | `vitest` | jest |\n| IDs | `crypto.randomUUID()` | x |\n\n## Helpers\n\n| Errors | `apps/api/src/lib/errors.ts` |\n| Old | `apps/api/src/lib/gone.ts` |\n");
    const all = doctor(dir).warnings.join("\n");
    assert.match(all, /docs\/inventory\.md names files that don't exist: apps\/api\/src\/lib\/gone\.ts\./);
    assert.match(all, /tells agents to use date-fns, which isn't installed/);
  });
});
