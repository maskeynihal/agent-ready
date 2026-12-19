# Review rules for Bugbot

Apply the project rules in @AGENTS.md and `.cursor/rules/`. In review, flag:

- New helpers that duplicate something in `docs/inventory.md` or elsewhere in the repo.
- Code changes without a test, or tests that were weakened, skipped or deleted.
- `any`, `@ts-ignore`, `eslint-disable` or non-null `!` without a reason in a comment.
- AWS SDK imports outside `__API_DIR__/src/db/`, `Scan` in request paths, inline key strings.
- PR descriptions missing the proof-of-work or blast-radius sections.
