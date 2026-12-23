#!/usr/bin/env bash
# Used by the verify-on-stop hooks: does the current code still need checking?
#
#   verify-state.sh needed   exit 0 if this code differs from the base branch and hasn't passed yet
#   verify-state.sh passed   remember that the code seen by the last `needed` passed
#
# It looks at content, committed or not. Committing doesn't skip the check, and committing code
# that already passed doesn't run it again. When it can't tell, it says needed.
set -uo pipefail
passed="$(git rev-parse --git-path agent-ready-passed 2>/dev/null)" || exit 0
pending="$passed.pending"

if [ "${1:-}" = "passed" ]; then
  [ -f "$pending" ] && mv -f "$pending" "$passed"
  exit 0
fi

# The tree git would commit right now, untracked files included. A temporary index and object
# folder keep your index and repository untouched.
snapshot() {
  local tmp index objects
  tmp="$(mktemp -d)" || return 1
  index="$(git rev-parse --git-path index)"
  objects="$(cd "$(git rev-parse --git-path objects)" && pwd)"
  # Git trusts file times unless the index is older than the file. A fresh copy looks new, and
  # would hide an edit made in the same second as a commit, so give it an old date.
  [ -f "$index" ] && cp "$index" "$tmp/index" && touch -t 197001020000 "$tmp/index"
  mkdir "$tmp/objects"
  (
    export GIT_INDEX_FILE="$tmp/index" GIT_OBJECT_DIRECTORY="$tmp/objects"
    export GIT_ALTERNATE_OBJECT_DIRECTORIES="$objects"
    git add -A -- . 2>/dev/null && git write-tree 2>/dev/null
  )
  local code=$?
  rm -rf "$tmp"
  return $code
}

# Where this branch left the base. The same order as scripts/guard.mjs, but the branch you are
# on is no use as a base: every commit on it would look already checked.
merge_base() {
  local ref current
  current="$(git symbolic-ref --quiet --short HEAD 2>/dev/null)"
  for ref in ${GUARD_BASE:-} origin/HEAD origin/main origin/master main master; do
    [ "$ref" = "$current" ] && continue
    git rev-parse --verify --quiet "$ref^{commit}" >/dev/null || continue
    git merge-base HEAD "$ref" 2>/dev/null && return
  done
}

tree="$(snapshot)" || { rm -f "$pending"; exit 0; }
base="$(merge_base)"
# Same content as the base branch: nothing changed, nothing to check.
if [ -n "$base" ] && [ "$tree" = "$(git rev-parse "$base^{tree}")" ]; then exit 1; fi
# Already passed, against the same base.
if [ "$(cat "$passed" 2>/dev/null)" = "$tree $base" ]; then exit 1; fi
echo "$tree $base" >"$pending"
exit 0
