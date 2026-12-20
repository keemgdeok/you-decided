#!/usr/bin/env node
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { redact } from './lib/text.mjs';
import { READERS, extract, gitRoot } from './lib/readers.mjs';
import { LABELS } from './lib/labels.mjs';
import { safeSlug, prepareOut, writeExtract, showNew, render, renderQuick } from './lib/output.mjs';

export { redact, esc } from './lib/text.mjs';
export * from './lib/readers.mjs';
export * from './lib/labels.mjs';
export * from './lib/check.mjs';
export * from './lib/render.mjs';
export * from './lib/output.mjs';

const USAGE = `you-decided: what you decided while coding with agents

  you-decided [options]               instant card & summary from local logs (0 tokens)
  you-decided demo [--share] [--md]   open a sample report
  you-decided extract [options]       gather moments of the project you are in
      --all                              every project instead
      --project NAME                     exact project match, or projects containing NAME
      --agent claude,codex,antigravity   which logs (default: all)
      --since YYYY-MM-DD                 only moments from this day on
      --lang en|ko                       language for instant summary (default: auto)
  you-decided show [--session FILE [--page N]]   print the moments not judged yet
  you-decided render [--share] [--md] check decisions.json and write the HTML report

  --share        omit quotes, AI proposals and file paths
  --md           also write decisions.md for PR descriptions or portfolios
  --out DIR      working folder (default .you-decided/ in the project, kept out of git)
  --no-open      do not open the report in the browser
  -h, --help     show this help

For verified AI-vs-Me decision quotes, run /you-decided in your agent. See SKILL.md.`;

const CMDS = new Set(['quick', 'extract', 'show', 'render', 'demo', 'help']);

export function parseArgs(argv) {
  let cmd = 'quick', start = 0;
  if (argv[0] === '-h' || argv[0] === '--help') { cmd = 'help'; start = 1; }
  else if (argv[0] && !argv[0].startsWith('-')) {
    if (!CMDS.has(argv[0])) throw new Error(`unknown command: ${argv[0]}\n\n${USAGE}`);
    cmd = argv[0];
    start = 1;
  }
  const a = { cmd, open: true, share: false, md: false, all: false, home: os.homedir() };
  for (let i = start; i < argv.length; i++) {
    const k = argv[i];
    const val = () => { if (argv[i + 1] === undefined) throw new Error(`${k} needs a value`); return argv[++i]; };
    if (k === '-h' || k === '--help') { a.cmd = 'help'; return a; }
    else if (k === '--agent') a.agents = val().split(',');
    else if (k === '--project') a.project = val();
    else if (k === '--since') a.since = val();
    else if (k === '--lang') a.lang = val();
    else if (k === '--out') a.out = path.resolve(val());
    else if (k === '--share') a.share = true;
    else if (k === '--md') a.md = true;
    else if (k === '--no-open') a.open = false;
    else if (k === '--home') a.home = val();
    else if (k === '--all') a.all = true;
    else if (k === '--session') a.session = val();
    else if (k === '--page') { a.page = Number(val()); if (!Number.isInteger(a.page) || a.page < 1) throw new Error('--page needs a positive integer'); }
    else throw new Error(`unknown option: ${k}\n\n${USAGE}`);
  }
  const here = process.cwd();
  a.here = here;
  if (!a.all && !a.project && a.cmd !== 'demo' && a.cmd !== 'help' && here !== os.homedir()) a.within = gitRoot(here) ?? here;
  a.out ??= path.join(a.within ?? here, '.you-decided', a.cmd === 'demo' ? 'demo' : a.within ? '' : a.project ? `project-${safeSlug(a.project)}` : 'all');
  if (a.since && !/^\d{4}-\d{2}-\d{2}$/.test(a.since)) throw new Error('--since needs YYYY-MM-DD');
  if (a.lang && !LABELS[a.lang]) throw new Error(`unknown lang: ${a.lang} (use ${Object.keys(LABELS).join(', ')})`);
  for (const g of a.agents ?? []) if (!READERS[g]) throw new Error(`unknown agent: ${g} (use ${Object.keys(READERS).join(', ')})`);
  return a;
}

