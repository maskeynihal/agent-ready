---
name: pr-proof
description: Collect proof that a change works and its blast radius, and fill the pull request description. Use before opening or updating a PR.
---

# Proof of work for a PR

Fill `.github/pull_request_template.md`. Every section needs evidence, not claims.

1. Run `__RUN__ verify` and paste the summary lines (pass/fail counts, coverage totals). If any step was skipped or failed, say which and why.
2. List the tests you added or changed, each with the behaviour it proves.
3. For UI changes: attach a screenshot or the Playwright trace (`__EXEC__ playwright test --trace on <file>`; trace is in `test-results/`).
4. Run `__RUN__ blast-radius` and paste its output. Then, in your own words:
   - which features or endpoints could be affected,
   - any data, schema, GSI, env var or infra change,
   - how to roll back.
5. Reuse check: name any new helper or dependency and why nothing in `docs/inventory.md` fitted.
6. Note anything you were unsure about or did not test.
