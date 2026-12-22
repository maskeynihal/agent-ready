#!/usr/bin/env bash
# Stop hook: when Claude says it has finished, run the fast checks. If they fail, block the
# stop and hand back the errors, at most 3 times per session. If the errors are the same as
# last time, say so: repeating a fix that didn't work is the commonest way agents loop.
# After 3 tries Claude may stop, and you see a warning that the checks still fail.
set -uo pipefail
cd "${CLAUDE_PROJECT_DIR:-$(git rev-parse --show-toplevel 2>/dev/null || pwd)}"
session="$(node -e 'let s="";process.stdin.on("data",d=>s+=d).on("end",()=>{try{process.stdout.write(String(JSON.parse(s).session_id||"x"))}catch{process.stdout.write("x")}})')"
# Nothing changed, or this exact code already passed: nothing to check. Committed work counts.
state=.agents/hooks/verify-state.sh
if [ -x "$state" ] && ! "$state" needed; then exit 0; fi
# No checks to run is a setup problem the agent can't fix by editing code: tell the human.
if ! node -e 'process.exit(JSON.parse(require("fs").readFileSync("package.json","utf8")).scripts?.["verify:fast"]?0:1)' 2>/dev/null; then
  echo '{"systemMessage":"This work was not checked: package.json has no verify:fast script. Add one that runs your typecheck, lint and tests."}'
  exit 0
fi
counter="${TMPDIR:-/tmp}/verify-on-stop-${session//[^A-Za-z0-9_-]/}"
tries="$(cat "$counter" 2>/dev/null || echo 0)"
out="$(__RUN__ verify:fast 2>&1)"; code=$?
if [ $code -eq 0 ]; then
  rm -f "$counter" "$counter.sig"
  if [ -x "$state" ]; then "$state" passed; fi
  exit 0
fi
tail_out="$(printf '%s' "$out" | tail -n 60)"
if [ "$tries" -ge 3 ]; then
  rm -f "$counter" "$counter.sig"
  node -e 'process.stdout.write(JSON.stringify({systemMessage:"__RUN__ verify:fast still fails after 3 attempts. The agent stopped without passing the checks: treat this work as not done."}))'
  exit 0
fi
# Same errors as last time? Ignore timings so a rerun of the same failure matches.
sig="$(printf '%s' "$tail_out" | sed -E 's/[0-9]+(\.[0-9]+)?[[:space:]]*(ms|s)\b//g' | cksum | cut -d' ' -f1)"
same=0
if [ "$(cat "$counter.sig" 2>/dev/null)" = "$sig" ]; then same=1; fi
echo "$sig" > "$counter.sig"
echo $((tries + 1)) > "$counter"
node -e 'const same=process.argv[2]==="1"?"These are the same errors as last time, so your last change did not fix them. Don'\''t repeat it: re-read the first error and the rule or test it points to, and try a different fix. If you can'\''t fix it, say so plainly instead of saying you'\''re done.\n\n":"";process.stdout.write(JSON.stringify({decision:"block",reason:same+"__RUN__ verify:fast failed. Fix these errors without weakening tests, lint rules or tsconfig, then run it again:\n\n"+process.argv[1]}))' "$tail_out" "$same"
exit 0
