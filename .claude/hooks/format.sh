#!/usr/bin/env bash
# PostToolUse (Edit/Write): format the file Claude just edited. Never blocks.
set -uo pipefail
cd "${CLAUDE_PROJECT_DIR:-$(git rev-parse --show-toplevel 2>/dev/null || pwd)}"
file="$(node -e 'let s="";process.stdin.on("data",d=>s+=d).on("end",()=>{try{process.stdout.write(JSON.parse(s).tool_input?.file_path||"")}catch{}})')"
case "$file" in
  *.ts|*.tsx|*.js|*.mjs|*.cjs|*.json|*.md|*.css)
    [ -f "$file" ] && npx --no-install prettier --write --log-level warn "$file" >/dev/null 2>&1 || true ;;
esac
exit 0
