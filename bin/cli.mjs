#!/usr/bin/env node
// agent-ready: make a TypeScript repo ready for AI coding agents.
import path from "node:path";
import readline from "node:readline/promises";
import { parseArgs } from "node:util";
import { doctor } from "../lib/doctor.mjs";
import { applyPlan, installAndFormat, makePlan, MODULES } from "../lib/install.mjs";
import { applyUpdate, planUpdate, UPDATES_DIR } from "../lib/update.mjs";

const HELP = `agent-ready: set up a repo so AI coding agents reuse your code, test their work
and show proof in every PR.

Usage
  npx github:maskeynihal/agent-ready init [folder] [options]
  npx github:maskeynihal/agent-ready update [folder] [--dry-run] [--no-install] [-y]
  npx github:maskeynihal/agent-ready doctor [folder]
  npx github:maskeynihal/agent-ready list

Options
  --web <dir>       Front-end folder (default: found automatically, else apps/web)
  --api <dir>       API folder (default: found automatically, else apps/api)
  --pm <name>       npm, pnpm, yarn or bun (default: from your lockfile)
  --only <parts>    Install only these parts, comma-separated (see "list")
  --with <parts>    Add optional parts to the usual ones, e.g. --with factory
  --skip <parts>    Leave these parts out, e.g. --skip dynamodb,e2e
  --force           Overwrite files and scripts that already exist
  --dry-run         Show what would change and stop
  --no-install      Don't run the package manager's install afterwards
  -y, --yes         Don't ask before writing
  -h, --help        Show this help

update brings an installed kit up to this version. Files you haven't changed are
replaced. Files you have changed stay, and ours goes next to them for you to compare.

doctor checks that the setup is wired up: every script the agent files name exists,
verify runs every check, hooks exist and are executable, CLAUDE.md imports AGENTS.md,
skills have a name and description. It exits 1 if anything is broken.

Existing files and scripts are kept unless you pass --force. What was added is
recorded in .agent-ready.json.`;

function parse(argv) {
  const { values, positionals } = parseArgs({
    args: argv,
    allowPositionals: true,
    options: {
      web: { type: "string" },
      api: { type: "string" },
      pm: { type: "string" },
      only: { type: "string" },
      with: { type: "string" },
      skip: { type: "string" },
      force: { type: "boolean", default: false },
      "dry-run": { type: "boolean", default: false },
      "no-install": { type: "boolean", default: false },
      yes: { type: "boolean", short: "y", default: false },
      help: { type: "boolean", short: "h", default: false },
    },
  });
  return { values, positionals };
}

function printPlan(plan) {
  const rel = path.relative(process.cwd(), plan.root) || ".";
  console.log(`\nagent-ready ${plan.version} -> ${rel}`);
  console.log(`  package manager: ${plan.pm}${plan.workspaces ? " (workspaces)" : ""}`);
  console.log(`  web: ${plan.webDir}   api: ${plan.apiDir}`);
  console.log(`  parts: ${plan.enabled.join(", ")}\n`);

  const by = (action) => plan.files.filter((f) => f.action === action).map((f) => f.path);
  const section = (title, items) => {
    if (!items.length) return;
    console.log(`${title} (${items.length})`);
    for (const i of items) console.log(`  ${i}`);
  };
  section("Create", by("create"));
  section("Overwrite", by("overwrite"));
  section("Keep yours (already exists)", by("skip"));
  section(
    "Add scripts",
    plan.scripts.filter((s) => s.action === "add" || s.action === "overwrite").map((s) => `${s.name}: ${s.value}`),
  );
  section(
    "Keep your scripts (ours differ, see --force)",
    plan.scripts.filter((s) => s.action === "keep").map((s) => `${s.name}: yours "${s.existing}", ours "${s.value}"`),
  );
  section("Add dev dependencies", plan.devDependencies.filter((d) => !d.upgradeFrom).map((d) => `${d.name}@${d.range}`));
  section(
    "Upgrade dev dependencies",
    plan.devDependencies.filter((d) => d.upgradeFrom).map((d) => `${d.name}: ${d.upgradeFrom} -> ${d.range}`),
  );
  section("Add to .gitignore", plan.gitignore);
  if (plan.warnings.length) {
    console.log("\nCheck");
    for (const w of plan.warnings) console.log(`  - ${w}`);
  }
}

function nextSteps(plan, installed) {
  const run = plan.pm === "npm" ? "npm run" : `${plan.pm} run`;
  console.log("\nNext");
  if (!installed) console.log(`  - Install the new dev dependencies: ${plan.pm} install`);
  console.log("  - Fill in the project paragraph in AGENTS.md and the lists in docs/inventory.md.");
  console.log(`  - Run ${run} verify:fast, fix or allow-list what it finds, then ${run} verify.`);
  console.log("  - Check the wiring any time with: npx github:maskeynihal/agent-ready doctor");
  console.log("  - Commit in small steps (agent brief, lint, tests, CI) so reviews stay readable.");
  console.log("  - Read the guide: https://github.com/maskeynihal/agent-ready#after-installing");
}

