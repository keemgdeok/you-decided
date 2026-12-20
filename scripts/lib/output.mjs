import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';
import { redact } from './text.mjs';
import { ls, READERS } from './readers.mjs';
import { check } from './check.mjs';
import { renderHtml, renderCard, renderQuickHtml, renderQuickCard, formatQuickSummary, renderMarkdown } from './render.mjs';

export function browserCandidates(platform = process.platform, env = process.env) {
  if (platform === 'darwin') {
    return [
      '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
      '/Applications/Chromium.app/Contents/MacOS/Chromium',
      '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge',
      'google-chrome', 'chromium', 'microsoft-edge',
    ];
  }
  if (platform === 'win32') {
    const roots = [env.PROGRAMFILES, env['PROGRAMFILES(X86)'], env.LOCALAPPDATA].filter(Boolean);
    const rels = ['Google\\Chrome\\Application\\chrome.exe', 'Chromium\\Application\\chrome.exe', 'Microsoft\\Edge\\Application\\msedge.exe'];
    return [...roots.flatMap((r) => rels.map((rel) => path.win32.join(r, rel))), 'chrome', 'msedge', 'chromium'];
  }
  return ['google-chrome', 'google-chrome-stable', 'chromium', 'chromium-browser', 'microsoft-edge', 'microsoft-edge-stable'];
}
function screenshot(html, png) {
  for (const b of browserCandidates()) {
    const r = spawnSync(b, ['--headless=new', '--disable-gpu', '--hide-scrollbars', '--force-device-scale-factor=2',
      '--window-size=1200,630', `--screenshot=${png}`, pathToFileURL(html).href], { stdio: 'ignore', timeout: 30000 });
    if (r.status === 0 && fs.existsSync(png)) return png;
  }
  return null;
}


export function renderQuick(candidates, outDir, { lang, share = false, png = true } = {}) {
  prepareOut(outDir);
  const html = path.join(outDir, share ? 'quick-report-share.html' : 'quick-report.html');
  fs.writeFileSync(html, renderQuickHtml(candidates, { lang, share }));
  const card = path.join(outDir, share ? 'quick-card-share.html' : 'quick-card.html');
  fs.writeFileSync(card, renderQuickCard(candidates, { lang, share }));
  const image = png ? screenshot(card, card.replace(/\.html$/, '.png')) : null;
  return { html, card: image ?? card, summary: formatQuickSummary(candidates, { lang }) };
}


const readJson = (file, what) => {
  let text;
  try { text = fs.readFileSync(file, 'utf8'); } catch { throw new Error(what); }
  try { return JSON.parse(text); } catch (e) { throw new Error(`${path.basename(file)} is not valid JSON: ${e.message}`); }
};
export const safeSlug = (s) => String(s ?? 'session').replace(/[^A-Za-z0-9_-]+/g, '_').replace(/^_+|_+$/g, '').slice(0, 64) || 'session';
const sessionFile = (s) => `${s.agent}-${safeSlug(s.session)}.json`;

function newSince(s, cited) {
  const last = s.moments.findLastIndex((m) => cited.has(m.id));
  return { done_until: last < 0 ? null : s.moments[last].ts, new_moments: s.moments.length - last - 1, covered: s.moments.length - last - 1 === 0 };
}

const SESSION_FILE = new RegExp(`^(?:${Object.keys(READERS).join('|')})-.+\\.json$`);
const citedIn = (d) => new Set(d.projects.flatMap((p) => [p?.decisions ?? []].flat().flatMap((x) => x?.moments ?? [])));
const byTime = (a, b) => String(a.ts).localeCompare(String(b.ts));

// Agents delete old logs and filters hide them, so moments that decisions cite are carried over from the last extract.
function keepCited(sdir, sessions, cited) {
  const found = new Set(sessions.flatMap((s) => s.moments.map((m) => m.id)));
  const out = [...sessions];
  for (const f of ls(sdir)) {
    if (!f.isFile() || !SESSION_FILE.test(f.name)) continue;
    let old;
    try { old = JSON.parse(fs.readFileSync(path.join(sdir, f.name), 'utf8')); } catch { continue; }
    const kept = (old.moments ?? []).filter((m) => cited.has(m.id) && !found.has(m.id));
    if (!kept.length) continue;
    const at = out.findIndex((s) => s.agent === old.agent && s.session === old.session);
    if (at < 0) out.push({ ...old, moments: kept });
    else out[at] = { ...out[at], moments: [...kept, ...out[at].moments].sort(byTime) };
  }
  return out.sort((a, b) => String(a.started).localeCompare(String(b.started)));
}

