<h1 align="center">you-decided</h1>

<p align="center"><strong>AI wrote the code. Here's what <em>you</em> decided.</strong></p>

<p align="center">
  <a href="https://github.com/keemgdeok/you-decided/actions/workflows/test.yml"><img src="https://github.com/keemgdeok/you-decided/actions/workflows/test.yml/badge.svg" alt="Tests"></a>
  <img src="https://img.shields.io/badge/reads-Claude%20Code%2C%20Codex%2C%20Antigravity-111111?style=flat-square" alt="Reads Claude Code, Codex and Antigravity logs">
  <img src="https://img.shields.io/badge/dependencies-0-111111?style=flat-square" alt="Zero dependencies">
  <img src="https://img.shields.io/badge/license-MIT-111111?style=flat-square" alt="MIT license">
</p>

<p align="center">English | <a href="README.ko.md">한국어</a></p>

<p align="center">
  <img src="docs/demo.png" width="760" alt="A you-decided card: The AI wrote the code, I made the calls, with counts of overrides and corrections and the clearest call quoted side by side">
</p>

Your git history shows what changed, not who made the call.
When an agent writes most of the code, what's still yours is the judgment: the direction you picked, the advice you turned down, the scope you cut, the command you stopped.

And it disappears: Claude Code [deletes its transcripts after 30 days](https://code.claude.com/docs/en/data-usage) by default.

`you-decided` reads your local Claude Code, Codex and Antigravity logs and keeps those calls, in your own words, next to what the AI said.

```bash
npx github:keemgdeok/you-decided
```

Run it inside a project you built with an agent. A few seconds, no API key, 0 tokens, nothing leaves your machine. You get a card with your numbers, safe to share. For the quoted calls in the card above, [add the skill](#full-decision-log-verified-ai-vs-me-quotes).

| What `git log` keeps | What `you-decided` keeps |
|---|---|
| `feat: add rate limiting` | **Override.** The agent said *"The simplest option is a per-IP limit with an in-memory counter."* You said *"Limit per API key, not per IP."* |
| `Move rate limit counters to Redis` | **Challenge.** *"Are you sure an in-memory counter works? We run 4 replicas behind the load balancer."* |
| *(nothing)* | **Stop.** You stopped the agent before it rewrote 2.1M existing links. |

## Why not just ask your agent?

You can paste a log into Claude and ask "what did I decide?". You'll get a plausible answer about one session, and no way to tell which quotes are real.

| | Asking your agent | you-decided |
|---|---|---|
| Quotes | Paraphrased, sometimes invented | Checked word for word against your logs by code, or the report isn't drawn |
| What the AI said | Remembered loosely | Its own words from just before your reply |
| Which logs | The ones you paste | Every Claude Code, Codex and Antigravity session that touched this project, found by the files they edited |
| How much | What fits in one context | Months, read in pages, picking up where the last run stopped |
| Secrets | Sent as they are | Masked before the agent reads anything |
| Counts | Estimated | How many times you talked to the AI, stopped it and blocked it, counted by code from the log events |
| Result | A chat reply, different every time | The same report and card every time, and a JSON file you can edit |

## Try it in seconds (no API key, 0 tokens)

```bash
npx github:keemgdeok/you-decided          # the project you are in
npx github:keemgdeok/you-decided --all    # every project
npx github:keemgdeok/you-decided demo     # a sample report from made-up data, your logs untouched
```

With zero LLM calls, it generates a share-safe summary card (`quick-card.png`, without raw log excerpts) and a local report (`quick-report.html`): approximate lines the AI wrote, how many times you talked to, stopped or blocked it, a waveform of your sessions, and the tool calls you blocked or interrupted.

## Full decision log (verified AI-vs-Me quotes)

To also extract and verify every override, correction, challenge and scope call side by side with what the AI said, install it as an agent skill.

Claude Code:

```bash
git clone https://github.com/keemgdeok/you-decided ~/.claude/skills/you-decided
```

Codex:

```bash
git clone https://github.com/keemgdeok/you-decided ~/.codex/skills/you-decided
```

Then, inside a project:

```text
/you-decided
```

On Codex, type `$you-decided`. Node 20 or newer is required.

## What you get

Everything lands in `.you-decided/` in your project:

- `quick-report.html` / `quick-card.png`: instant 0-token summary from running `you-decided` directly (does not overwrite a full report; `quick-card.png` omits raw log excerpts by default).
- `report.html`: a headline with the number of lines the AI wrote, a waveform of the whole project (gray for what the AI wrote, ticks for your messages, tall ticks for your decisions), a line counted straight from the logs by code (how many times you talked to the AI, stopped it and blocked it), how many times you overrode, corrected, stopped or steered the AI, the clearest call quoted side by side, and every decision in a list you can filter by type.
- `card.png`: a 1200×630 card with the clearest verified call (use `--share` for `card-share.png` without quotes before posting publicly). It needs Chrome, Chromium or Edge; without one you get `card.html`.
- `decisions.json`: the decisions as plain JSON. Edit it and render again if you disagree.
- `decisions.md` (with `--md`): clean Markdown for PR descriptions, retrospectives or portfolios.

Run it again later and it reads only what's new. The moments your decisions cite are kept, so the log still renders after your agent deletes the original transcripts.
Add `--share` (or ask your agent for a share version) to leave out quotes, AI proposals and file paths. Add `--md` to also write `decisions.md` (or `decisions-share.md`).

## Tested on

The author's own logs, on macOS:

| Agent | Project | Logs | Time | Cost | Decisions |
|---|---|---|---|---|---|
| Claude Code | data pipeline | 6 Codex sessions, 131 moments | 2.5 min | $1.71 | 31 |
| Claude Code | Kubernetes PRs | 1 Antigravity session | 41 s | $0.39 | 9 |
| Codex | Kubernetes PRs | same | 2.6 min | ChatGPT plan | 8 |

Line counts are approximate: they come from edits recorded in the logs (rewrites in the same session count changed lines; shell heredoc writes are not counted; Antigravity cuts long tool arguments, so its count is a floor).
Extract alone reads ~65 sessions from three agents in about 2–3 seconds; quick mode adds a few seconds when headless Chrome renders the PNG card.
Running it as a skill inside Antigravity, and on Windows or Linux, is not tested yet.

## Why you can trust it

Your agent writes the summaries. Plain code reads the raw logs again, checks every quote against them, and does not draw the report until every check passes. Secrets are masked and very long messages are cut before that comparison. If your agent has already deleted a log, the copy saved at extract time is used instead, and render tells you how many moments that covers. It rejects:

- a quote you never wrote
- a decision with no quote
- a quote too short to mean anything (under 8 characters, unless that is the whole message)
- an agent quote the agent never said
- an override that doesn't quote the agent's recommendation
- a moment that doesn't exist
- a file or commit that didn't follow the decision

Each rule has a test.

## Privacy

- The script makes no network calls (`npx` itself downloads the package), and the report blocks outside requests with a Content-Security-Policy.
- Common API keys and tokens (OpenAI, Anthropic, Stripe, Google, GitHub, GitLab, npm, HuggingFace, AWS, Slack, JWT, Bearer/Basic auth headers, URL passwords, private keys), email addresses, IP addresses and your home folder are masked before anything is written. Pattern-based masking is best-effort, so still review output or use `--share` before posting.
- To judge, your agent reads your logs, the same as in any session with that model provider.
- Every output folder (default `.you-decided/` or `--out DIR`) gets its own `.gitignore` (`*`), and non-empty folders not created by `you-decided` are refused, so git skips the output and your project files are never touched.

## Decision types

| Type | Meaning |
|---|---|
| Override | You chose against the agent's recommendation |
| Correction | You fixed a mistake the agent made |
| Challenge | You made the agent back up a claim |
| Stop | You interrupted it mid-task |
| Rejection | You refused a command or edit |
| Scope | You set or cut scope |
| Direction | You chose what to build or what comes next |
| Approval | You approved a risky step |

## FAQ

**Why let an AI pick my decisions?**
It only picks and summarizes. The quotes and evidence are checked by code, and `decisions.json` is yours to edit.

**My history is huge.**
One run reads up to 15 pages of new moments, renders what it has, and tells you how many are left. The next run continues from there.

**I ran it in a folder with several projects.**
It lists them and asks which one. Use `/you-decided NAME` for one, or `/you-decided all` for everything.

**Can I use it at work?**
Nothing leaves your machine except what your agent already sends its model. Use `--share` before posting, and check your company's rules.

## Develop

```bash
git clone https://github.com/keemgdeok/you-decided && cd you-decided
npm test
```

No dependencies to install. Got a log it reads wrong? Open an issue with a made-up snippet, not your real log.

## License

MIT
