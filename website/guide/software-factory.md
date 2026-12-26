# Software factory

A software factory takes written tasks in at one end and gives you reviewed pull requests at the other, by the same steps every time. The `factory` part adds one to your repo: an agent builds a task that a person approved, checks it, has a second agent review it, and opens a **draft pull request**. A person reviews and merges.

It's opt-in, and off until you switch it on.

```bash
npx github:maskeynihal/agent-ready init --with factory    # with the rest of the kit
npx github:maskeynihal/agent-ready init --only factory    # you already have the kit
```

## How a task moves

| Step | Who | What happens |
| --- | --- | --- |
| **Write** | A person, with the `factory-spec` skill | A small task: the problem, acceptance criteria that each name a proof, and the paths it may change |
| **Approve** | A person | Adds the `factory:ready` label |
| **Admit** | Code | Checks who asked, that the task is complete, and that there is room in the queue |
| **Build** | Agent | Writes the tests, then the change |
| **Gate** | Code | Checks paths, size and tests, then runs the guard, `verify:fast` and `format:check` |
| **Review** | A second agent, read-only | Looks for what the checks can't see. Its verdict is advice |
| **Repeat** | Code | Sends problems back, at most twice. Stops early if the same failure returns, or if the builder says it is blocked |
| **Publish** | Code | Checks it all again on a clean machine, then opens a draft pull request |
| **Merge** | A person | Reviews and merges |

If any step fails, the issue gets the `factory:needs-human` label and a comment that says why. If the builder needs something only a person can give, such as a wider Scope or a decision, the comment says what. The factory never merges, and has no setting that makes it.

## Try it on your machine first

You need an agent's command-line tool, installed and signed in. Nothing goes to GitHub.

1. Ask your agent to use the `factory-spec` skill to write a task, or write one by hand:

   ```markdown
   # Reject tags longer than 30 characters

   ### Problem

   People paste whole sentences into the tag field, and those tags are useless later.

   ### Acceptance criteria

   - Given a tag of 30 characters, when it is saved, then it is accepted. Proof: packages/shared/src/bookmark.test.ts, a boundary case
   - Given a tag of 31 characters, when it is saved, then it is rejected with "Tag must be at most 30 characters". Proof: packages/shared/src/bookmark.test.ts, an error case

   ### Scope

   - packages/shared/src/bookmark*

   ### Size

   Small
   ```

2. Commit your work, then run:

   ```bash
   node scripts/factory.mjs check-spec docs/plans/tag-limit.md
   node scripts/factory.mjs run docs/plans/tag-limit.md
   ```

It works in its own git worktree, in `../<repo>-factory/`, so your checkout stays as it is. It ends with a commit on a `factory/...` branch for you to read. Add `--pr` to push it and open the draft pull request. An issue number works in place of the file.

::: warning
On your machine the agent runs as you. A worktree keeps its files apart; it is not a sandbox. Run only tasks you have read, or use a container.
:::

## Run it on GitHub

1. **Labels:** run `node scripts/factory.mjs labels`.
2. **Key:** add `ANTHROPIC_API_KEY` as a repository secret, or `CODEX_API_KEY` with `"agent": "codex"` in `factory/config.json`. Use a key made for this, with a spending limit.
3. **Permission:** in Settings, Actions, General, turn on "Allow GitHub Actions to create and approve pull requests".
4. **Protection:** protect your default branch: require a pull request, a person's review and your checks. This is what really stops an unreviewed merge.
5. **Switch it on:** set the repository variable `FACTORY_ENABLED` to `true`. Delete it to stop new runs.

Then open an issue with the "Factory task" form, read it, and add `factory:ready`.

A pull request opened with GitHub's own token [holds its CI runs](https://docs.github.com/en/actions/concepts/security/github_token) until someone selects **Approve workflows to run**. To start CI straight away, add a GitHub App or fine-grained personal token as `FACTORY_GITHUB_TOKEN`, with write access to contents, issues and pull requests on this repository only.

## Settings

`factory/config.json`:

| Setting | Default | What it does |
| --- | --- | --- |
| `agent`, `agents` | `claude` | Which agent to run, its exact commands, its key and the `hosts` it may reach on GitHub. The prompt arrives on standard input, so any headless agent fits |
| `verify` | `verify:fast`, then `format:check` | The checks the gate runs. Your full CI still runs on the pull request |
| `limits.rounds` | 2 | Times a failed attempt goes back |
| `limits.files`, `limits.lines` | 20, 600 | The largest change it may make, lockfiles aside |
| `limits.open` | 3 | Tasks building or waiting for review. More than you can review is just a queue |
| `limits.minutes` | 45 | The longest one agent session or check may take |
| `never` | workflows, agent files, secrets, the factory | Always refused, whatever the task says |
| `askFirst` | dependencies, configs, the table definition | Refused unless the task's Scope names the exact path |