export function writeExtract(dir, c) {
  const sdir = path.join(dir, 'sessions');
  fs.mkdirSync(sdir, { recursive: true });
  let cited = new Set(), reviewed = [];
  const file = path.join(dir, 'decisions.json');
  if (fs.existsSync(file)) {
    const d = readJson(file, 'decisions.json cannot be read');
    if (!Array.isArray(d?.projects)) throw new Error('decisions.json needs a "projects" list. Fix it before running extract.');
    cited = citedIn(d);
    reviewed = [d.reviewed ?? []].flat();
  }
  c = { ...c, sessions: keepCited(sdir, c.sessions, cited) };
  cited = new Set([...cited, ...reviewed]);
  const used = new Set();
  const index = { generated: c.generated, sessions: c.sessions.map((s) => {
    const base = sessionFile(s).replace(/\.json$/, '');
    let name = `${base}.json`;
    for (let k = 2; used.has(name); k++) name = `${base}-${k}.json`;
    used.add(name);
    const body = JSON.stringify(s, null, 1);
    fs.writeFileSync(path.join(sdir, name), body);
    return { file: `sessions/${name}`, agent: s.agent, project: s.project, started: s.started, ended: s.moments.at(-1)?.ts ?? '',
      moments: s.moments.length, chars: body.length, ...newSince(s, cited) };
  }) };
  fs.writeFileSync(path.join(dir, 'index.json'), JSON.stringify(index, null, 1));
  for (const f of ls(sdir)) if (f.isFile() && SESSION_FILE.test(f.name) && !used.has(f.name)) fs.rmSync(path.join(sdir, f.name));
  return index;
}

const PAGE = 24000;
export function showNew(dir, { session, page = 1 } = {}) {
  const index = readJson(path.join(dir, 'index.json'), `No extracted logs in ${dir}. Run: you-decided extract`);
  const todo = index.sessions.filter((e) => e.new_moments);
  if (!session) {
    if (!todo.length) return 'Nothing new: every session is already in decisions.json. Run render.';
    const left = todo.reduce((n, e) => n + e.new_moments, 0);
    return [`${todo.length} sessions with ${left} new moments. Read each with: show --session FILE`,
      ...todo.map((e) => `  ${e.file}  ${e.agent}  ${e.project}  ${e.started.slice(0, 10)}  ${e.new_moments} new`)].join('\n');
  }
  const e = index.sessions.find((x) => x.file === session || path.basename(x.file) === path.basename(session));
  if (!e) throw new Error(`no session ${session} in index.json`);
  if (!e.new_moments) return `# ${e.file}  ${e.agent}  project ${e.project}\n\nNothing new in this session (already covered in decisions.json).`;
  const s = readJson(path.join(dir, e.file), `${e.file} is missing. Run extract again.`);
  const blocks = s.moments.slice(s.moments.length - e.new_moments).map((m) => [
    `## ${m.id}  ${m.ts}  ${m.kind}`,
    m.text && `USER: ${m.text}`,
    m.before && `BEFORE: ${m.before}`,
    m.files.length && `FILES: ${m.files.join(', ')}`,
    m.commits.length && `COMMITS: ${m.commits.join(' | ')}`,
  ].filter(Boolean).join('\n'));
  if (!blocks.length) return `# ${e.file}  ${s.agent}  project ${s.project}\n\nNothing new in this session (already covered in decisions.json).`;
  const pages = [[]];
  for (const b of blocks) { if (pages.at(-1).join('\n\n').length + b.length > PAGE && pages.at(-1).length) pages.push([]); pages.at(-1).push(b); }
  const safePage = Number.isFinite(page) ? Math.trunc(page) : 1;
  const n = Math.min(Math.max(1, safePage), pages.length);
  return [`# ${e.file}  ${s.agent}  project ${s.project}  page ${n} of ${pages.length}`, ...pages[n - 1],
    `last moment on this page: ${pages[n - 1].at(-1).match(/^## (\S+)/)[1]}`,
    n < pages.length ? `(more: show --session ${e.file} --page ${n + 1})` : '(end of this session)'].join('\n\n');
}

