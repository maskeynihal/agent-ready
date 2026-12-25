# Using Opus 5.6 and Sonnet 5.6

Anthropic released [Claude Opus 5.6 and Claude Sonnet 5.6](https://www.anthropic.com/claude-opus-5-6-and-sonnet-5-6) in December 2026. This page says which to pick and where to set it when you work with agent-ready. Checked on 25 December 2026; prices and defaults change, so follow the links before you rely on a number.

## Which one to use

**Start with Opus 5.6 at `medium` effort.** Use Sonnet 5.6 for small, clear tasks, where its lower price counts.

| | Opus 5.6 | Sonnet 5.6 |
| --- | --- | --- |
| Model ID | `claude-opus-5-6` | `claude-sonnet-5-6` |
| Price per million tokens, in / out | $4 / $20 | $2 / $10 |
| Default effort | `medium` | `medium` |
| Good for | Features across several files, hard bugs, plans, design work | One- or two-file changes, bugs with a clear cause, routine reviews |
| In this kit | `feature-workflow`, `improve-setup` | `fix-bug`, `pr-proof`, small factory tasks |

The last row is our suggestion from how Anthropic describes the models. We haven't measured it. Half the price per token isn't always half the cost: a run that needs more turns or another try can use up the saving.

## Which effort level

Effort sets how much the model thinks and how many tokens it spends. Both models take `low`, `medium`, `high`, `xhigh` and `max`, and thinking can't be switched off.

- **`medium`:** start here, as [Anthropic advises](https://platform.claude.com/docs/en/build-with-claude/effort) for both.
- **`low`:** cheaper. Sonnet 5.6 checks its own work less at this level, so keep the [stop hooks](/guide/workflow#the-hooks) on.
- **`high` or `xhigh`:** when `medium` fails on a hard task.
- **`max`:** last. On Sonnet 5.6 it can use many more tokens for no gain.

If you set a level for an older model, try `medium` again: the same name doesn't mean the same amount of thinking.

## In Claude Code

You need version 2.1.354 or later; run `claude update`.

```bash
claude --model opus --effort medium      # this session
claude --model sonnet --effort low
claude --model opusplan                  # Opus in plan mode, Sonnet to write the code
```

Inside a session, use `/model` and `/effort`. On Anthropic's own API, `opus` and `sonnet` mean the 5.6 models today and will move to newer ones. Use the full ID to stay on one version.

To give the whole team the same start, add these keys to `.claude/settings.json`, beside the kit's hooks:

```json
"model": "opus",
"effortLevel": "medium"
```

The defaults differ by account: most plans start on Opus 5.6, and Enterprise on Opus 5.5 until the organization allows 5.6. See [model configuration](https://code.claude.com/docs/en/model-config).

## In Cursor

Pick the model in the model picker. Cursor's model pages now redirect to the Grok Build docs, which list [Opus 5.6](https://docs.grok.com/build/agents-window/models/claude-opus-5-6) and [Sonnet 5.6](https://docs.grok.com/build/agents-window/models/claude-sonnet-5-6) with the same five effort levels, `medium` by default. The context window is 300k tokens, or up to 1M in Max Mode. Those pages don't name Cursor, so check that your picker shows both models.

## In the software factory

The [factory](/guide/software-factory) names no model, so Claude Code picks the default for the key's account. To choose, add the flags after `"-p"` in `factory/config.json`, in `build`, `review` or both:

```json
"claude",
"-p",
"--model",
"claude-sonnet-5-6",
"--effort",
"medium",
```

One split to try is Sonnet 5.6 for `build` and Opus 5.6 for `review`, so the stronger model checks the work. The spending caps in the same file still apply. The guard protects this file, so the change needs [a person's approval](/guide/workflow#guard-exceptions).

## Check it on your own tasks

Once `evals/tasks.json` has tasks, compare the two models on the same setup. Run each task three times per label, with `--trial 1`, `2` and `3`:

```bash
node scripts/agent-eval.mjs prepare <task> --label opus --trial 1 --agent "claude -p --model claude-opus-5-6 --effort medium --permission-mode acceptEdits"
node scripts/agent-eval.mjs prepare <task> --label sonnet --trial 1 --agent "claude -p --model claude-sonnet-5-6 --effort medium --permission-mode acceptEdits"
node scripts/agent-eval.mjs compare --a opus --b sonnet
```

These runs cost money. Change the model or the effort, not both, or you can't tell which one helped.

## Things to know

- **Read your old rules again.** Both models can follow writing and formatting rules more literally than older ones did. A line such as "drop grammar to be brief" in `AGENTS.md` or `CLAUDE.md` can make their writing hard to read. Remove rules written to fix an older model.
- **Don't paste API prompts into `CLAUDE.md`.** Anthropic's [prompting guide](https://platform.claude.com/docs/en/build-with-claude/prompt-engineering/prompting-claude-opus-5-6) is for apps that call the API. It says Claude Code doesn't need those prompts.
- **Data retention.** Opus 5.6 needs data retention unless Anthropic has cleared your organization to use it without. If you have a zero data retention agreement and get an error, use `claude-opus-5-5` or Sonnet 5.6. See [model availability](https://code.claude.com/docs/en/zero-data-retention#model-availability-under-zdr).
- **A flagged request can change the model.** If a safety check stops a request, most often about security or biology, Claude Code can run it again on an older model and stay there. It shows a notice; run `/model` to go back.