async function confirm(question) {
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
  const answer = (await rl.question(question)).trim().toLowerCase();
  rl.close();
  return answer === "" || answer === "y" || answer === "yes";
}

function printUpdate(plan) {
  console.log(`\nagent-ready ${plan.from} -> ${plan.version}   parts: ${plan.enabled.join(", ")}\n`);
  const section = (title, items) => {
    if (items.length) console.log([`${title} (${items.length})`, ...items.map((i) => `  ${i}`)].join("\n"));
  };
  const files = (action) => plan.files.filter((f) => f.action === action).map((f) => f.path);
  const values = [...plan.scripts, ...plan.devDependencies];
  const lines = (action, show) => values.filter((v) => v.action === action).map(show);
  section("New", [...files("add"), ...lines("add", (v) => `${v.name}: ${v.value}`)]);
  section("Replace (you haven't changed these)", [...files("replace"), ...lines("replace", (v) => `${v.name}: ${v.current} -> ${v.value}`)]);
  section("Keep yours, and compare with ours", [...files("compare"), ...lines("compare", (v) => `${v.name}: yours "${v.current}", ours "${v.value}"`)]);
  section("Leave out (you removed these)", [...files("removed"), ...lines("removed", (v) => v.name)]);
  return ["add", "replace", "compare"].some((a) => files(a).length || values.some((v) => v.action === a));
}

async function update(target, values) {
  const plan = planUpdate(target);
  if (!printUpdate(plan)) {
    console.log("Already up to date.");
    if (!values["dry-run"]) applyUpdate(plan, { install: false });
    return;
  }
  if (values["dry-run"]) {
    console.log("\nDry run: nothing was written.");
    return;
  }
  if (!values.yes && process.stdin.isTTY && !(await confirm("\nMake these changes? [Y/n] "))) {
    console.log("Nothing was written.");
    return;
  }
  const { changed, compare, installOk } = applyUpdate(plan, { install: !values["no-install"] });
  console.log(`\nUpdated ${changed.length} file(s).`);
  if (!installOk) console.log(`  - The install failed. Run ${plan.pm} install yourself.`);
  if (compare.length) {
    console.log(`\nYou changed ${compare.length} file(s) that we changed too. Yours are untouched. Compare each one:`);
    for (const f of compare) console.log(`  git diff --no-index ${f} ${UPDATES_DIR}/${f}.new`);
    console.log(`Copy over what you want, then delete ${UPDATES_DIR}/.`);
  }
  console.log("\nNext: review the diff, run doctor and verify:fast, then commit. If the guard changed, it asks for a person's approval.");
}

async function main() {
  const { values, positionals } = parse(process.argv.slice(2));
  const [command = "help", target] = positionals;
  if (values.help || command === "help") {
    console.log(HELP);
    return;
  }
  if (command === "doctor") {
    const { root, errors, warnings } = doctor(target ?? ".");
    const shown = path.relative(process.cwd(), root);
    console.log(`agent-ready doctor: ${shown.startsWith("..") ? root : shown || "."}`);
    for (const e of errors) console.log(`  x ${e}`);
    for (const w of warnings) console.log(`  ! ${w}`);
    console.log(errors.length ? `\n${errors.length} problem(s) to fix.` : "\nThe agent setup is wired up.");
    if (errors.length) process.exitCode = 1;
    return;
  }
  if (command === "list") {
    for (const m of MODULES) console.log(`${m.name.padEnd(9)} ${m.summary}${m.optional ? " [optional]" : ""}`);
    return;
  }
  if (command === "update") return update(target, values);
  if (command !== "init") {
    console.error(`Unknown command "${command}".\n\n${HELP}`);
    process.exitCode = 1;
    return;
  }

  const plan = makePlan({
    target: target ?? ".",
    web: values.web,
    api: values.api,
    pm: values.pm,
    only: values.only,
    with: values.with,
    skip: values.skip,
    force: values.force,
  });
  printPlan(plan);
  if (values["dry-run"]) {
    console.log("\nDry run: nothing was written.");
    return;
  }
  if (!values.yes && process.stdin.isTTY && !(await confirm("\nWrite these changes? [Y/n] "))) {
    console.log("Nothing was written.");
    return;
  }

  const { written } = applyPlan(plan);
  console.log(`\nWrote ${written.length} files and updated package.json.`);
  let installed = false;
  if (!values["no-install"]) installed = installAndFormat(plan, written).installed;
  nextSteps(plan, installed);
}

main().catch((err) => {
  console.error(`agent-ready: ${err instanceof Error ? err.message : String(err)}`);
  process.exitCode = 1;
});