export function readExtract(dir) {
  const index = readJson(path.join(dir, 'index.json'), `No extracted logs in ${dir}. Run: you-decided extract --out ${dir}`);
  return { generated: index.generated, sessions: index.sessions.map((e) => readJson(path.join(dir, e.file), `${e.file} is missing. Run extract again.`)) };
}

// Swaps each extracted moment for the one in the raw log, so an edited copy cannot pass the check.
function withRaw(c, raw, cited) {
  const key = (s) => `${s.agent}:${s.session}`;
  const logs = new Map();
  for (const s of raw.sessions) logs.set(key(s), [...(logs.get(key(s)) ?? []), ...s.moments]);
  let unverified = 0;
  const errors = [];
  const sessions = c.sessions.map((s) => {
    const log = logs.get(key(s));
    if (!log) { unverified += s.moments.filter((m) => cited.has(m.id)).length; return s; }
    return { ...s, moments: s.moments.flatMap((m) => {
      const r = log.find((x) => x.ts === m.ts && x.kind === m.kind && x.text === m.text && x.before === m.before);
      if (r) return [{ ...r, id: m.id }];
      if (cited.has(m.id)) errors.push(`moment ${m.id} does not match the raw log. Run extract again`);
      return [];
    }) };
  });
  return { c: { ...c, sessions }, errors, unverified };
}

export function render(inDir, outDir, { share = false, png = true, md = false, raw } = {}) {
  let c = readExtract(inDir);
  const d = readJson(path.join(inDir, 'decisions.json'),
    `No decisions yet in ${inDir}. Ask your agent: "who decided? write my decision log" (see SKILL.md). To see a sample report, run: you-decided demo`);
  let errors = [], unverified = 0;
  if (raw && Array.isArray(d?.projects)) ({ c, errors, unverified } = withRaw(c, raw, citedIn(d)));
  if (!errors.length) errors = check(d, c);
  if (errors.length) throw new Error(`decisions.json failed ${errors.length} check(s):\n  - ${errors.join('\n  - ')}`);
  prepareOut(outDir);
  const html = path.join(outDir, share ? 'report-share.html' : 'report.html');
  fs.writeFileSync(html, renderHtml(d, c, { share }));
  const card = path.join(outDir, share ? 'card-share.html' : 'card.html');
  fs.writeFileSync(card, renderCard(d, c, { share }));
  const image = png ? screenshot(card, card.replace(/\.html$/, '.png')) : null;
  let markdown = null;
  if (md) {
    markdown = path.join(outDir, share ? 'decisions-share.md' : 'decisions.md');
    fs.writeFileSync(markdown, renderMarkdown(d, c, { share }));
  }
  return { html, card: image ?? card, unverified, ...(markdown ? { markdown } : {}) };
}

export function keepOutOfGit(dir) {
  const parts = path.resolve(dir).split(path.sep);
  const at = parts.lastIndexOf('.you-decided');
  if (at < 0) return false;
  const file = path.join(parts.slice(0, at + 1).join(path.sep) || path.sep, '.gitignore');
  if (fs.existsSync(file)) return false;
  fs.writeFileSync(file, '*\n');
  return true;
}

const isOldIndex = (file) => { try { const j = JSON.parse(fs.readFileSync(file, 'utf8')); return Array.isArray(j.sessions); } catch { return false; } };

// The output folder holds copies of private chats, so it must be ours and ignored by git.
export function prepareOut(dir) {
  dir = path.resolve(dir);
  const under = dir.split(path.sep).includes('.you-decided');
  const names = ls(dir).map((d) => d.name).filter((n) => n !== '.DS_Store');
  let ignore = null;
  try { ignore = fs.readFileSync(path.join(dir, '.gitignore'), 'utf8'); } catch {}
  const ours = under || !names.length || ignore === '*\n' || isOldIndex(path.join(dir, 'index.json'));
  if (!ours) throw new Error(`${redact(dir)} is not empty and was not made by you-decided. Pick an empty folder, or leave out --out to use .you-decided/ in the project.`);
  fs.mkdirSync(dir, { recursive: true });
  if (under) keepOutOfGit(dir);
  else if (ignore === null) fs.writeFileSync(path.join(dir, '.gitignore'), '*\n');
  return dir;
}