function open(file) {
  const cmd = process.platform === 'darwin' ? 'open' : process.platform === 'win32' ? 'explorer' : 'xdg-open';
  spawn(cmd, [file], { stdio: 'ignore', detached: true }).on('error', () => {}).unref();
}

function main() {
  const a = parseArgs(process.argv.slice(2));
  if (a.cmd === 'help') {
    console.log(USAGE);
    return;
  }
  if (a.cmd === 'quick') {
    const c = extract(a.home, a);
    if (!c.sessions.length) throw new Error(a.within
      ? `No agent sessions found for ${redact(a.within)}. Run it inside a project you worked on with an agent, or pass --all.`
      : 'No agent sessions found in ~/.claude, ~/.codex or ~/.gemini' + (a.project || a.since ? ' for these filters.' : '.'));
    const { html, card, summary } = renderQuick(c, a.out, { lang: a.lang, share: a.share });
    console.log(`${summary}\n\nreport: ${html}\ncard:   ${card}\nnext:   for verified AI-vs-Me decision quotes, run /you-decided (see SKILL.md)`);
    if (a.open) open(html);
  } else if (a.cmd === 'extract') {
    const c = extract(a.home, a);
    if (!c.sessions.length) throw new Error(a.within
      ? `No agent sessions found for ${redact(a.within)}. Run it inside a project you worked on with an agent, or pass --all.`
      : 'No agent sessions found in ~/.claude, ~/.codex or ~/.gemini' + (a.project || a.since ? ' for these filters.' : '.'));
    const names = [...new Set(c.sessions.map((s) => s.project))].filter((n) => n !== '(no project)');
    if (!a.all && !a.project && !gitRoot(a.here) && names.length > 1) {
      const count = (n) => c.sessions.filter((s) => s.project === n).length;
      throw new Error([`This folder holds ${names.length} projects. Pick one with --project NAME, or pass --all for one report of everything:`,
        ...names.sort((x, y) => count(y) - count(x)).map((n) => `  ${n}  (${count(n)} sessions)`)].join('\n'));
    }
    prepareOut(a.out);
    const index = writeExtract(a.out, c);
    const todo = index.sessions.filter((s) => s.new_moments);
    console.log(`you-decided: ${index.sessions.length} sessions → ${path.join(a.out, 'index.json')} (${todo.length} with moments not in decisions.json yet)`);
    for (const s of index.sessions) console.log(`  ${(s.new_moments < s.moments ? `+${s.new_moments}` : 'new').padStart(4)} ${s.agent.padEnd(11)} ${s.project.slice(0, 28).padEnd(28)} ${s.started.slice(0, 10)}  ${String(s.moments).padStart(4)} moments  ${s.file}`);
    console.log(`next: your agent reads the session files, writes ${path.join(a.out, 'decisions.json')}, then runs: you-decided render`);
  } else if (a.cmd === 'show') {
    console.log(showNew(a.out, a));
  } else if (a.cmd === 'render') {
    const { html, card, markdown, unverified } = render(a.out, a.out, { share: a.share, md: a.md, raw: extract(a.home) });
    console.log([`report: ${html}`, `card:   ${card}`, markdown && `md:     ${markdown}`,
      unverified && `note:   ${unverified} cited moment(s) come from logs that are gone, so they were checked against the saved copy`].filter(Boolean).join('\n'));
    if (a.open) open(html);
  } else if (a.cmd === 'demo') {
    const { html, card, markdown } = render(path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'examples', 'demo'), a.out, { share: a.share, md: a.md });
    console.log([`sample report: ${html}`, `sample card:   ${card}`, markdown && `sample md:     ${markdown}`].filter(Boolean).join('\n'));
    if (a.open) open(html);
  }
}

const isMain = () => {
  try { return Boolean(process.argv[1]) && fs.realpathSync(process.argv[1]) === fs.realpathSync(fileURLToPath(import.meta.url)); }
  catch { return false; }
};
if (isMain()) {
  try { main(); } catch (e) { console.error(`you-decided: ${e.message}`); process.exit(1); }
}
