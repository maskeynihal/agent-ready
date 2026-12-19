#!/usr/bin/env bash
# Stop hook: when Claude says it has finished, run the fast checks. If they fail,
# block the stop and hand back the errors, at most 3 times per session.
set -uo pipefail
cd "${CLAUDE_PROJECT_DIR:-$(git rev-parse --show-toplevel 2>/dev/null || pwd)}"
session="$(node -e 'let s="";process.stdin.on("data",d=>s+=d).on("end",()=>{try{process.stdout.write(String(JSON.parse(s).session_id||"x"))}catch{process.stdout.write("x")}})')"
# Nothing changed: nothing to check.
if git diff --quiet HEAD -- . 2>/dev/null && [ -z "$(git ls-files --others --exclude-standard)" ]; then
  exit 0
fi
counter="${TMPDIR:-/tmp}/verify-on-stop-${session//[^A-Za-z0-9_-]/}"
tries="$(cat "$counter" 2>/dev/null || echo 0)"
if [ "$tries" -ge 3 ]; then rm -f "$counter"; exit 0; fi
out="$(npm run verify:fast 2>&1)"; code=$?
if [ $code -eq 0 ]; then rm -f "$counter"; exit 0; fi
echo $((tries + 1)) > "$counter"
tail_out="$(printf '%s' "$out" | tail -n 60)"
node -e 'process.stdout.write(JSON.stringify({decision:"block",reason:"npm run verify:fast failed. Fix these errors without weakening tests, lint rules or tsconfig, then run it again:\n\n"+process.argv[1]}))' "$tail_out"
exit 0
