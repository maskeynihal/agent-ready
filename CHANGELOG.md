# Changelog

## Unreleased

### Added

- A guide to [using Claude Opus 5.6 and Sonnet 5.6](website/guide/claude-models.md): which to pick, which effort level, and where to set them in Claude Code, Cursor, the factory and the evals.
- Claude Code now loads the kit's skills and path rules by itself, from short entries in `.claude/skills/` and `.claude/rules/` that point to the shared files. Before, it had to follow a note in `CLAUDE.md`. With `--skip cursor`, `.claude/rules/` holds the full rules, which such installs didn't get before. Skills and Cursor rules your team wrote get entries too. `doctor` warns when an entry is missing or out of date, and `update` fixes it.
- `react-best-practices` skill, adapted from [Vercel's](https://github.com/vercel-labs/agent-skills/tree/main/skills/react-best-practices) for a Vite app.
- Lint errors in the web app for collecting results one request at a time in a loop, `{count && <Badge />}` (it prints `0`), sorting or reversing an array in place that the code didn't make, and `import()` of a path the bundler can't follow. The rules are in `eslint/react-rules.mjs`, and the guard asks for a person's approval when a branch changes that file. If you keep the kit's ESLint config, `update` brings these in and may find problems in existing code.

### Changed

- Factory: a builder that needs a person (a wider Scope, a missing decision) now ends the run at once, and what it needs goes in the comment on the issue. Before, it was sent round again and the comment said only "nothing changed".

## 0.2.0

The first tagged version.

### Added

- `update` brings an installed kit up to date. Files you haven't changed are replaced; where both sides changed, yours stays and ours is put beside it to compare. An install made before 0.2.0 has no record of your edits, so its first `update` replaces nothing and lists every difference.
- `factory`, an optional part (`init --with factory`): agents build approved issues into draft pull requests, in a sandbox and behind a gate. A person merges.
- `evals`: measure a change to the agent setup on past tasks. Each run gets a fresh repository.
- `doctor` checks the wiring. It also warns about file paths in agent files that no longer exist and inventory libraries that aren't installed.

### Changed

- Stop hooks check committed work as well as uncommitted work.
- The guard compares whole config files. Exceptions need a person to add the `guard-approved` label.
- Agent-only installs build `verify` from the checks the repo already has.

### Fixed

- The stop hooks and the factory could miss an edit made in the same second as a commit when the file's size didn't change.
