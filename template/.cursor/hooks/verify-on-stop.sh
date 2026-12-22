#!/usr/bin/env bash
# stop hook: when the agent says it has finished, run the fast checks.
# If they fail, send the agent back with the errors (at most loop_limit times). If the errors
# are the same as last time, say so: repeating a fix that didn't work is how agents loop.
set -uo pipefail
cd "$(git rev-parse --show-toplevel 2>/dev/null || pwd)"
input="$(cat)"
field() { printf '%s' "$input" | node -e 'let s="";process.stdin.on("data",d=>s+=d).on("end",()=>{try{process.stdout.write(String(JSON.parse(s)[process.argv[1]]??""))}catch{}})' "$1"; }
status="$(field status)"
conversation="$(field conversation_id)"
# Only check runs the agent finished normally.
if [ "$status" != "completed" ]; then echo '{}'; exit 0; fi
# Nothing changed, or this exact code already passed: nothing to check. Committed work counts.
state=.agents/hooks/verify-state.sh
if [ -x "$state" ] && ! "$state" needed; then echo '{}'; exit 0; fi
# No checks to run is a setup problem the agent can't fix by editing code: don't send it back.
if ! node -e 'process.exit(JSON.parse(require("fs").readFileSync("package.json","utf8")).scripts?.["verify:fast"]?0:1)' 2>/dev/null; then
  echo "This work was not checked: package.json has no verify:fast script." >&2
  echo '{}'; exit 0
fi
sigfile="${TMPDIR:-/tmp}/verify-on-stop-cursor-${conversation//[^A-Za-z0-9_-]/}.sig"
out="$(__RUN__ verify:fast 2>&1)"; code=$?
if [ $code -eq 0 ]; then
  rm -f "$sigfile"
  if [ -x "$state" ]; then "$state" passed; fi
  echo '{}'; exit 0
fi
tail_out="$(printf '%s' "$out" | tail -n 60)"
# Same errors as last time? Ignore timings so a rerun of the same failure matches.
sig="$(printf '%s' "$tail_out" | sed -E 's/[0-9]+(\.[0-9]+)?[[:space:]]*(ms|s)\b//g' | cksum | cut -d' ' -f1)"
same=0
if [ "$(cat "$sigfile" 2>/dev/null)" = "$sig" ]; then same=1; fi
echo "$sig" > "$sigfile"
node -e 'const same=process.argv[2]==="1"?"These are the same errors as last time, so your last change did not fix them. Don'\''t repeat it: re-read the first error and the rule or test it points to, and try a different fix. If you can'\''t fix it, say so plainly instead of saying you'\''re done.\n\n":"";process.stdout.write(JSON.stringify({followup_message:same+"__RUN__ verify:fast failed. Fix these errors without weakening tests, lint rules or tsconfig, then run it again:\n\n"+process.argv[1]}))' "$tail_out" "$same"
exit 0
