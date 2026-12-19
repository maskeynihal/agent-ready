#!/usr/bin/env bash
# stop hook: when the agent says it has finished, run the fast checks.
# If they fail, send the agent back with the errors (at most loop_limit times).
set -uo pipefail
cd "$(git rev-parse --show-toplevel 2>/dev/null || pwd)"
input="$(cat)"
status="$(printf '%s' "$input" | node -e 'let s="";process.stdin.on("data",d=>s+=d).on("end",()=>{try{process.stdout.write(JSON.parse(s).status||"")}catch{}})')"
# Only check runs the agent finished normally.
if [ "$status" != "completed" ]; then echo '{}'; exit 0; fi
# Nothing changed: nothing to check.
if git diff --quiet HEAD -- . 2>/dev/null && [ -z "$(git ls-files --others --exclude-standard)" ]; then
  echo '{}'; exit 0
fi
out="$(__RUN__ verify:fast 2>&1)"; code=$?
if [ $code -eq 0 ]; then echo '{}'; exit 0; fi
tail_out="$(printf '%s' "$out" | tail -n 60)"
node -e 'process.stdout.write(JSON.stringify({followup_message:"__RUN__ verify:fast failed. Fix these errors without weakening tests, lint rules or tsconfig, then run it again:\n\n"+process.argv[1]}))' "$tail_out"
exit 0