The Claude commands also cap turns, and spend at about $5 per build session and $1 per review. Three rounds of both can therefore reach about $18. Claude Code checks its cap against an estimate and can overshoot, so the key's own limit is the real one. The Codex commands have no spending cap at all, so with Codex the limit on the key is the only one: set it before you switch the factory on.

To pick the Claude model and effort level, see [Opus 5.6 and Sonnet 5.6](/guide/claude-models#in-the-software-factory).

`factory/build.md` and `factory/review.md` are the prompts. Changes to any of these files need [a person's approval](/guide/workflow#guard-exceptions), because the guard protects them.

## Security

Text in an issue is input from a stranger, even after you label it. [Clinejection](https://adnanthekhan.com/posts/clinejection/) turned an issue title into a compromised release. So the workflow is split:

| Job | Has the agent and its key | Can write to GitHub | Runs the new code | Network |
| --- | --- | --- | --- | --- |
| Admit | no | labels and comments | no | open |
| Build | **yes** | no | yes | the model's API only |
| Gate | no | no | yes | the model's API only |
| Publish | no | branches and pull requests | no | open |

- Only someone with write access can start a run, and it uses the issue text as it was when they added the label.
- The rules come from your default branch, from a copy outside the agent's folder. The gate checks the change again on a machine the agent never touched.
- The agent's process gets its own key and no GitHub token. The checks get no keys.
- `factory/sandbox.sh` runs the agent and all new code as a separate user with no `sudo`, and with no network except the hosts listed for that agent in `factory/config.json`. It tests those limits first, and stops if one doesn't hold.

**What this doesn't stop:** the model's API itself. A hostile task could make the agent send code it can read to that API under someone else's account. The agent also holds its own key and could spend it. So read a task before you label it, above all if someone else wrote it, and give that key a spending limit.

The sandbox is for GitHub-hosted Linux runners, which are thrown away after each job. It refuses to run on your own runners, because it changes their users, DNS and firewall.

**If a run needs another host**, the log shows `factory proxy: refused "..."`. Add the host to `hosts` for your agent, and keep the list short: every host on it is somewhere code can be sent. A task that adds a dependency can't download it during the build, so add dependencies yourself first. Checks that need Docker can't run in the sandbox either; leave those to your normal CI.

## When not to use it

- **Quick fixes.** Writing the task takes longer than the change.
- **Work you can't describe yet.** If you can't name the proof, use [`feature-workflow`](/guide/workflow#feature-workflow) with a person.
- **Auth, payments, migrations and secrets.** A mistake costs too much. Add those paths to `never`.

Start with a few small, dull tasks. If tasks often come back as `needs-human`, fix how they are written before you raise any limit, and use [`eval-setup`](/guide/workflow#eval-setup) to test changes to the prompts.

## Where this comes from

The design follows [research into 63 sources](https://github.com/maskeynihal/agent-ready/issues/24): company write-ups, papers, talks and open-source factories.

| Finding | What the factory does |
| --- | --- |
| Stripe's [Minions](https://stripe.dev/blog/minions-stripes-one-shot-end-to-end-coding-agents-part-2) mix agent steps with plain code, and stop after two CI rounds | A script runs the line and counts the rounds |
| Coding agents pass the tests they can see more often than hidden ones, and [the gap grows with size](https://arxiv.org/abs/2605.21384) | Small tasks, with a hard size limit |
| Ordinary CI [accepted 85.8% of wrong repairs](https://arxiv.org/abs/2612.02421) in one study | Criteria name their proof, and the reviewer looks for swallowed errors |
| Pull requests reviewed only by agents [merged less often](https://arxiv.org/abs/2604.03196), in one observational study | The agent's review is advice; a person decides |
| Teams that removed people [reported outages and rewrites](https://github.com/humanlayer/advanced-context-engineering-for-coding-agents/blob/main/wsff.md) | People approve the task and the merge |
| GitHub's [agentic workflows](https://github.github.com/gh-aw/introduction/architecture/) keep the agent read-only, and a separate job writes | The same split |

**What isn't known:** we found no controlled study showing that a pipeline like this beats using an agent directly. Most published numbers come from companies describing their own systems. This one is new too: treat it as something to measure, not a promise.
