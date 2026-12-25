#!/usr/bin/env node
// Guard: fails when a branch makes the checks weaker instead of making the code pass them.
//
// It reads your changes against the base branch (committed and uncommitted). For config files
// it compares the whole file before and after, so deleting a rule counts as much as switching
// it off. It reports:
//   errors   - focused or skipped tests added (.only, .skip, .todo, .fails, xit, fit ...)
//            - a test file deleted while the file it tests still exists
//            - a coverage threshold lowered or removed, or tests excluded in the Vitest config
//            - a lint rule or preset removed, or switched to "off" or "warn"; source files added
//              to ESLint's global ignores; a banned import, global or property removed
//            - a strict TypeScript flag set to false or removed, or source files taken out of
//              what a tsconfig checks
//            - an architecture rule removed or lowered below "error" in .dependency-cruiser.cjs
//            - a config file for one of these checks deleted
//            - a lint-suppression comment without a reason, or a ts-nocheck comment
//            - a comment that marks a workaround (HACK, XXX, FIXME, "workaround"): agents read
//              such notes as permission and copy the workaround, so fix the cause instead
//            - a check script removed, replaced with a no-op or narrowed; a check dropped from
//              verify, verify:fast or a CI workflow; "|| true" or --passWithNoTests added
//            - this guard, the kit's own lint rules (eslint/react-rules.mjs), the factory's rules,
//              their workflows or the verify-on-stop hooks changed or unhooked
//   warnings - assertions removed from a test file, an end-to-end spec deleted
//            - a lint rule set to "error" in fewer places, or new "ignores" on a config block
//            - a TODO comment that doesn't point to an issue (#123, ABC-123 or a link)
//
// Why a script and not a sentence in AGENTS.md: agents follow checks more reliably than
// advice, and a search that keeps whatever scores best will find any shortcut the checks
// leave open. It is deliberately narrow: a guard that cries wolf gets switched off.
//
// Exceptions need a human. After one agreed, add `guard-ok: <reason>` to the line (for something
// removed, a comment in the same file that names it), or a `Guard-ok: <reason>` trailer to a
// commit message to allow the whole branch. Locally that passes. In CI, .github/workflows/guard.yml
// sets GUARD_APPROVAL=required, and an exception fails until a person puts the `guard-approved`
// label on the pull request. That workflow runs the base branch's copy of this file, so a branch
// can't edit the guard that judges it.
//
// Base: $GUARD_BASE, else the first that exists of origin/HEAD, origin/main, origin/master,
// main, master. Usage: node scripts/guard.mjs [base]
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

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
const THRESHOLD = /\b(lines|functions|branches|statements)\s*:\s*(\d+(?:\.\d+)?)/g;
const ESLINT_CONFIG = /(^|\/)(?:eslint\.config\.[cm]?[jt]s|\.eslintrc(?:\.[a-z]+)?)$/;
const RULE_OFF = /["']([@\w/-]+)["']\s*:\s*\[?\s*(?:["'](?:off|warn)["']|[01]\b)/;
const TSCONFIG = /(^|\/)tsconfig[\w.-]*\.json$/;
const DEPCRUISE_CONFIG = /(^|\/)\.dependency-cruiser\.[cm]?js$/;
const RESTRICTION_KEY = /\b(name|group|property)\s*:\s*(\[[^\]]*\]|"[^"]*"|'[^']*')/g;
const DEP_RULE_NAME = /\bname\s*:\s*["']([\w-]+)["']/g;
const SEVERITY_ERROR = /\bseverity\s*:\s*["']error["']/g;
const COMMENT = /(?:(?<!:)\/\/|\/\*|^\s*\*)(.*)$/;
const WORKAROUND_UPPER = /\b(?:HACK|XXX|FIXME)\b/;
const WORKAROUND_WORD = /\bwork[- ]?around\b/i;
const TODO = /\bTODO\b/;
const ISSUE_REF = /#\d+|\b[A-Z][A-Z0-9]+-\d+\b|https?:\/\//;
const STRICT_FLAG =
  /"(strict\w*|noImplicit\w+|noUnchecked\w+|noUnused\w+|exactOptionalPropertyTypes|noFallthroughCasesInSwitch|noPropertyAccessFromIndexSignature|useUnknownInCatchVariables|alwaysStrict)"\s*:\s*false/;
const STRICT_NAME =
  /^(?:strict\w*|noImplicit\w+|noUnchecked\w+|noUnused\w+|exactOptionalPropertyTypes|noFallthroughCasesInSwitch|noPropertyAccessFromIndexSignature|useUnknownInCatchVariables|alwaysStrict)$/;
// Flags that "strict": true turns on, so moving from one to the other loses nothing.
const STRICT_FAMILY =
  /^(?:noImplicitAny|noImplicitThis|strictNullChecks|strictFunctionTypes|strictBindCallApply|strictPropertyInitialization|strictBuiltinIteratorReturn|useUnknownInCatchVariables|alwaysStrict)$/;
const RULE_ERROR = /(?:["']([@\w/-]+)["']|\b([a-z][\w-]*))\s*:\s*\[?\s*(?:["']error["']|2\b)/g;
const PRESET = /\bconfigs\s*(?:\.\s*([\w.]+)|\[\s*["']([^"']+)["']\s*\])/g;
const STRONGER_PRESET = {
  recommended: ["recommendedTypeChecked", "strict", "strictTypeChecked"],
  recommendedTypeChecked: ["strictTypeChecked"],
  strict: ["strictTypeChecked"],
  stylistic: ["stylisticTypeChecked"],
};
const GLOBAL_IGNORES = [
  /globalIgnores\(\s*\[([^\]]*)\]/g,
  /\{\s*ignores\s*:\s*\[([^\]]*)\]\s*,?\s*\}/g,
];
const ANY_IGNORES = [GLOBAL_IGNORES[0], /\bignores\s*:\s*\[([^\]]*)\]/g];
const EXCLUDES = [/\bexclude\s*:\s*\[([^\]]*)\]/g];
const GENERATED =
  /(?:^|\/)(?:dist|build|out|coverage|node_modules|generated|__generated__|playwright-report|test-results|reports|\.[\w-]+)(?:\/|$)/;
const WORKFLOW = /^\.github\/workflows\/[^/]+\.ya?ml$/;
const HOOK_CONFIG = /(^|\/)(?:\.claude\/settings\.json|\.cursor\/hooks\.json)$/;
const ENFORCEMENT =
  /(^|\/)(?:scripts\/(?:guard|factory)\.mjs|factory\/[^/]+|eslint\/react-rules\.mjs|\.agents\/hooks\/verify-state\.sh|\.(?:claude|cursor)\/hooks\/verify-on-stop\.sh|\.github\/workflows\/(?:guard|factory)\.yml)$/;
// A file that stops matching its kind (renamed or deleted) no longer does its job.
const CONFIG_KINDS = [ESLINT_CONFIG, VITEST_CONFIG, DEPCRUISE_CONFIG, TSCONFIG];
const KINDS = [...CONFIG_KINDS, TEST_FILE, WORKFLOW, HOOK_CONFIG, ENFORCEMENT];
const CHECK_SCRIPT =
  /^(verify(?::fast)?|test(?::[\w-]+)?|lint(?::[\w-]+)?|typecheck|format:check|knip|dup|guard)$/;
const NOT_A_CHECK = /:(?:watch|fix|ui)$/;
const NO_OP = /^\s*(?:true|:|echo\b|exit 0)/;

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
  else if (raw.startsWith("rename from ")) cur.from = raw.slice(12);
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

/** A file as it was at `ref`, or in the working tree when ref is null. "" if it isn't there. */
function contentAt(ref, file) {
  if (ref === null) return fs.existsSync(file) ? fs.readFileSync(file, "utf8") : "";
  return git(["show", `${ref}:./${file}`]) ?? "";
}

/** Drop comments but keep strings, so a commented-out rule doesn't count as one. */
function stripComments(text) {
  return text.replace(
    /("(?:\\.|[^"\\\n])*"|'(?:\\.|[^'\\\n])*'|`(?:\\.|[^`\\])*`)|\/\/[^\n]*|\/\*[\s\S]*?\*\//g,
    (_, string) => string ?? " ",
  );
}

