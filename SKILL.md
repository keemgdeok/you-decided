---
name: you-decided
description: Build a log of what the human engineer decided and owned while working with coding agents (Claude Code, Codex, Antigravity), per project and feature, from local session logs, as a fixed-layout HTML report. Use when the user asks what they decided, for a decision log, for evidence of their own judgment for a portfolio, review or PR, for a work journal from agent sessions, or says "who decided".
allowed-tools: Bash(node *you-decided.mjs *), Read(./.you-decided/**), Write(./.you-decided/**/decisions.json), Edit(./.you-decided/**/decisions.json), Read(~/.you-decided/**), Write(~/.you-decided/**/decisions.json), Edit(~/.you-decided/**/decisions.json)
---

# you-decided

You turn the user's agent logs into a decision log. The script gathers the moments; you judge which are decisions; the script checks your work and draws the report. Never write HTML yourself.

Run all three steps without asking the user anything. By default the log covers the project the user is working in (the current folder's git repo), across every agent that touched it.
If the user gave arguments: `all` means every project (`--all`), a name means those projects (`--project NAME`), a date means `--since YYYY-MM-DD`.

## 1. Extract

Run it from the user's project folder:

```bash
node <this skill's folder>/scripts/you-decided.mjs extract [--all | --project NAME] [--since YYYY-MM-DD] [--agent claude,codex,antigravity]
```

It prints its working folder `DIR` (default `.you-decided/` in the project; every output folder gets a `.gitignore` of `*`, and non-empty folders not created by `you-decided` are refused, so git ignores the folder and existing files are never touched). Write only `DIR/decisions.json`; never edit `index.json` or `sessions/`, since render compares them with the raw logs. If writing there fails, stop and tell the user; never write the results anywhere else. It writes `DIR/index.json` and one file per session in `DIR/sessions/`.
Pass the same scope options to `render`, or pass `--out DIR` to both.
The index lists each session's `file`, `agent`, `project`, dates, number of `moments`, size in `chars`, `done_until` (time of the last moment `decisions.json` cites, or null) and `new_moments` (how many came after it).
Each session file has `moments`: `id`, `ts`, `kind` (prompt, choice, interrupt, reject), `text` (the user's words; for `choice`, the answer they gave to a question the agent asked, with the question and its options in `before`), `before` (what the agent said or tried just before), `files` and `commits` (what changed right after).

Then read what is new, using only this script; do not read the files with other shell commands (cat, grep, node -e), since those stop to ask the user for permission:

```bash
node <this skill's folder>/scripts/you-decided.mjs show [same scope options]
node <this skill's folder>/scripts/you-decided.mjs show --session FILE [--page N] [same scope options]
```

The first lists the sessions with new moments, newest first. The second prints the new moments of one session, a page at a time.

If extract prints a `warning` about logs it could not read, repeat it to the user in your final message: the result is missing whatever those logs hold.

If extract says the folder holds several projects, show the user its list, ask which one (or `all`), and stop there.

Read the pages yourself, in this conversation. Do not hand them to subagents: they do not get this skill's permissions and stop to ask for each command. Run one `show` command at a time, never a shell loop over sessions.

Change `decisions.json` only with your file tools, in place: no copies or backups through the shell.

Read at most 25 pages in one run. Each page fits in one command's output, so read it there.
When you stop with pages left, finish steps 2 and 3 with what you read, then tell the user how many new moments are left and that running the skill again continues from there.

Go through the sessions one at a time, in the order listed, and the pages of a session in order. Moments already judged are not shown. If `decisions.json` exists, read it with your file tool, keep its decisions and add the new ones.

### What counts as a decision

This is your judgment, from reading the exchange; the script only checks facts. Ask: **without this message, would the work have gone another way?** Look at what the agent was about to do (`before`), what the user said, and what happened next (`files`, `commits`, the following moments).

| Agent | User | Judge |
|---|---|---|
| "I'll cache sessions in memory" | "No, use Redis. We restart the pods all day" | Decision (override): refused the plan and gave a reason |
| "Next I'd add an admin dashboard" | "Is a dashboard really what this API is for?" and the dashboard is dropped | Decision (scope): worded as a question, but it cut the work |
| "All tests pass" | "Shouldn't expired links return 410?" | Decision (correction or challenge) only if the work changed after it; otherwise a question |
| "Method A or B?" | "No wait, what is B?" | Not a decision: "no" is only how the sentence starts |
| "Shall I continue?" | "yes, go on" | Not a decision, unless the step was risky (approval) |
| "Write the tests first, or start on the signup page?" | "Start on the signup page" | Not a decision: picked the next step from the agent's list. It is one if the user gave a reason, changed the options, or the choice shaped the product |
| "Store uploads on disk (Recommended), or in a bucket?" | "Store uploads on disk (Recommended)" | Followed: took the design the agent recommended. Same for "yes" or "agreed" to a recommendation the agent stated |
| "Name it LinkStore (Recommended)?" | picks it | Followed, even if it looks small: the agent chose how the product works. Leave out only steps, tooling and setup |
| any | runs a command or skill ("/review", "run the linter") | Not a decision: what they did with the result may be |
| any | the same standing instruction in every message ("keep it simple") | One decision at most, where it first changed something |

- Judge the meaning, never the wording. A blunt "no" can be nothing, and a polite question can turn the project around.
- Prefer the few that mattered over many that did not. If you would not bring it up when explaining the project to a colleague, leave it out. Followed design choices are the exception: record each one, since they show how much the agent decided.
- If the user later reversed a decision, keep the final one, updating the earlier entry, and say so in `outcome`. If the earlier one was followed, keep both: the follow, with the reversal in its `outcome`, and the user's reversal.
- Do not flatter. If the agent recommended a design and the user just agreed, it is the agent's decision: record it with `"followed": true` so the report shows it on the AI side. An answer that picks the option marked `(Recommended)` is one; when one message answers several questions, record one per question.

## 2. Write `DIR/decisions.json`

```json
{
  "lang": "ko | en: the language the user writes in; labels and your text both use it",
  "reviewed": ["for each session you read, the `last moment on this page` id of the last page you read, so the next run skips them even where you found no decision"],
  "projects": [{
    "name": "project name a reader would recognize",
    "summary": "what the project is, one sentence",
    "decisions": [{
      "topic": "the feature or area, a few words",
      "type": "direction | override | scope | correction | challenge | approval | stop | rejection; leave out when followed",
      "followed": "optional true: the user took the agent's recommendation as it was; ai_quote is that recommendation and quote is the user's pick or yes",
      "ai_proposed": "what the agent proposed or was doing, from `before`",
      "ai_quote": "the agent's exact words from a cited moment's `before`: required for override",
      "ai_quote_translation": "optional: ai_quote in the report's language",
      "decided": "what the human decided, one plain sentence",
      "quote": "the user's exact words, copied from the moment's text",
      "quote_translation": "optional: the quote in the report's language, when the user spoke another one",
      "outcome": "what happened as a result",
      "evidence": ["files or commit messages copied from the cited moments"],
      "moments": ["moment ids this decision rests on"],
      "date": "optional YYYY-MM-DD; defaults to the first moment",
      "key": "optional true: a decision a reader must see first",
      "featured": "optional true on at most one decision: shown at the top and on the share card, so pick one whose two quotes a stranger to the project understands; without it an override that quotes the agent is picked"
    }]
  }]
}
```

Rules:
- A decision is a choice the human made that changed the work: picked a direction, overrode the agent, cut or set scope, corrected or challenged the agent, approved a risky step, stopped or rejected an action. Plain questions, thanks and small talk are not.
- `override`: the user chose against what the agent recommended. Use it only when `before` shows that recommendation, and copy that recommendation into `ai_quote`. A `choice` that passes over an option marked `(Recommended)` is an override: quote that option.
- A `choice` is a decision when the answer changed the work. The label was the agent's wording, so say in `decided` that the user picked it.
- Every decision except `stop` and `rejection` needs a `quote`: the user's own words from a cited moment, copied exactly (whitespace may differ), at least 8 characters long (or the entire message when shorter). No quote, no decision. `moments` and `evidence` must be JSON arrays, and `evidence` may only list files and commits from the cited moments. The render step rejects anything else.
- Name projects by what they are, not by folder names like `scratch-2026-…`. Merge sessions of the same project.
- Set `lang` to the user's language (`ko` or `en`; use `en` for any other) and write project `summary`, `topic`, `decided`, `ai_proposed`, `outcome` in that language. Quotes stay in the user's original words.
- Write `topic`, `decided`, `ai_proposed` and `outcome` as short phrases: no closing period, no middle dot (·). Use a comma or "and" instead. One phrase per field; do not join two sentences with a period.
- Write them the way the user would say it to a teammate: name the thing that changed ("keys, not IPs"), not its importance. State the decision, not the act of deciding: "links expire after 30 days", not "corrected the expiry to 30 days". Picked options, stops and rejections still say so. Drop words such as key, clear, robust, comprehensive, 핵심적인, 명확한, 종합적으로.
- Mark 1 to 5 decisions `"key": true` (at most 5 in the whole report): the ones a reader must see first, such as overriding the agent, catching its mistake, or a direction that shaped the project. The Markdown export lists these first, with their quotes.
- Do not invent dates, commits, proposals or outcomes. If you do not know, leave the field out.
- When adding to an existing `decisions.json`, keep its decisions and append the new ones.
- Masked values like `[email]`, `[ip]`, `[redacted]` stay masked; never try to recover them.

## 3. Render

```bash
node <this skill's folder>/scripts/you-decided.mjs render [--all | --project NAME | --out DIR] [--share] [--md] [--no-open]
```

If the check fails, fix `decisions.json` as the errors say and run render again. If it says a moment is unknown or does not match the raw log, run extract again first; never delete an earlier decision just to make the check pass. If one still fails, tell the user which.
If render prints a note about logs that are gone, pass it on to the user.
Render also writes a 1200×630 share card, `card.png` when Chrome, Chromium or Edge is installed, else `card.html`. Its top decision is an override that quotes the agent, else a key decision. Tell the user where the report and the card are.
`--share` writes `report-share.html` and `card-share.png` without quotes, AI proposals or file paths; offer it when the user wants to post the result.
`--md` also writes `decisions.md` (or `decisions-share.md` with `--share`) formatted for PR descriptions, retrospectives or portfolios.

To show the user a sample first, run `you-decided.mjs demo`.

## After

Tell the user the report path, how many decisions per project, and what you left out. After a first run, say how many moments are still unread and that running it again continues from there.
Ask whether any decision is wrong or not worth keeping. If they name one, remove or fix it in `decisions.json` and render again; do not add it back on later runs. Do not paste their quotes anywhere outside the report.
