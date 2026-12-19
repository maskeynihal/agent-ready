# Proof and blast radius

A pull request from an agent should answer two questions without anyone running anything: **does it work**, and **what could it break**.

## The PR template

`.github/pull_request_template.md` has four parts:

1. **What and why**, with a before and an after.
2. **Proof it works**: the `verify` summary (pass and fail counts, coverage), the tests added and what each proves, and a screenshot or Playwright trace for UI changes.
3. **Blast radius**: the report below, then in plain words: features or endpoints that could be affected, data changes, config or infra changes, and how to roll back.
4. **Reuse check**: any new helper or dependency, and why nothing in the inventory fitted.

The `pr-proof` skill fills it in: it runs `verify`, lists the tests, collects the trace, and runs the blast-radius report.

## Blast radius

```bash
npm run blast-radius            # against origin/main
npm run blast-radius -- main    # against another base
```

It combines `git diff` with dependency-cruiser's view of your import graph. For a one-line change to a shared schema in the example monorepo, it prints:

```markdown
## Blast radius (against `main`)

### Files changed
 packages/shared/src/bookmark.ts | 1 +

### Import graph
**Changed modules (1)**
- `packages/shared/src/bookmark.ts`

**Code that depends on them, directly or indirectly (9)**
- `apps/api/src/app.ts`
- `apps/api/src/db/bookmarks.ts`
- `apps/api/src/services/bookmarks.ts`
- `apps/web/src/api/client.ts`
- `apps/web/src/App.tsx`
- ...

**Tests that exercise them (5)**
- `apps/api/src/app.test.ts`
- `apps/api/src/db/bookmarks.int.test.ts`
- `apps/web/src/App.test.tsx`
- ...

### Sensitive areas touched
- none
```

"Sensitive areas" are changes to the data layer, `.github/`, `infra/`, any `package.json` or `.env` files. Edit the pattern in `scripts/blast-radius.sh` to suit your repo.

In CI, the `blast-radius` job writes the same report to the job summary of every pull request.

## Screenshots and traces

Playwright keeps a trace when a test is retried and a screenshot when it fails. For a UI change, the skill asks for:

```bash
npx playwright test e2e/your-journey.spec.ts --trace on
npx playwright show-trace test-results/<test>/trace.zip
```

CI uploads `playwright-report/` and `test-results/` as an artifact.
