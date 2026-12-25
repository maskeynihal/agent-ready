# CLAUDE.md

@AGENTS.md

## Notes for Claude Code

- Skills load from `.claude/skills/` and rules for the files you touch from `.claude/rules/`. Most of those files only point to the shared copy that other agents use: read that copy before you start, and make edits there.
# @if part-cursor
- A rule in `.cursor/rules/` with no entry in `.claude/rules/` applies to you too. Read it when its `globs` match the files you are changing.
# @endif
- Hooks in `.claude/settings.json` format each file you edit and run `__RUN__ verify:fast` when you stop. If it fails you will be sent back with the errors: fix them, don't weaken the checks.
