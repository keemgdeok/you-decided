# you-decided

English | [한국어](README.ko.md)

A skill for Claude Code and Codex that reads your past agent sessions and lists the decisions you made, with quotes from the logs.

<img src="docs/demo.png" width="760" alt="Sample card. AI wrote 9,893 lines, I made 7 decisions. AI: The simplest option is a per-IP limit with an in-memory counter. Me: Limit per API key, not per IP. Outcome: Limiter keyed by API key.">

Git records that the limiter is keyed by API key. It doesn't record that the agent suggested per-IP and you said no. That exchange is only in the session log, and Claude Code [deletes those after 30 days](https://code.claude.com/docs/en/data-usage) by default.

## Use

```bash
npx skills add keemgdeok/you-decided -g
```

This uses the [skills](https://github.com/vercel-labs/skills) installer, which needs Node 22.20 or newer. On Node 20, clone the repository into `~/.claude/skills/you-decided` or `~/.codex/skills/you-decided` instead. Codex compresses most of its logs, and reading those takes Node 22.15.

Open a project you built with an agent and type `/you-decided` (`$you-decided` in Codex).

To see a sample report without installing:

```bash
npx github:keemgdeok/you-decided demo
```

## What you get

Files go to `.you-decided/` in your project, which git ignores.

- `report.html`: how many decisions you made and how many times you went with the AI, then every decision with what the AI said next to what you said
- `card.png`: one decision as an image (needs Chrome, Chromium or Edge)
- `decisions.json`: the data behind both, which you can edit

Ask for a Markdown version to paste into a PR, or a share version without quotes and file paths.

## How it works

1. A script collects your messages from Claude Code, Codex and Antigravity logs, with what the agent said just before each one. It masks keys, emails and IP addresses.
2. Your agent reads them and picks out the decisions.
3. The script looks up every quote in the logs. If one doesn't match, there is no report.

The quotes are checked. The choice of decisions is the agent's judgment, so it can miss one or pick something minor. Tell it what to drop or add.

## Before you run it

- **Time and cost:** A project with 216 messages took 144 seconds and $2.34 in Claude Code with Opus 5.5. On a longer history it starts with the newest sessions and stops after 15 pages of logs. Run it again to continue.
- **Privacy:** The script sends nothing. Your agent does read the logs, so they go to your model provider like any other session.
- **Sharing:** Masking works on patterns and can miss things. A share version still shows project names and decision summaries. Look before you post.
- **Line counts:** Estimates from the edits in the logs. A `+` means the log kept only part of them.
- **Platforms:** Used on macOS. The tests also pass on Linux. Windows, and running the skill inside Antigravity, are untested.

## Development

`npm test` runs everything, and there is nothing to install. If it misreads a log, open an issue with a made-up example instead of your real one.

[MIT](LICENSE)
