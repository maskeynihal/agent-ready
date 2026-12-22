## What and why

<!-- One or two sentences. Link the ticket and the plan in docs/plans/ if there is one. -->

**Before:**
**After:**

## Proof it works

<!-- Paste output, not claims. Agents: use the pr-proof skill. -->

- [ ] `__RUN__ verify` passed. Summary:

```
<paste the pass/fail lines and coverage totals>
```

- Tests added or changed (and what each proves):
  -
- UI evidence (screenshot, video or Playwright trace), if the UI changed:

## Blast radius

# @if script-blast-radius
<!-- Paste `__RUN__ blast-radius`, then say in plain words what could break. -->
# @endif
# @if !script-blast-radius
<!-- List what depends on the change, then say in plain words what could break. -->
# @endif
<details><summary>Affected modules report</summary>

```
<paste>
```

</details>

- Features or endpoints that could be affected:
- Data changes (keys, GSIs, item shape, migrations): none / describe
- Config, env vars, infra or CI changes: none / describe
- Rollback plan:

## Reuse check

- [ ] I checked `docs/inventory.md` and the repo before writing new helpers.
- New dependencies or helpers, and why existing ones didn't fit:

## Changes outside the request

<!-- Every file or behaviour change the request didn't need, and why. "None" is the goal. -->

- None

## Retro

<!-- Agents: from the retro skill. What slowed you down or went wrong, and the one change to AGENTS.md, a rule, a skill or the inventory that would have helped. Also added to docs/agent-retros.md. -->

# @if script-guard
## Guard exceptions

<!-- Every guard-ok comment or Guard-ok trailer, why, and who agreed. A human accepts them with the `guard-approved` label. -->

- None

# @endif
## Notes for the reviewer

<!-- Anything unsure, untested, or worth a close look. Say if an AI agent wrote most of this. -->
