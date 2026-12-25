# CLAUDE.md

@AGENTS.md

## Notes for Claude Code

- Workflows live in `.agents/skills/` as Agent Skills: `feature-workflow`, `fix-bug`, `react-best-practices`, `pr-proof`, `retro` and `improve-setup`. When a task matches one, read its `SKILL.md` and follow it step by step.
- The rules in `.cursor/rules/*.mdc` apply to you too. Read the one whose `globs` match the files you are changing.
- Hooks in `.claude/settings.json` format each file you edit and run `npm run verify:fast` when you stop. If it fails you will be sent back with the errors: fix them, don't weaken the checks.
