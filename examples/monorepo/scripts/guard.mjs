#!/usr/bin/env node
// Guard: fails when a branch makes the checks weaker instead of making the code pass them.
//
// It reads your changes against the base branch (committed and uncommitted) and reports:
//   errors   - focused or skipped tests added (.only, .skip, .todo, .fails, xit, fit ...)
//            - a test file deleted while the file it tests still exists
//            - a coverage threshold lowered or removed
//            - a lint rule switched to "off" or "warn" in an existing ESLint config
//            - a strict TypeScript flag set to false in an existing tsconfig
//            - a lint-suppression comment without a reason, or a ts-nocheck comment
//            - a lint restriction (a banned import, global or property) removed from an ESLint
//              config, or an architecture rule removed or lowered below "error" in
//              .dependency-cruiser.cjs
//            - a comment that marks a workaround (HACK, XXX, FIXME, "workaround"): agents read
//              such notes as permission and copy the workaround, so fix the cause instead
//            - a check dropped from verify or verify:fast, or "|| true" or --passWithNoTests
//              added to a check script
//   warnings - assertions removed from a test file, an end-to-end spec deleted
//            - a TODO comment that doesn't point to an issue (#123, ABC-123 or a link)
//
// Why a script and not a sentence in AGENTS.md: agents follow checks more reliably than
// advice, and a search that keeps whatever scores best will find any shortcut the checks
// leave open. It is deliberately narrow: a guard that cries wolf gets switched off.
//
// Allow one line by adding `guard-ok: <reason>` to it. Allow a whole branch, after a human
// agreed, with a `Guard-ok: <reason>` trailer in one of its commit messages.
//
// Base: $GUARD_BASE, else the first that exists of origin/HEAD, origin/main, origin/master,
// main, master. Usage: node scripts/guard.mjs [base]
import { spawnSync } from "node:child_process";
import fs from "node:fs";

