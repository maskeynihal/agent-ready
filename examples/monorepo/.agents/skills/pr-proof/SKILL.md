---
name: pr-proof
description: Collect proof that a change works and its blast radius, and fill the pull request description. Use before opening or updating a PR.
---

# Proof of work for a PR

Fill `.github/pull_request_template.md`. Every section needs evidence, not claims.

1. Run `npm run verify` and paste the summary lines (pass/fail counts, coverage totals). If any step was skipped or failed, say which and why. `test:cov` can raise the coverage thresholds in `vitest.config.ts` (the ratchet): commit that change on its own, or revert it, never inside the feature commits.
2. List the tests you added or changed, each with the behaviour it proves.
3. For UI changes: attach a screenshot or the Playwright trace (`npx playwright test --trace on <file>`; trace is in `test-results/`).
4. Run `npm run blast-radius` and paste its output. Then, in your own words:
   - which features or endpoints could be affected,
   - any data, schema, GSI, env var or infra change,
   - how to roll back.
5. Reuse check: name any new helper or dependency and why nothing in `docs/inventory.md` fitted.
6. Scope check: list every changed file the request didn't need under "Changes outside the request", with a reason, or revert it. Coverage-threshold changes from the ratchet go in their own commit. Call out any behaviour change to existing code (for example "a malformed stored item now returns 500").
7. Run `npm run guard`. If it lists exceptions, name each one and who agreed to it, so the reviewer can decide on the `guard-approved` label. Never add the label yourself.
8. Note anything you were unsure about or did not test, and anything that passed locally but depends on your machine (ports, credentials, DynamoDB Local flags).
9. Then run the `retro` skill and put its proposal under "Retro".
