# Why agent-ready

Coding agents are fast, and without guardrails they make the same mistakes in every repo:

- They write a new helper instead of finding the one you already have.
- They add a library you've already replaced.
- They stop when the code compiles, not when it works.
- They loosen a test or a lint rule to get to green.
- Their pull requests say "done" without showing why anyone should believe it, or what else the change could break.

Telling them not to helps a little. Making it fail helps a lot. agent-ready sets up both, in a way that works whichever agent your team uses.

## The ideas behind it

### One brief, many agents

Every agent reads a short `AGENTS.md`: what the project is, the commands to run, the boundaries. Claude Code reads it through `CLAUDE.md`, which imports it. Cursor's rules are short and point back to it. Keeping one source means the agents don't drift apart as the project changes.

### Checks over instructions

A rule in a markdown file is a suggestion. A lint error is not. The kit turns the rules that matter into checks:

| Rule                                           | Enforced by                                   |
| ---------------------------------------------- | --------------------------------------------- |
| No `any`, no unexplained `@ts-ignore`          | ESLint (typescript-eslint `strictTypeChecked`) |
| Don't duplicate functions                      | ESLint (SonarJS), jscpd                       |
| Don't bring back replaced libraries            | ESLint `no-restricted-imports`                |
| The front end never imports API code           | dependency-cruiser                            |
| Only the data layer talks to DynamoDB          | ESLint and dependency-cruiser                 |
| No unused files, exports or dependencies       | knip                                          |
| Coverage doesn't go down                       | Vitest coverage thresholds that ratchet up    |
| Checks don't get weaker                        | The guard, with exceptions approved by a human |

### Reuse first

`docs/inventory.md` lists the libraries you use and the helpers that already exist. The brief tells agents to check it before writing anything new, and the review rules flag code that duplicates it.

### A single definition of done

Everything ends in two commands. `verify:fast` (typecheck, lint, unit tests, guard) is the inner loop. `verify` runs everything. An agent's work is done when `verify` passes and it has pasted the summary.

### The agent checks itself

Hooks run `verify:fast` when the agent says it has finished, on committed work too. If anything fails, the agent gets the errors back and has to fix them, at most three times, without weakening the checks.

### Proof, not claims

The PR template, and the `pr-proof` skill that fills it, ask for evidence: command output, the tests that prove each change, a screenshot or Playwright trace for UI changes, and a blast-radius report showing which modules depend on what changed and which tests cover it.

## Who it's for

Teams with a TypeScript codebase, typically a React front end and a Node API, who use one or more coding agents and want them to work like a careful colleague. The DynamoDB and Playwright parts are optional.

## Does it make a difference?

We ran the same prompts on the same app with and without the kit. The code came out much the same, but with the kit the agent wrote about 3 times as many tests and every PR carried its proof. See [Before and after](/example/before-after) for the results and the draft PRs.
