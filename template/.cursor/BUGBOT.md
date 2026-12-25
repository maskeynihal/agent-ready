# Review rules for Bugbot

Apply the project rules in @AGENTS.md and `.cursor/rules/`. In review, flag:

- New helpers that duplicate something in `docs/inventory.md` or elsewhere in the repo.
- Code changes without a test, or tests that were weakened, skipped or deleted.
- `any`, `@ts-ignore`, `eslint-disable` or non-null `!` without a reason in a comment.
# @if uses-dynamodb
- AWS SDK imports outside `__API_DIR__/src/db/`, `Scan` in request paths, inline key strings.
# @endif
# @if script-guard
- Any `guard-ok` comment or `Guard-ok:` commit trailer: say what it lets through, so a human can decide.
# @endif
- React: independent requests awaited one after another, and heavy components imported up front instead of with `lazy` (`.agents/skills/react-best-practices/SKILL.md`).
- PR descriptions missing the proof-of-work or blast-radius sections.
