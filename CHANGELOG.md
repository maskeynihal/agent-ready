# Changelog

## Unreleased

### Added

- `react-best-practices` skill, adapted from [Vercel's](https://github.com/vercel-labs/agent-skills/tree/main/skills/react-best-practices) for a Vite app.
- Lint errors in the web app for awaiting in a loop, numbers used as conditions (`{count && <Badge />}` prints `0`), in-place `sort()` and `reverse()`, and `import()` of a path the bundler can't follow. If you keep the kit's ESLint config, `update` brings these in and may find problems in existing code.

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