/** Before and after versions of a changed file, without comments. */
function versions(file, base) {
  return {
    before: stripComments(contentAt(base, file.from ?? file.path)),
    after: stripComments(contentAt(null, file.path)),
  };
}

/** True if an added line in the file says guard-ok and names the thing. */
const okFor = (file, name) => file.added.some((a) => OK.test(a.text) && a.text.includes(name));

/** String entries of every array the patterns match. */
function listed(text, patterns) {
  return patterns.flatMap((re) =>
    [...text.matchAll(re)].flatMap((m) =>
      [...m[1].matchAll(/["'`]([^"'`]+)["'`]/g)].map((s) => s[1]),
    ),
  );
}

/** Entries in `after` that weren't in `before`, leaving out build output. */
function newlyExcluded(before, after) {
  const known = new Set(before);
  return [...new Set(after)].filter((p) => !known.has(p) && !GENERATED.test(p));
}

function sourceOf(testPath) {
  const stem = testPath.replace(TEST_FILE, "").replace(/\.int$/, "");
  return [".ts", ".tsx", ".js", ".jsx", ".mts", ".mjs"]
    .map((ext) => stem + ext)
    .find((p) => fs.existsSync(p));
}

function lineChecks(file, report) {
  const isTest = TEST_FILE.test(file.path) || E2E_FILE.test(file.path);
  const isCode = CODE_FILE.test(file.path);
  for (const { line, text } of file.added) {
    const ok = OK.test(text);
    const at = `${file.path}:${line}`;
    if (isTest && FOCUS_OR_SKIP.test(text))
      report.error(at, `focused or skipped test: ${text.trim()}`, ok);
    if (!isCode) continue;
    if (BARE_DISABLE.test(text))
      report.error(at, "lint suppressed without a reason: add `-- <why>` after the rule name", ok);
    if (NOCHECK.test(text)) report.error(at, "type checking switched off for the file", ok);
    commentChecks(at, text, ok, report);
  }
}

/** Notes that excuse a workaround become precedent for the next agent. */
function commentChecks(at, text, ok, report) {
  const comment = COMMENT.exec(text)?.[1];
  if (comment === undefined) return;
  if (WORKAROUND_UPPER.test(comment) || WORKAROUND_WORD.test(comment)) {
    report.error(
      at,
      "comment marks a workaround: fix the cause, or stop and say what blocks you (the next agent copies it)",
      ok,
    );
  } else if (TODO.test(comment) && !ISSUE_REF.test(comment) && !ok) {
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

function thresholds(file, base, report) {
  if (!VITEST_CONFIG.test(file.path) || file.status !== "modified") return;
  const { before, after } = versions(file, base);
  const read = (text) =>
    Object.fromEntries([...text.matchAll(THRESHOLD)].map((m) => [m[1], Number(m[2])]));
  const now = read(after);
  for (const [key, was] of Object.entries(read(before))) {
    const ok = okFor(file, key);
    if (!(key in now)) report.error(file.path, `coverage threshold "${key}" (${was}) removed`, ok);
    else if (now[key] < was)
      report.error(file.path, `coverage threshold "${key}" lowered from ${was} to ${now[key]}`, ok);
  }
  for (const p of newlyExcluded(listed(before, EXCLUDES), listed(after, EXCLUDES)))
    report.error(file.path, `"${p}" excluded from tests or coverage`, okFor(file, p));
}

/** Rules and flags switched off on an added line, where we can point at the line. */
function switchedOff(file, report) {
  if (file.status !== "modified") return;
  for (const { line, text } of file.added) {
    const ok = OK.test(text);
    const at = `${file.path}:${line}`;
    const code = stripComments(text);
    const rule = ESLINT_CONFIG.test(file.path) ? RULE_OFF.exec(code) : null;
    if (rule) report.error(at, `lint rule "${rule[1]}" switched off or down to a warning`, ok);
    const flag = TSCONFIG.test(file.path) ? STRICT_FLAG.exec(code) : null;
    if (flag) report.error(at, `TypeScript flag "${flag[1]}" set to false`, ok);
  }
}

function countBy(matches) {
  const counts = new Map();
  for (const m of matches) counts.set(m[1] ?? m[2], (counts.get(m[1] ?? m[2]) ?? 0) + 1);
  return counts;
}

/** Rules, presets, files and restrictions that a branch takes out of an ESLint config. */
function eslintWeakened(file, base, report) {
  if (!ESLINT_CONFIG.test(file.path) || file.status !== "modified") return;
  const { before, after } = versions(file, base);
  const flagged = new Set(file.added.map((a) => RULE_OFF.exec(stripComments(a.text))?.[1]));
  const now = countBy(after.matchAll(RULE_ERROR));
  for (const [rule, was] of countBy(before.matchAll(RULE_ERROR))) {
    const left = now.get(rule) ?? 0;
    if (flagged.has(rule) || left >= was) continue;
    if (left === 0) report.error(file.path, `lint rule "${rule}" removed`, okFor(file, rule));
    else report.warn(file.path, `lint rule "${rule}" is "error" in ${left} place(s), was ${was}`);
  }
  presetsRemoved(file, before, after, report);
  for (const p of newlyExcluded(listed(before, GLOBAL_IGNORES), listed(after, GLOBAL_IGNORES)))
    report.error(file.path, `"${p}" ignored by ESLint`, okFor(file, p));
  const global = new Set(listed(after, GLOBAL_IGNORES));
  for (const p of newlyExcluded(listed(before, ANY_IGNORES), listed(after, ANY_IGNORES)))
    if (!global.has(p)) report.warn(file.path, `"${p}" left out of a lint config block`);

  const restrictions = (text) =>
    new Set([...text.matchAll(RESTRICTION_KEY)].map((m) => `${m[1]} ${m[2].replace(/\s+/g, "")}`));
  const kept = restrictions(after);
  for (const key of restrictions(before)) {
    if (kept.has(key)) continue;
    const name = /["']([^"']+)["']/.exec(key)?.[1] ?? key;
    report.error(file.path, `lint restriction ${key} removed`, okFor(file, name));
  }
}

function presetsRemoved(file, before, after, report) {
  const loosens = (preset) => /disable/i.test(preset);
  const was = countBy(before.matchAll(PRESET));
  const now = countBy(after.matchAll(PRESET));
  for (const preset of was.keys()) {
    const replaced = (STRONGER_PRESET[preset] ?? []).some((p) => now.has(p));
    if (!now.has(preset) && !replaced && !loosens(preset))
      report.error(file.path, `lint preset "${preset}" removed`, okFor(file, preset));
  }
  for (const [preset, count] of now) {
    if (loosens(preset) && count > (was.get(preset) ?? 0))
      report.error(file.path, `lint preset "${preset}" added`, okFor(file, preset));
  }
}

/** A tsconfig's compiler options, following relative "extends". known: false if one is a package. */
function tsOptions(ref, file, depth = 0) {
  const json = parseJsonc(contentAt(ref, file));
  const parents = [json.extends ?? []].flat();
  let options = {};
  let known = true;
  for (const parent of parents) {
    if (!parent.startsWith(".") || depth > 5) {
      known = false;
      continue;
    }
    const rel = path.posix.join(path.posix.dirname(file), parent);
    const from = tsOptions(ref, rel.endsWith(".json") ? rel : `${rel}.json`, depth + 1);
    options = { ...options, ...from.options };
    known &&= from.known;
  }
  return { options: { ...options, ...json.compilerOptions }, known, json };
}

function parseJsonc(text) {
  try {
    return JSON.parse(stripComments(text).replace(/,(\s*[}\]])/g, "$1")) ?? {};
  } catch {
    return {};
  }
}

/** Strict flags and source files that a branch takes out of a tsconfig. */
function tsconfigWeakened(file, base, report) {
  if (!TSCONFIG.test(file.path) || file.status !== "modified") return;
  const was = tsOptions(base, file.from ?? file.path);
  const now = tsOptions(null, file.path);
  const value = (options, flag) =>
    options[flag] ?? (STRICT_FAMILY.test(flag) ? options.strict : undefined);
  for (const flag of Object.keys(was.options).filter((f) => STRICT_NAME.test(f))) {
    if (was.options[flag] !== true || value(now.options, flag) === true) continue;
    if (now.json.compilerOptions?.[flag] === false) continue; // reported with its line
    if (now.known) report.error(file.path, `TypeScript flag "${flag}" removed`, okFor(file, flag));
    else
      report.warn(file.path, `"${flag}" is no longer set here: check the config it extends has it`);
  }
  for (const p of newlyExcluded(was.json.exclude ?? [], now.json.exclude ?? []))
    report.error(file.path, `"${p}" excluded from type checking`, okFor(file, p));
  const included = now.json.include;
  if (!included) return;
  for (const p of (was.json.include ?? []).filter((i) => !included.includes(i))) {
    const root = path.posix.join(path.posix.dirname(file.path), p.split("*")[0]);
    if (fs.existsSync(root))
      report.error(file.path, `"${p}" no longer included in type checking`, okFor(file, p));
  }
}

/** Architecture rules that a branch removes or lowers in .dependency-cruiser.cjs. */
function architectureWeakened(file, base, report) {
  if (!DEPCRUISE_CONFIG.test(file.path) || file.status !== "modified") return;
  const { before, after } = versions(file, base);
  const names = (text) => new Set([...text.matchAll(DEP_RULE_NAME)].map((m) => m[1]));
  const kept = names(after);
  for (const name of names(before)) {
    if (!kept.has(name))
      report.error(file.path, `architecture rule "${name}" removed`, okFor(file, name));
  }
  const errors = (text) => [...text.matchAll(SEVERITY_ERROR)].length;
  const lost = errors(before) - errors(after);
  if (lost > 0)
    report.error(
      file.path,
      `${lost} architecture rule(s) no longer at "error"`,
      okFor(file, "severity"),
    );
}

/** A check without its config does nothing. Fine if a sibling took over or the code went too. */
function configDeleted(file, report) {
  const kind = CONFIG_KINDS.find((re) => re.test(file.path));
  if (!kind) return;
  const dir = path.posix.dirname(file.path);
  const left = (git(["ls-files", "-co", "--exclude-standard", "--", dir]) ?? "")
    .split("\n")
    .filter((p) => p && fs.existsSync(p));
  if (left.some((p) => path.posix.dirname(p) === dir && kind.test(p))) return;
  if (left.some((p) => CODE_FILE.test(p))) report.error(file.path, "config for a check deleted");
}

/** The guard, its workflow and the stop hooks: a branch shouldn't rewrite its own judge. */
function enforcementChanged(file, base, report) {
  if (ENFORCEMENT.test(file.path) && file.status !== "added")
    report.error(file.path, "part of the enforcement changed: a human must agree to this");
  if (!HOOK_CONFIG.test(file.path) || file.status === "added") return;
  const hook = "verify-on-stop";
  if (
    contentAt(base, file.from ?? file.path).includes(hook) &&
    !contentAt(null, file.path).includes(hook)
  )
    report.error(file.path, "the verify-on-stop hook is no longer wired up");
}

/** Checks a branch takes out of CI. Moving one to another workflow is fine. */
function workflowWeakened(file, base, report) {
  if (!WORKFLOW.test(file.path) || file.status === "added") return;
  const { after: scripts } = scriptsAt(base, "package.json");
  const steps = (text) => {
    const code = text.replace(/^\s*#.*$/gm, "");
    return [...runsOf(code), ...(code.includes("scripts/guard.mjs") ? ["guard"] : [])];
  };
  const dir = path.posix.dirname(file.path);
  const files = fs.existsSync(dir) ? fs.readdirSync(dir) : [];
  const now = new Set(
    files
      .flatMap((f) => steps(contentAt(null, `${dir}/${f}`)))
      .flatMap((s) => [...allRuns(scripts, s)]),
  );
  const before = contentAt(base, file.from ?? file.path);
  for (const step of new Set(steps(before))) {
    if (CHECK_SCRIPT.test(step) && !now.has(step))
      report.error(file.path, `CI no longer runs "${step}"`, okFor(file, step));
  }
  const soft = (text) => [...text.matchAll(/^\s*(?:- )?continue-on-error:\s*true\b/gm)].length;
  if (soft(contentAt(null, file.path)) > soft(before))
    report.error(
      file.path,
      "continue-on-error added: a failing step would pass",
      okFor(file, "continue-on-error"),
    );
}

function runsOf(command) {
  return [...String(command ?? "").matchAll(/\brun\s+([\w:-]+)/g)].map((m) => m[1]);
}

/** A script and every script it runs, directly or through another. */
function allRuns(scripts, name, seen = new Set()) {
  if (seen.has(name)) return seen;
  seen.add(name);
  for (const step of runsOf(scripts[name])) allRuns(scripts, step, seen);
  return seen;
}

function scriptsAt(base, file) {
  return {
    before: parseJsonc(contentAt(base, file)).scripts ?? {},
    after: parseJsonc(contentAt(null, file)).scripts ?? {},
  };
}

function weakerScript(file, name, was, scripts, report) {
  const now = scripts[name];
  const runs = allRuns(scripts, name);
  for (const step of runsOf(was)) {
    if (!runs.has(step)) report.error(file, `"${name}" no longer runs "${step}"`);
  }
  if (NO_OP.test(now) && !NO_OP.test(was))
    report.error(file, `"${name}" no longer checks anything`);
  for (const [part] of was.matchAll(/(?:-p|--project)[ =]\S+|--max-warnings[ =]\d+/g)) {
    if (!now.includes(part)) report.error(file, `"${name}" no longer has ${part}`);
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
    if (!CHECK_SCRIPT.test(name) || NOT_A_CHECK.test(name)) continue;
    if (name in after) weakerScript(file.path, name, was, after, report);
    else report.error(file.path, `check script "${name}" removed`);
  }
}

function branchAllowed(base) {
  const log = git(["log", `${base}..HEAD`, "--format=%B"]) ?? "";
  return /^Guard-ok:\s*\S/im.test(log);
}

/** A file renamed out of its role (a test, a config) counts as deleted under its old name. */
function withLostRoles(files) {
  const lost = files.filter(
    (f) => f.from && KINDS.some((re) => re.test(f.from) && !re.test(f.path)),
  );
  return [
    ...files,
    ...lost.map((f) => ({ path: f.from, status: "deleted", added: [], removed: [] })),
  ];
}

function checkFile(file, base, report) {
  enforcementChanged(file, base, report);
  workflowWeakened(file, base, report);
  if (file.status === "deleted") {
    deletedTest(file, report);
    configDeleted(file, report);
    return;
  }
  if (file.path === SELF) return; // full of the words it looks for
  lineChecks(file, report);
  assertionsRemoved(file, report);
  thresholds(file, base, report);
  switchedOff(file, report);
  eslintWeakened(file, base, report);
  tsconfigWeakened(file, base, report);
  architectureWeakened(file, base, report);
  packageScripts(file, base, report);
}

function collect(base) {
  const diff = git(["diff", "-U0", "--no-color", "--no-ext-diff", "-M", "--relative", base.sha]);
  if (diff === null) return null;
  const problems = [];
  const report = {
    error: (at, msg, ok = false) => problems.push({ level: ok ? "allowed" : "error", at, msg }),
    warn: (at, msg) => problems.push({ level: "warn", at, msg }),
  };
  const files = [...parseDiff(diff), ...untrackedFiles()].filter((f) => f.path);
  for (const file of withLostRoles(files)) checkFile(file, base.sha, report);
  return { files, problems };
}

const SIGN = { error: "x", warn: "!", allowed: "~" };

/** Exceptions pass locally. In CI they wait for a person to approve them. */
function exceptions(count, why) {
  console.log(`guard: ${count} problem(s) allowed by ${why}.`);
  if (process.env.GUARD_APPROVAL !== "required") {
    if (process.env.GUARD_APPROVAL !== "given")
      console.log("guard: CI needs the `guard-approved` label from a human for these.");
    return;
  }
  console.log(
    "\nguard: exceptions need a human. Review the lines marked above; to accept them, add the" +
      "\n`guard-approved` label to the pull request. Agents: don't add the label yourself, ask.",
  );
  process.exitCode = 1;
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
  const count = (level) => problems.filter((p) => p.level === level).length;
  console.log(
    `guard: compared with ${base.ref} (${base.sha.slice(0, 7)}), ${files.length} changed file(s).`,
  );
  for (const p of problems) console.log(`  ${SIGN[p.level]} ${p.at}  ${p.msg}`);
  const errors = count("error");
  if (!errors) {
    if (count("allowed")) exceptions(count("allowed"), "guard-ok comments");
    else console.log(problems.length ? "guard: warnings only, passed." : "guard: passed.");
    return;
  }
  if (branchAllowed(base.sha)) {
    exceptions(errors + count("allowed"), "a Guard-ok commit trailer");
    return;
  }
  console.log(
    `\nguard: ${errors} problem(s). Make the code pass the check instead of weakening the check.` +
      "\nIf a human agreed to this change, add `guard-ok: <reason>` to the line, or a `Guard-ok: <reason>` trailer to a commit.",
  );
  process.exitCode = 1;
}

main();