const SELF = "scripts/guard.mjs";
const OK = /guard-ok:\s*\S/i;
const TEST_FILE = /\.(test|spec)\.[cm]?[jt]sx?$/;
const E2E_FILE = /(^|\/)e2e\//;
const CODE_FILE = /\.[cm]?[jt]sx?$/;
const FOCUS_OR_SKIP =
  /\b(?:it|test|describe|suite|bench)\s*\.\s*(?:only|skip|todo|fails)\b|\b(?:xit|xtest|xdescribe|fit|fdescribe)\s*\(/;
const BARE_DISABLE = /(?:\/\/|\/\*)\s*eslint-disable(?:-next-line|-line)?\b(?![^\n]*\s--\s)/;
const NOCHECK = /(?:\/\/|\/\*)\s*@ts-nocheck\b/;
const VITEST_CONFIG = /(^|\/)vit(?:est|e)\.config\.[cm]?[jt]s$/;
const THRESHOLD = /\b(lines|functions|branches|statements)\s*:\s*(\d+(?:\.\d+)?)/;
const ESLINT_CONFIG = /(^|\/)(?:eslint\.config\.[cm]?[jt]s|\.eslintrc(?:\.[a-z]+)?)$/;
const RULE_OFF = /["']([@\w/-]+)["']\s*:\s*\[?\s*(?:["'](?:off|warn)["']|[01]\b)/;
const TSCONFIG = /(^|\/)tsconfig[\w.-]*\.json$/;
const DEPCRUISE_CONFIG = /(^|\/)\.dependency-cruiser\.[cm]?js$/;
const RESTRICTION_KEY = /\b(name|group|property)\s*:\s*(\[[^\]]*\]|"[^"]*"|'[^']*')/g;
const DEP_RULE_NAME = /\bname\s*:\s*["']([\w-]+)["']/;
const SEVERITY_ERROR = /\bseverity\s*:\s*["']error["']/;
const COMMENT = /(?:(?<!:)\/\/|\/\*|^\s*\*)(.*)$/;
const WORKAROUND_UPPER = /\b(?:HACK|XXX|FIXME)\b/;
const WORKAROUND_WORD = /\bwork[- ]?around\b/i;
const TODO = /\bTODO\b/;
const ISSUE_REF = /#\d+|\b[A-Z][A-Z0-9]+-\d+\b|https?:\/\//;
const STRICT_FLAG =
  /"(strict\w*|noImplicit\w+|noUnchecked\w+|noUnused\w+|exactOptionalPropertyTypes|noFallthroughCasesInSwitch|noPropertyAccessFromIndexSignature|useUnknownInCatchVariables|alwaysStrict)"\s*:\s*false/;
const CHECK_SCRIPT =
  /^(verify(?::fast)?|test(?::[\w-]+)?|lint(?::[\w-]+)?|typecheck|format:check|knip|dup|guard)$/;

function git(args) {
  const res = spawnSync("git", args, { encoding: "utf8", maxBuffer: 64 * 1024 * 1024 });
  return res.status === 0 ? res.stdout : null;
}

function findBase(arg) {
  const candidates = [
    arg,
    process.env.GUARD_BASE,
    "origin/HEAD",
    "origin/main",
    "origin/master",
    "main",
    "master",
  ];
  for (const ref of candidates.filter(Boolean)) {
    if (git(["rev-parse", "--verify", "--quiet", `${ref}^{commit}`]) === null) continue;
    const mb = git(["merge-base", "HEAD", ref]);
    if (mb) return { ref, sha: mb.trim() };
  }
  return null;
}

/** Parse `git diff -U0` into { path, status, added: [{line, text}], removed: [text] } per file. */
function parseDiff(text) {
  const files = [];
  let cur = null;
  let line = 0;
  for (const raw of text.split("\n")) {
    if (raw.startsWith("diff --git ")) {
      cur = { path: "", status: "modified", added: [], removed: [], inHunk: false };
      files.push(cur);
    } else if (cur && !cur.inHunk) {
      header(cur, raw);
      if (raw.startsWith("@@")) line = hunkStart(raw);
    } else if (cur) {
      if (raw.startsWith("@@")) line = hunkStart(raw);
      else if (raw.startsWith("+")) cur.added.push({ line: line++, text: raw.slice(1) });
      else if (raw.startsWith("-")) cur.removed.push(raw.slice(1));
    }
  }
  return files;
}

const hunkStart = (raw) => Number(/\+(\d+)/.exec(raw)?.[1] ?? 0);

/** File header lines, before the first hunk: status and path. */
function header(cur, raw) {
  if (raw.startsWith("new file mode")) cur.status = "added";
  else if (raw.startsWith("deleted file mode")) cur.status = "deleted";
  else if (raw.startsWith("rename to ")) cur.path = raw.slice(10);
  else if (raw.startsWith("--- a/")) cur.path ||= raw.slice(6);
  else if (raw.startsWith("+++ b/")) cur.path = raw.slice(6);
  else if (raw.startsWith("@@")) cur.inHunk = true;
}

function untrackedFiles() {
  const out = git(["ls-files", "--others", "--exclude-standard"]) ?? "";
  return out
    .split("\n")
    .filter(Boolean)
    .filter((p) => fs.existsSync(p) && fs.statSync(p).size < 2_000_000)
    .map((p) => ({
      path: p,
      status: "added",
      removed: [],
      added: fs
        .readFileSync(p, "utf8")
        .split("\n")
        .map((text, i) => ({ line: i + 1, text })),
    }));
}

function sourceOf(testPath) {
  const stem = testPath.replace(TEST_FILE, "").replace(/\.int$/, "");
  return [".ts", ".tsx", ".js", ".jsx", ".mts", ".mjs"]
    .map((ext) => stem + ext)
    .find((p) => fs.existsSync(p));
}

function lineChecks(file, report) {
  const isTest = TEST_FILE.test(file.path) || E2E_FILE.test(file.path);
  for (const { line, text } of file.added) {
    if (OK.test(text)) continue;
    const at = `${file.path}:${line}`;
    if (isTest && FOCUS_OR_SKIP.test(text))
      report.error(at, `focused or skipped test: ${text.trim()}`);
    if (CODE_FILE.test(file.path) && BARE_DISABLE.test(text)) {
      report.error(at, "lint suppressed without a reason: add `-- <why>` after the rule name");
    }
    if (CODE_FILE.test(file.path) && NOCHECK.test(text))
      report.error(at, "type checking switched off for the file");
    if (CODE_FILE.test(file.path)) commentChecks(at, text, report);
  }
}

/** Notes that excuse a workaround become precedent for the next agent. */
function commentChecks(at, text, report) {
  const comment = COMMENT.exec(text)?.[1];
  if (comment === undefined) return;
  if (WORKAROUND_UPPER.test(comment) || WORKAROUND_WORD.test(comment)) {
    report.error(
      at,
      "comment marks a workaround: fix the cause, or stop and say what blocks you (the next agent copies it)",
    );
  } else if (TODO.test(comment) && !ISSUE_REF.test(comment)) {
    report.warn(at, "TODO without an issue: link one (#123) or do it now");
  }
}

function deletedTest(file, report) {
  if (!TEST_FILE.test(file.path) && !E2E_FILE.test(file.path)) return;
  const source = E2E_FILE.test(file.path) ? null : sourceOf(file.path);
  if (source) report.error(file.path, `test file deleted, but ${source} is still there`);
  else if (E2E_FILE.test(file.path)) report.warn(file.path, "end-to-end spec deleted");
}

function assertionsRemoved(file, report) {
  if (!TEST_FILE.test(file.path) || file.status !== "modified") return;
  const count = (lines) =>
    lines.reduce((n, t) => n + (t.match(/\bexpect\s*[.(]/g)?.length ?? 0), 0);
  const lost = count(file.removed) - count(file.added.map((a) => a.text));
  if (lost > 0) report.warn(file.path, `${lost} fewer assertion(s) than before`);
}

function thresholds(file, report) {
  if (!VITEST_CONFIG.test(file.path) || file.status !== "modified") return;
  const read = (lines) => {
    const map = {};
    for (const t of lines) {
      const m = THRESHOLD.exec(t);
      if (m && !OK.test(t)) map[m[1]] = Number(m[2]);
    }
    return map;
  };
  const before = read(file.removed);
  const after = read(file.added.map((a) => a.text));
  for (const [key, was] of Object.entries(before)) {
    if (!(key in after)) report.error(file.path, `coverage threshold "${key}" (${was}) removed`);
    else if (after[key] < was)
      report.error(file.path, `coverage threshold "${key}" lowered from ${was} to ${after[key]}`);
  }
}

function configWeakening(file, report) {
  if (file.status !== "modified") return;
  for (const { line, text } of file.added) {
    if (OK.test(text)) continue;
    const at = `${file.path}:${line}`;
    const rule = ESLINT_CONFIG.test(file.path) ? RULE_OFF.exec(text) : null;
    if (rule) report.error(at, `lint rule "${rule[1]}" switched off or down to a warning`);
    const flag = TSCONFIG.test(file.path) ? STRICT_FLAG.exec(text) : null;
    if (flag) report.error(at, `TypeScript flag "${flag[1]}" set to false`);
  }
}

/** Banned imports, globals and properties that a branch takes out of an ESLint config. */
function restrictionsRemoved(file, report) {
  if (!ESLINT_CONFIG.test(file.path) || file.status !== "modified") return;
  const keys = (lines) => {
    const found = new Set();
    for (const t of lines) {
      if (OK.test(t)) continue;
      for (const m of t.matchAll(RESTRICTION_KEY)) found.add(`${m[1]} ${m[2].replace(/\s+/g, "")}`);
    }
    return found;
  };
  const kept = keys(file.added.map((a) => a.text));
  for (const key of keys(file.removed)) {
    if (!kept.has(key)) report.error(file.path, `lint restriction ${key} removed`);
  }
}

/** Architecture rules that a branch removes or lowers in .dependency-cruiser.cjs. */
function architectureWeakened(file, report) {
  if (!DEPCRUISE_CONFIG.test(file.path) || file.status !== "modified") return;
  const added = file.added.map((a) => a.text).filter((t) => !OK.test(t));
  const removed = file.removed.filter((t) => !OK.test(t));
  const names = (lines) => new Set(lines.map((t) => DEP_RULE_NAME.exec(t)?.[1]).filter(Boolean));
  const kept = names(added);
  for (const name of names(removed)) {
    if (!kept.has(name)) report.error(file.path, `architecture rule "${name}" removed`);
  }
  const errors = (lines) => lines.filter((t) => SEVERITY_ERROR.test(t)).length;
  const lost = errors(removed) - errors(added);
  if (lost > 0) report.error(file.path, `${lost} architecture rule(s) no longer at "error"`);
}

function runsOf(command) {
  return [...String(command ?? "").matchAll(/\brun\s+([\w:-]+)/g)].map((m) => m[1]);
}

function scriptsAt(base, file) {
  const prefix = (git(["rev-parse", "--show-prefix"]) ?? "").trim();
  try {
    const before = JSON.parse(git(["show", `${base}:${prefix}${file}`]) ?? "{}").scripts ?? {};
    const after = JSON.parse(fs.readFileSync(file, "utf8")).scripts ?? {};
    return { before, after };
  } catch {
    return { before: {}, after: {} };
  }
}

function weakerScript(file, name, was, now, report) {
  for (const step of runsOf(was)) {
    if (!runsOf(now).includes(step)) report.error(file, `"${name}" no longer runs "${step}"`);
  }
  for (const escape of ["|| true", "|| exit 0", "--passWithNoTests"]) {
    if (now.includes(escape) && !was.includes(escape))
      report.error(file, `"${name}" now ends with ${escape}`);
  }
}

function packageScripts(file, base, report) {
  if (!/(^|\/)package\.json$/.test(file.path) || file.status !== "modified") return;
  const { before, after } = scriptsAt(base, file.path);
  for (const [name, was] of Object.entries(before)) {
    if (CHECK_SCRIPT.test(name) && name in after)
      weakerScript(file.path, name, was, after[name], report);
  }
}

function branchAllowed(base) {
  const log = git(["log", `${base}..HEAD`, "--format=%B"]) ?? "";
  return /^Guard-ok:\s*\S/im.test(log);
}

function collect(base) {
  const diff = git(["diff", "-U0", "--no-color", "--no-ext-diff", "-M", "--relative", base.sha]);
  if (diff === null) return null;
  const problems = [];
  const report = {
    error: (at, msg) => problems.push({ level: "error", at, msg }),
    warn: (at, msg) => problems.push({ level: "warn", at, msg }),
  };
  const files = [...parseDiff(diff), ...untrackedFiles()].filter((f) => f.path && f.path !== SELF);
  for (const file of files) {
    if (file.status === "deleted") {
      deletedTest(file, report);
      continue;
    }
    lineChecks(file, report);
    assertionsRemoved(file, report);
    thresholds(file, report);
    configWeakening(file, report);
    restrictionsRemoved(file, report);
    architectureWeakened(file, report);
    packageScripts(file, base.sha, report);
  }
  return { files, problems };
}

function main() {
  const base = findBase(process.argv[2]);
  if (!base) {
    console.log("guard: no base branch to compare with (no main, master or origin), skipped.");
    return;
  }
  const found = collect(base);
  if (!found) {
    console.log(`guard: could not diff against ${base.ref}, skipped.`);
    return;
  }
  const { files, problems } = found;
  const errors = problems.filter((p) => p.level === "error");
  console.log(
    `guard: compared with ${base.ref} (${base.sha.slice(0, 7)}), ${files.length} changed file(s).`,
  );
  for (const p of problems) console.log(`  ${p.level === "error" ? "x" : "!"} ${p.at}  ${p.msg}`);
  if (!errors.length) {
    console.log(problems.length ? "guard: warnings only, passed." : "guard: passed.");
    return;
  }
  if (branchAllowed(base.sha)) {
    console.log(`guard: ${errors.length} problem(s) allowed by a Guard-ok commit trailer.`);
    return;
  }
  console.log(
    `\nguard: ${errors.length} problem(s). Make the code pass the check instead of weakening the check.` +
      "\nIf a human agreed to this change, add `guard-ok: <reason>` to the line, or a `Guard-ok: <reason>` trailer to a commit.",
  );
  process.exitCode = 1;
}

main();
