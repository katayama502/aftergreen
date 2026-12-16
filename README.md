# Aftergreen

**Did the tests pass after the last edit?** Drop a Claude Code or Codex session into a single offline HTML file. Get a timeline, the original line numbers and a short prompt for the next check.

[Try the interactive demo](https://katayama502.github.io/aftergreen/) · [Download the offline page](https://github.com/katayama502/aftergreen/raw/refs/heads/main/index.html) · [日本語](README.ja.md) · [MIT](LICENSE)

![Synthetic Claude Code session. A test passes on line 9, followed by two more edits on lines 11 and 13.](timeline.svg)

A green test result can be accurate and already out of date. Aftergreen helps you review the recorded order of events before merging or handing a task to another agent. No hooks, LLM, API key, installation or test execution.

## Try it in 30 seconds

1. Open the [demo](https://katayama502.github.io/aftergreen/). Switch between **Edited after pass**, **Piped output**, **Filtered tests** and **Retested**.
2. For private logs, download [index.html](https://github.com/katayama502/aftergreen/raw/refs/heads/main/index.html), review the source and open the file offline. Drop one session from `~/.claude/projects/` or `~/.codex/sessions/` (common CLI locations). You can also paste JSONL. The page accepts up to 32 MiB.
3. Inspect line pairs in **Run history**. Copy the next check for your agent, or save a Markdown report or PNG card. The page does not send the prompt to an agent.

## CLI

Node.js 18+ with no dependencies. Run from the project root.

```sh
git clone https://github.com/katayama502/aftergreen.git
cd aftergreen
node cli.cjs stale.jsonl
node cli.cjs current.jsonl --check
node cli.cjs --json current.jsonl
node cli.cjs --md stale.jsonl > aftergreen-report.md
cat current.jsonl | node cli.cjs --check -
```

`--check` returns 0 for `current`, 1 for any other assessment and 2 for input or usage errors. Without it, a completed analysis exits 0. Use this as a review aid alongside your normal CI. The JSON schema is experimental.

## Reading the evidence

| Latest recognized run | Meaning |
| --- | --- |
| `stale` | A passing run overlaps or precedes a possible edit. Rerun on the latest code. |
| `compound` | A shell operator, redirect, wrapper or pipe obscures the result. Run the command directly. |
| `limited` | Arguments or skipped cases suggest a narrower selection. Check scope. |
| `failed` | A failure marker, tool error or nonzero exit was recorded. |
| `unknown` | Evidence is insufficient, e.g. missing result, mixed sessions or overlapping runs. |
| `none` | No supported test invocation was found. |
| `current` | The latest recognized command has a positive summary with no later detected edit or blocking ambiguity. |

**Scope matters.** The verdict follows the last recognized run in file order. It does not certify a commit, prove coverage, inspect your working tree, validate what a package script runs, or clear earlier failures in other suites. Check the full history. A log may be incomplete, fabricated or contain text that looks like a test summary. Never use this as the sole merge gate.

### Input support

- Claude Code JSONL with paired `tool_use` and `tool_result` blocks. A positive test summary with no error signal is accepted when no numeric exit is recorded.
- Codex rollout `response_item` calls and outputs, plus `codex exec --json` command and file-change events. A direct test needs an explicit zero exit and a positive summary. JavaScript code-mode calls receive conservative treatment. Only a subset of literal calls is recognized.
- Recognizes common invocations of npm, pnpm, yarn, Bun, Node test, pytest, unittest, Jest, Vitest, Playwright, Go, Cargo, .NET, Make and RSpec. Summaries are heuristic and primarily English. Some flags, wrappers and unusual summaries yield inconclusive results.
- Direct writes, patches and some shell mutations count as possible edits, including failed attempts. Opaque commands can make a result unknown. File order is a proxy for time. Some exports only record command completion. Other sessions, background work and external edits can be invisible.

### Privacy

The static app analyzes input in memory. It has no analytics, storage or external assets. The hosted demo makes an initial page request to GitHub Pages. Report exports use fixed tool names, counts, statuses and line numbers. They omit raw prompts, paths, arguments and output. Review reports before sharing. **Never upload a real session to an issue.**

## Develop

```sh
node build.cjs          # inline audit.cjs, samples.cjs and ui.js into page.html → index.html
node --test test.cjs
node build.cjs --check
```

Both front ends use [audit.cjs](audit.cjs). To add a runner, contribute a minimal synthetic passing example and one misleading output. Include the expected verdict and run the tests. Rebuild the page when changing the source.

Inspired by reports about [stale and piped runs in Claude Code](https://github.com/anthropics/claude-code/issues/104504) and [evidence-backed completion in Codex](https://github.com/openai/codex/issues/36718). For different workflows, see [Andon](https://github.com/PrimeFoldTools/Andon) for stop hooks and [trustbut](https://github.com/isAlmogK/trustbut) for rerunning tests. Independent project, unaffiliated with the agent vendors.
