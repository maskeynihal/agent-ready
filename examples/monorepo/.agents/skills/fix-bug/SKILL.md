---
name: fix-bug
description: Reproduce a bug with a failing test, fix it, and prove the fix. Use for any bug report, error or regression.
---

# Fix a bug

1. Reproduce: write the smallest test that fails because of the bug (unit if possible, integration or e2e if the bug lives there). Run it and paste the failure.
2. Find the cause. Explain it in one or two sentences before changing code.
3. Fix the cause, not the symptom. Keep the change small. Don't touch the new test. A timer, a retry, a cast or a comment explaining why the bug is OK is a symptom fix.
4. Run the new test (now green), then `npm run verify:fast`, then `npm run verify`.
5. Search for the same pattern elsewhere (`rg`). List other places at risk; fix them only if asked.
6. Use the `pr-proof` skill. Include the failing output from step 1 and the passing output from step 4.
7. Finish with the `retro` skill. For a small fix, a one-line entry is fine.

Keep it light: a bug fix needs no plan file, and one full `npm run verify` at the end is enough.
