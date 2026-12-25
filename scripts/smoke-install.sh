#!/usr/bin/env bash
# End-to-end test of the installer on a real repo.
#
# 1. Copy examples/monorepo and strip out everything the installer added
#    (the files, scripts and dev dependencies listed in its .agent-ready.json).
#    What is left is a plain monorepo that has never seen the kit.
# 2. Run `agent-ready init` on it, as a user would.
# 3. Run the checks the kit set up. By default the full `verify`; pass other
#    script names to run only those, e.g. `smoke-install.sh verify:fast knip`.
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
WORK="$(mktemp -d)"
REPO="$WORK/scratch-repo"
STEPS=("$@")
[ ${#STEPS[@]} -eq 0 ] && STEPS=(verify)

echo "Scratch repo: $REPO"
mkdir -p "$REPO"
tar -C "$ROOT/examples/monorepo" \
  --exclude=node_modules --exclude=dist --exclude=coverage --exclude=reports \
  --exclude=test-results --exclude=playwright-report --exclude=.git \
  -cf - . | tar -C "$REPO" -xf -

node - "$REPO" <<'EOF'
const fs = require("node:fs");
const path = require("node:path");
const repo = process.argv[2];
const record = JSON.parse(fs.readFileSync(path.join(repo, ".agent-ready.json"), "utf8"));
for (const f of record.files) fs.rmSync(path.join(repo, f), { force: true });
fs.rmSync(path.join(repo, ".agent-ready.json"));
const pkgPath = path.join(repo, "package.json");
const pkg = JSON.parse(fs.readFileSync(pkgPath, "utf8"));
for (const s of record.scripts) delete pkg.scripts[s];
for (const d of record.devDependencies) delete pkg.devDependencies[d];
if (Object.keys(pkg.devDependencies).length === 0) delete pkg.devDependencies;
fs.writeFileSync(pkgPath, JSON.stringify(pkg, null, 2) + "\n");
const gi = path.join(repo, ".gitignore");
fs.writeFileSync(gi, fs.readFileSync(gi, "utf8").split("\n# agent-ready\n")[0] + "\n");
console.log(`Stripped ${record.files.length} files, ${record.scripts.length} scripts, ${record.devDependencies.length} dev dependencies.`);
EOF

# Nothing of the kit may be left before we install it.
for f in AGENTS.md eslint.config.mjs vitest.config.ts .github/workflows/ci.yml; do
  if [ -e "$REPO/$f" ]; then echo "Strip failed: $f still exists" >&2; exit 1; fi
done

git -C "$REPO" init -q -b main
git -C "$REPO" -c user.name=smoke -c user.email=smoke@example.com add -A
git -C "$REPO" -c user.name=smoke -c user.email=smoke@example.com commit -qm "plain monorepo"

node "$ROOT/bin/cli.mjs" init "$REPO" --yes --with factory
node "$ROOT/bin/cli.mjs" doctor "$REPO"

cd "$REPO"

# The React lint rules catch what they claim to, and nothing in correct code.
echo
echo "=== React lint rules"
cp "$ROOT/test/fixtures/react-mistakes.tsx.txt" apps/web/src/Mistakes.tsx
cp "$ROOT/test/fixtures/react-correct.tsx.txt" apps/web/src/Correct.tsx
npx --no-install eslint --format json apps/web/src/Mistakes.tsx apps/web/src/Correct.tsx > "$WORK/lint.json" || true
rm apps/web/src/Mistakes.tsx apps/web/src/Correct.tsx
node - "$WORK/lint.json" <<'EOF'
const results = JSON.parse(require("node:fs").readFileSync(process.argv[2], "utf8"));
const rulesIn = (name) => results.find((r) => r.filePath.endsWith(name)).messages.map((m) => m.ruleId).sort();
const { deepStrictEqual } = require("node:assert");
deepStrictEqual(rulesIn("Mistakes.tsx"), [
  "react-kit/no-in-place-sort",
  "react-kit/no-in-place-sort",
  "react-kit/no-in-place-sort",
  "react-kit/no-number-condition",
  "react-kit/no-number-condition",
  "react-kit/no-number-condition",
  "react-kit/no-sequential-requests",
  "react-kit/no-sequential-requests",
  "react-kit/no-untraceable-import",
  "react-kit/no-untraceable-import",
  "react-kit/no-untraceable-import",
]);
deepStrictEqual(rulesIn("Correct.tsx"), []);
console.log("Each mistake is caught, and correct code that looks similar is left alone.");
EOF

for step in "${STEPS[@]}"; do
  echo
  echo "=== npm run $step"
  npm run "$step"
done
echo
echo "Smoke test passed: the installer set up a plain monorepo and its checks pass."
