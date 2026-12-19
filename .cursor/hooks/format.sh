#!/usr/bin/env bash
# afterFileEdit: format the file the agent just edited. Output is ignored by the agent.
set -euo pipefail
cd "$(git rev-parse --show-toplevel 2>/dev/null || pwd)"
input="$(cat)"
file="$(printf '%s' "$input" | node -e 'let s="";process.stdin.on("data",d=>s+=d).on("end",()=>{try{const j=JSON.parse(s);process.stdout.write(j.file_path||"")}catch{}})')"
case "$file" in
  *.ts|*.tsx|*.js|*.mjs|*.cjs|*.json|*.md|*.css)
    [ -f "$file" ] && npx --no-install prettier --write --log-level warn "$file" >/dev/null 2>&1 || true ;;
esac
exit 0
