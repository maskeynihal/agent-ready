#!/usr/bin/env bash
# Prints a Markdown blast-radius report for the current branch against a base
# (default origin/main). Used by agents (pr-proof skill) and by CI (job summary).
set -euo pipefail
BASE="${1:-origin/main}"
# No remote (a fresh clone or a local repo)? Fall back to the local main or master branch.
if ! git rev-parse --verify --quiet "$BASE" >/dev/null; then
  for b in main master; do
    if git rev-parse --verify --quiet "$b" >/dev/null; then BASE="$b"; break; fi
  done
fi
MERGE_BASE="$(git merge-base "$BASE" HEAD)"
SRC_DIRS="${BLAST_RADIUS_DIRS:-__SRC_DIRS__}"   # space-separated folders to analyse

echo "## Blast radius (against \`$BASE\`)"
echo
echo "### Files changed"
echo '```'
git diff --stat "$MERGE_BASE" HEAD -- . ':!package-lock.json' ':!pnpm-lock.yaml' ':!yarn.lock' ':!bun.lock' | tail -n 40
echo '```'
echo
echo "### Import graph"
# shellcheck disable=SC2086
__EXEC_LOCAL__ depcruise $SRC_DIRS --config .dependency-cruiser.cjs \
  --affected "$MERGE_BASE" --output-type json | node scripts/affected.mjs
echo
echo "### Sensitive areas touched"
sensitive="$(git diff --name-only "$MERGE_BASE" HEAD \
  | grep -E '(^__API_DIR__/src/db/|\.github/|^infra/|(^|/)package\.json$|\.env)' || true)"
if [ -n "$sensitive" ]; then printf '%s\n' "$sensitive" | sed 's/^/- /'; else echo "- none"; fi
