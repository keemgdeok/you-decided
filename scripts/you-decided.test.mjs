import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import zlib from 'node:zlib';
import { safeSlug } from './lib/output.mjs';
import { extract, check, renderHtml, redact, writeExtract, readExtract, render, renderCard, shellEffects, showNew, keepOutOfGit, changedLines, browserCandidates, renderMarkdown, parseArgs, prepareOut } from './you-decided.mjs';

const put = (file, rows) => { fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(file, rows.map((r) => JSON.stringify(r)).join('\n') + '\n'); };
const ts = '2026-12-01T10:00:00Z';
const u = (content, extra = {}) => ({ type: 'user', sessionId: 's1', cwd: '/x/app', timestamp: ts, message: { content }, ...extra });
const ai = (content) => ({ type: 'assistant', sessionId: 's1', cwd: '/x/app', timestamp: ts, message: { content } });

function fixture() {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'wd-'));
  put(path.join(home, '.claude/projects/p1/s1.jsonl'), [
    ai([{ type: 'text', text: 'I suggest Redis for the cache.' }]),
    u('아니, SQLite로 해 <script>alert(1)</script> ssh me@192.168.0.21 or mail dev@example.com'),
    ai([{ type: 'tool_use', id: 't1', name: 'Edit', input: { file_path: '/x/app/src/cache.py', new_string: 'import sqlite3\ndb = sqlite3.connect("c.db")\n' } },
        { type: 'tool_use', id: 't2', name: 'Bash', input: { command: 'git add -A && git commit -m "use sqlite cache"' } },
        { type: 'tool_use', id: 't4', name: 'Bash', input: { command: "cat > notes.md <<'EOF'\nrun: npm test; then git commit -m \"x\"\nEOF" } },
        { type: 'tool_use', id: 't5', name: 'Bash', input: { command: 'rg "git commit" src' } },
        { type: 'tool_use', id: 't3', name: 'Bash', input: { command: 'rm -rf build', description: 'Delete build folder' } }]),
    u([{ type: 'tool_result', tool_use_id: 't3', is_error: true, content: "The user doesn't want to proceed with this tool use." }]),
    u([{ type: 'text', text: '[Request interrupted by user for tool use]' }]),
    u([{ type: 'tool_result', tool_use_id: 't1', is_error: false, content: "The user doesn't want to proceed with this tool use. (quoted in a grep)" }]),
    u('<system-reminder>injected</system-reminder>'),
    u([{ type: 'image', source: {} }, { type: 'text', text: '<system-reminder>ctx</system-reminder>' }, { type: 'text', text: 'what do you think of this page?' }]),
    u('\n\n<pasted_content id="a1">\n2 folders\n9 files\n</pasted_content id="a1">\n\nthis looks too busy'),
    u('meta', { isMeta: true }),
    u('plugin text', { origin: { kind: 'plugin' } }),
    u('subagent', { isSidechain: true }),
  ]);
  put(path.join(home, '.codex/sessions/2026/12/01/rollout-2026-12-01-aaaaaaaa-1111.jsonl'), [
    { type: 'session_meta', payload: { id: 'aaaaaaaa-1111', cwd: '/x/repos' } },
    { type: 'event_msg', timestamp: ts, payload: { type: 'agent_message', message: 'Shall I add a dark theme too?' } },
    { type: 'event_msg', timestamp: ts, payload: { type: 'user_message', message: '# Context from my IDE setup:\n\n## Active file: a.py\n\n## My request for Codex:\nNo themes. Fix the build first.' } },
    { type: 'response_item', timestamp: ts, payload: { type: 'custom_tool_call', name: 'apply_patch', input: '*** Begin Patch\n*** Update File: /x/repos/builder/src/run.py\n*** End Patch' } },
    { type: 'response_item', timestamp: ts, payload: { type: 'function_call', name: 'exec_command', arguments: JSON.stringify({ cmd: 'git commit -m "feat: fix the build"', workdir: '/x/repos/builder' }) } },
    { type: 'event_msg', timestamp: ts, payload: { type: 'turn_aborted', reason: 'interrupted' } },
  ]);
  put(path.join(home, '.gemini/antigravity/brain/g1/.system_generated/logs/transcript.jsonl'), [
    { type: 'PLANNER_RESPONSE', created_at: ts, content: 'I will migrate everything to Postgres.' },
    { type: 'USER_INPUT', source: 'USER_EXPLICIT', created_at: ts, content: "<USER_REQUEST>don't touch the db</USER_REQUEST><ADDITIONAL_METADATA>time</ADDITIONAL_METADATA>" },
    { type: 'PLANNER_RESPONSE', created_at: ts, tool_calls: [{ name: 'write', args: JSON.stringify({ TargetFile: '"/x/web/shop/src/app.ts"', Cwd: '"/x/web/shop"' }) }] },
    { type: 'PLANNER_RESPONSE', created_at: ts, tool_calls: [
      { name: 'edit_file', args: JSON.stringify({ Path: '"/x/web/shop/src/api.ts"', Target: 'a', Replacement: 'b' }) },
      { name: 'run_command', args: JSON.stringify({ CommandLine: JSON.stringify('cd /x/web/shop && \\\ngit commit -m "fix: shop paging"'), Cwd: '"/x/web/shop"' }) }] },
    { type: 'GENERIC', status: 'CANCELED', created_at: ts },
  ]);
  return home;
}

test('Claude: only human moments, with what came before and after; no fake commits or rejects', () => {
  const [s] = extract(fixture(), { agents: ['claude'] }).sessions;
  assert.deepEqual(s.moments.map((x) => x.kind), ['prompt', 'reject', 'prompt', 'prompt'], 'one reject, no duplicate interrupt, no reject quoted by a tool');
  assert.equal(s.moments[2].text, 'what do you think of this page?', 'a message with an image keeps its text');
  assert.equal(s.moments[3].text, '[pasted]\n\nthis looks too busy', 'pasted text is marked, the user\'s words kept');
  assert.equal(s.moments[0].before, 'I suggest Redis for the cache.');
  assert.deepEqual(s.moments[0].files, ['src/cache.py', 'notes.md'], 'files written by the shell count too');
  assert.deepEqual(s.moments[0].commits, ['use sqlite cache'], 'heredoc text and search patterns are not commits');
  assert.match(s.moments[1].before, /Delete build folder/);
});

test('shell commands: commits and written files, not words inside heredocs or code', () => {
  const fx = (cmd) => shellEffects(cmd, '/p');
  assert.deepEqual(fx("cat > t.mjs <<'EOF'\nrun('git add -A && git commit -m \"fake\"')\nEOF").commits, [], 'a commit inside a file being written');
  assert.deepEqual(fx("git commit -m \"$(cat <<'EOF'\nreal message\nEOF\n)\"").commits, ['real message']);
  assert.deepEqual(fx("cd sub && sed -i '' 's/a/b/g' README.md docs/x.md").files, ['/p/sub/README.md', '/p/sub/docs/x.md']);
  assert.deepEqual(fx("sed -i '' 's/who decided/you decided/' SKILL.md").files, ['/p/SKILL.md'], 'a sed script with spaces');
  assert.deepEqual(fx('mv old.mjs new.mjs; echo hi > /dev/null 2>&1').files, ['/p/new.mjs']);
  assert.deepEqual(fx("python3 - <<'PY'\np='src/app.py'\ns=open(p).read()\nopen(p,'w').write(s)\nPY").files, ['/p/src/app.py']);
  assert.deepEqual(fx('node -e "if (a > b.kind) fs.writeFileSync(\'out.json\', x)"').files, ['/p/out.json'], 'comparisons in code are not redirects');
});

test('Codex and Antigravity: requests, files, commits, interrupts, projects', () => {
  const home = fixture();
  const [cx] = extract(home, { agents: ['codex'] }).sessions;
  assert.equal(cx.moments[0].text, 'No themes. Fix the build first.', 'IDE context is dropped');
  assert.equal(cx.moments[0].before, 'Shall I add a dark theme too?');
  assert.deepEqual(cx.moments[0].files, ['builder/src/run.py']);
  assert.deepEqual(cx.moments[0].commits, ['feat: fix the build']);
  assert.equal(cx.moments[1].kind, 'interrupt');
  assert.equal(cx.project, 'builder', 'a session run in a folder of projects belongs to the project it edited');
  const [ag] = extract(home, { agents: ['antigravity'] }).sessions;
  assert.equal(ag.moments[0].text, "don't touch the db");
  assert.equal(ag.moments[0].before, 'I will migrate everything to Postgres.');
  assert.deepEqual(ag.moments[0].files, ['src/app.ts', 'src/api.ts'], 'newer edit_file calls name the file in Path');
  assert.deepEqual(ag.moments[0].commits, ['fix: shop paging'], 'commands encoded twice are decoded');
  assert.equal(ag.moments[1].kind, 'interrupt');
  assert.equal(ag.project, 'shop');
  const mine = extract(home, { within: '/x/repos/builder' }).sessions;
  assert.deepEqual(mine.map((x) => x.agent), ['codex'], 'only sessions that touched this project');
  assert.ok(!JSON.stringify(mine).includes('"paths"'), 'raw paths are never written out');
  assert.deepEqual(extract(home, { within: '/x/app/notes.md' }).sessions, [], 'a path guessed from a shell command does not pull a session into scope');
});

test('privacy: secrets, emails, IPs and the home folder are masked', () => {
  const [s] = extract(fixture(), { agents: ['claude'] }).sessions;
  assert.match(s.moments[0].text, /\[user@ip\] or mail \[email\]/);
  assert.equal(redact('key sk-ant-abcdefghijklmnop1234 at 10.0.0.5 in ' + os.homedir() + '/x'), 'key [redacted] at [ip] in ~/x');
  const fake = 'acme key: PKFAKE0123456789ABCDEF12\nacme secret key: fAkEsEcReT0123456789abcdefABCDEF0123456789xy\nweather api key: 0123456789abcdef0123456789abcdef\nPOSTGRES_PASSWORD=bluelamp\n비밀번호는 hunter22\nmy password is opensesame';
  const out = redact(fake);
  for (const v of ['PKFAKE', 'fAkEsEcReT', '0123456789abcdef0123', 'bluelamp', 'hunter22', 'opensesame']) assert.ok(!out.includes(v), `${v} is masked`);
  assert.equal(redact('Key decisions and a monkey: banana, commit 1a2b3c4'), 'Key decisions and a monkey: banana, commit 1a2b3c4', 'plain words stay');
  const keep = [
    'commit 4b825dc642cb6eb9a060e54bf8d69288fbee4904',
    'sha256:e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855',
    'https://github.com/org/repo/commit/4b825dc642cb6eb9a060e54bf8d69288fbee4904',
    'v1.2.3.4 and version 1.2.3.4 and 1.2.3.4-rc1 and 2026.12.20.1 and 1.2.3.4.5 and pkg@2026.12.20.1',
    '/var/folders/ab/cdefghijklmnopqrstuvwxyz1234567890ABCDEFGHIJ/T/file',
  ].join('\n');
  assert.equal(redact(keep), keep, 'git hashes, digests, versions and file paths are not over-redacted');
  assert.equal(redact('token=SGVsbG8gV29ybGQhIFRoaXMgaXMgYSB2ZXJ5IGxvbmcgc2VjcmV0IHRva2VuMTIzNDU2=='), 'token=[redacted]');
  assert.equal(redact('SGVsbG8gV29ybGQhIFRoaXMgaXMgYSB2ZXJ5IGxvbmcgc2VjcmV0IHRva2VuMTIzNDU2=='), '[redacted]', 'standalone base64 token is masked');
  assert.equal(redact('connect 192.168.1.1:8080'), 'connect [ip]:8080', 'real IPv4 with port is masked');
});

test('check: quotes are required and must be real; overrides must quote the agent', () => {
  const c = extract(fixture(), { agents: ['claude'] });
  const [m1, m2] = c.sessions[0].moments.map((m) => m.id);
  const good = { projects: [{ name: 'app', decisions: [
    { topic: 'Cache', type: 'override', decided: 'SQLite, not Redis', quote: '아니,  SQLite로 해', ai_quote: 'I suggest Redis', evidence: ['src/cache.py', 'use sqlite cache'], moments: [m1] },
    { topic: 'Build folder', type: 'rejection', decided: 'Kept the build folder', moments: [m2] },
  ] }] };
  assert.deepEqual(check(good, c), []);
  const took = { projects: [{ name: 'app', decisions: [{ topic: 'Cache', followed: true, decided: 'Redis', quote: 'SQLite로 해', ai_quote: 'I suggest Redis', moments: [m1] }] }] };
  assert.deepEqual(check(took, c), [], 'a followed decision needs no type');
  const noAi = { projects: [{ name: 'app', decisions: [{ ...took.projects[0].decisions[0], ai_quote: undefined }] }] };
  assert.ok(check(noAi, c).some((e) => e.includes('"ai_quote" is missing')), 'a followed decision quotes what the agent recommended');
  const bad = { lang: 'fr', projects: [{ name: 'app', decisions: [
    { topic: 'Cache', type: 'vibes', decided: 'x', quote: 'I never said this', evidence: ['src/other.py'], moments: [m1, 'nope'] },
    { topic: 'Cache', type: 'direction', decided: 'x', moments: [m1] },
    { topic: 'Cache', type: 'override', decided: 'x', quote: 'SQLite로 해', moments: [m1] },
    { topic: 'Cache', type: 'override', decided: 'x', quote: 'SQLite로 해', ai_quote: 'I suggest Mongo', moments: [m1] },
    { topic: '   ', type: 'direction', decided: 'x', quote: '   ', moments: [m1] },
    { topic: 'Cache', type: 'override', decided: 'x', quote: 'SQLite로 해', ai_quote: '   ', moments: [m1] },
    { topic: 'Stop', type: 'stop', decided: 'x', quote: '   ', moments: [m2] },
  ] }] };
  const errs = check(bad, c).join('\n');
  const many = { projects: [{ name: 'app', decisions: Array.from({ length: 6 }, () => ({ ...good.projects[0].decisions[1], key: true })) }] };
  assert.ok(check(many, c).some((e) => e.includes('mark at most 5')), 'at most 5 key decisions');
  for (const want of ['lang "fr"', 'type "vibes"', 'unknown moment "nope"', 'quote is not', 'evidence "src/other.py"', '"quote" is missing', '"ai_quote" is missing', 'ai_quote is not', '"topic" is missing', '"quote" is empty']) assert.ok(errs.includes(want), want);
});

test('render: escapes log text, follows lang, share hides quotes and paths, no network', () => {
  const c = extract(fixture(), { agents: ['claude'] });
  const d = { lang: 'ko', projects: [{ name: 'app', decisions: [{ topic: 'Cache', type: 'override', ai_proposed: 'Redis 인메모리 캐시 제안', decided: 'SQLite', quote: '<script>alert(1)</script>', ai_quote: 'I suggest Redis', evidence: ['src/cache.py'], moments: [c.sessions[0].moments[0].id] }] }] };
  assert.deepEqual(check(d, c), []);
  const html = renderHtml(d, c);
  assert.ok(!html.includes('<script>alert') && html.includes('&lt;script&gt;'), 'escaped');
  const ticked = renderHtml({ ...d, projects: [{ ...d.projects[0], decisions: [{ ...d.projects[0].decisions[0], decided: 'drop `<b>ops</b>`' }] }] }, c);
  assert.ok(ticked.includes('<code class="i">&lt;b&gt;ops&lt;/b&gt;</code>'), 'backticks become escaped inline code');
  assert.ok(html.includes('<small>내가 정함</small><b>1</b>'), 'labels follow lang');
  assert.ok(html.includes('<details>'), 'every decision is a row');
  assert.ok(html.includes('<b class="tp">Cache</b> <span class="ai">') && html.includes('</span> <span class="mm"><i>나</i>SQLite</span>'), 'topic, AI and me are separate cells, and copied text keeps them apart');
  const bold = renderHtml({ ...d, projects: [{ ...d.projects[0], decisions: [{ ...d.projects[0].decisions[0], decided: '**`v1` first**, 2 ** 3 and `**kwargs`' }] }] }, c);
  assert.ok(bold.includes('<i>나</i><code class="i">v1</code> first, 2 ** 3 and <code class="i">**kwargs</code>'), 'Markdown bold marks are not shown');
  assert.ok(html.includes('<span>AI가 쓴 코드 2줄</span><span>메시지 3</span>') && !html.includes('<figure class="wave">') && renderCard(d, c).includes('class="wave"'), 'the report leads with the counts, the card keeps the waveform');
  for (const page of [renderCard(d, c), renderCard(d, c, { share: true })]) {
    const stats = page.match(/<p class="sub">(.*?)<\/p>/)[1].match(/<span>[^<]+/g).map((x) => x.slice(6));
    assert.deepEqual(stats, ['AI가 쓴 코드 2줄', '메시지 3', '거부 1'], 'messages and blocks are counted from the logs, also on the share card');
  }
  assert.match(renderCard(d, c), /<div class="vs"><div class="box">[\s\S]*I suggest Redis/, 'the override with the AI quote is featured');
  const card = renderCard(d, c);
  assert.ok(card.includes('I suggest Redis') && card.includes('1200px') && !/https?:/.test(card.replace(/content="[^"]*"/g, '')), 'card has the featured quotes and no network');
  assert.ok(!renderCard(d, c, { share: true }).includes('I suggest Redis'), 'share card has no quotes');
  assert.ok(!renderCard(d, c, { share: true }).includes('Redis 인메모리 캐시 제안'), 'share card hides ai_proposed in featured box');
  assert.ok(card.includes('인용 2개 원문 대조') && !html.includes('<footer'), 'the card counts checked quotes; the report has no footer');
  const two = { ...d, projects: [{ ...d.projects[0], decisions: [d.projects[0].decisions[0], { ...d.projects[0].decisions[0], topic: 'Picked', type: 'scope', ai_quote: undefined, featured: true }] }] };
  assert.deepEqual(check(two, c), []);
  assert.match(renderCard(two, c), /<div class="vs"><div class="box">\s*<p class="topic">Picked/, 'featured wins over an override');
  assert.ok(renderCard(two, c).includes('Redis 인메모리 캐시 제안'), 'non-share featured box falls back to ai_proposed when ai_quote is absent');
  const one = d.projects[0].decisions[0];
  const both = renderHtml({ ...d, projects: [{ ...d.projects[0], decisions: [{ ...one, key: true }, { ...one, topic: 'Took', followed: true }] }] }, c);
  assert.ok(both.includes('<small>AI를 따름</small><b>1</b>') && both.includes('<small>내가 정함</small><b>1</b>') && both.includes('style="width:50%"'), 'the top splits who decided, in numbers and a bar');
  assert.deepEqual([...both.matchAll(/<li class="by-(ai|me)">/g)].map((m) => m[1]), ['me', 'ai'], 'each row says who decided');
  assert.ok(both.includes('<span class="ai"><i>AI</i>Redis 인메모리 캐시 제안</span>') && both.includes('<span class="ai"><i>AI</i>“I suggest Redis”</span>'), 'a row shows the AI side: the summary, or the exact recommendation that was followed');
  assert.ok(!both.includes('<details open') && !both.includes('핵심'), 'rows start closed and nothing is labelled important');
  const plain = renderHtml({ ...d, projects: [{ ...d.projects[0], decisions: [{ ...one, ai_proposed: undefined, ai_quote: undefined, type: 'direction' }] }] }, c);
  assert.ok(plain.includes('<span class="ai"><i>AI</i>—</span>'), 'a dash where the AI proposed nothing');
  assert.ok(renderCard(d, c).includes('<line class="base"'), 'waveform includes a baseline hairline');
  assert.ok(!/(src|href)=["']?https?:/.test(html), 'no external requests');
  const shared = renderHtml(d, c, { share: true });
  assert.ok(!shared.includes('&lt;script&gt;') && !shared.includes('src/cache.py') && !shared.includes('I suggest Redis') && !shared.includes('Redis 인메모리 캐시 제안'));
});

test('files: one file per session, covered sessions marked, render reads them back, demo works', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'wd-out-'));
  const c = extract(fixture());
  let index = writeExtract(dir, c);
  assert.equal(index.sessions.length, 3);
  assert.ok(index.sessions.every((s) => fs.existsSync(path.join(dir, s.file)) && s.new_moments === s.moments));
  const id = c.sessions.find((s) => s.agent === 'codex').moments[0].id;
  fs.writeFileSync(path.join(dir, 'decisions.json'), JSON.stringify({ projects: [{ name: 'builder', decisions: [{ topic: 'Themes', type: 'scope', decided: 'No themes', quote: 'No themes.', moments: [id] }] }] }));
  index = writeExtract(dir, c);
  const cx = index.sessions.find((s) => s.agent === 'codex');
  assert.equal(cx.new_moments, 1, 'the interrupt after the cited moment is still new');
  assert.ok(index.sessions.filter((s) => s.agent !== 'codex').every((s) => s.done_until === null && s.new_moments === s.moments));
  assert.ok(c.sessions[0].moments.every((m) => /-\d{10}(-\d+)?$/.test(m.id)), 'ids come from the time');
  assert.equal(readExtract(dir).sessions.length, 3);
  assert.match(showNew(dir), /3 sessions with 7 new moments/);
  const shown = showNew(dir, { session: cx.file });
  assert.ok(!shown.includes('No themes') && shown.includes('interrupt'), 'show prints only moments not judged yet');
  assert.match(shown, /last moment on this page: \S+/);
  const last = shown.match(/last moment on this page: (\S+)/)[1];
  const dj = JSON.parse(fs.readFileSync(path.join(dir, 'decisions.json'), 'utf8'));
  fs.writeFileSync(path.join(dir, 'decisions.json'), JSON.stringify({ ...dj, reviewed: [last] }));
  assert.equal(writeExtract(dir, c).sessions.find((e) => e.file === cx.file).new_moments, 0, 'reviewed sessions are not new again');
  assert.match(showNew(dir, { session: cx.file }), /Nothing new in this session/, 'show on a covered session returns a message instead of crashing');
  const out = render(dir, dir, { png: false });
  assert.ok(fs.existsSync(out.html) && out.card.endsWith('card.html') && fs.existsSync(out.card));
  const demo = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'examples', 'demo');
  assert.ok(fs.readFileSync(render(demo, dir, { png: false }).html, 'utf8').includes('shortlink-api'));
  assert.throws(() => render(fs.mkdtempSync(path.join(os.tmpdir(), 'wd-empty-')), dir), /Run: you-decided extract/);
});

test('output folder stays out of git without touching the project', () => {
  const repo = fs.mkdtempSync(path.join(os.tmpdir(), 'wd-repo-'));
  const out = path.join(repo, '.you-decided', 'demo');
  fs.mkdirSync(out, { recursive: true });
  assert.equal(keepOutOfGit(out), true);
  assert.equal(keepOutOfGit(out), false, 'written once');
  assert.equal(fs.readFileSync(path.join(repo, '.you-decided', '.gitignore'), 'utf8'), '*\n');
  assert.equal(keepOutOfGit(repo), false, 'only inside a .you-decided folder');
  assert.deepEqual(fs.readdirSync(repo), ['.you-decided']);
});

test('before clipping preserves both opening summary and closing recommendation', () => {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'wd-clip-'));
  const longBefore = 'OPENING SUMMARY: Here is the architecture context.\n' + 'detail line\n'.repeat(160) + 'FINAL RECOMMENDATION: Use Postgres instead of SQLite.';
  put(path.join(home, '.claude/projects/p1/s-long.jsonl'), [
    ai([{ type: 'text', text: longBefore }]),
    u('No, stick with SQLite.'),
  ]);
  const c = extract(home, { agents: ['claude'] });
  const m = c.sessions[0].moments[0];
  assert.ok(m.before.includes('OPENING SUMMARY:'), 'keeps opening');
  assert.ok(m.before.includes('FINAL RECOMMENDATION: Use Postgres instead of SQLite.'), 'keeps closing recommendation');
  assert.ok(m.before.includes('\n…\n'), 'marks middle ellipsis');
  const d = { projects: [{ name: 'app', decisions: [{ topic: 'DB', type: 'override', decided: 'SQLite', quote: 'No, stick with SQLite.', ai_quote: 'Use Postgres instead of SQLite.', moments: [m.id] }] }] };
  assert.deepEqual(check(d, c), []);
});

test('session filenames and moment IDs never collide across prefix-matching or duplicate sessions', () => {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'wd-col-'));
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'wd-col-out-'));
  put(path.join(home, '.codex/sessions/2026/12/01/rollout-aaaaaaaa-1111.jsonl'), [
    { type: 'session_meta', payload: { cwd: '/x/app' } },
    { type: 'event_msg', timestamp: ts, payload: { type: 'user_message', message: 'First session prompt' } },
  ]);
  put(path.join(home, '.codex/sessions/2026/12/01/rollout-aaaaaaaa-2222.jsonl'), [
    { type: 'session_meta', payload: { cwd: '/x/app' } },
    { type: 'event_msg', timestamp: ts, payload: { type: 'user_message', message: 'Second session prompt' } },
  ]);
  put(path.join(home, '.gemini/antigravity/brain/same-id/.system_generated/logs/transcript.jsonl'), [
    { type: 'USER_INPUT', source: 'USER_EXPLICIT', created_at: ts, content: '<USER_REQUEST>from ide</USER_REQUEST>' },
  ]);
  put(path.join(home, '.gemini/antigravity-cli/brain/same-id/.system_generated/logs/transcript.jsonl'), [
    { type: 'USER_INPUT', source: 'USER_EXPLICIT', created_at: ts, content: '<USER_REQUEST>from cli</USER_REQUEST>' },
  ]);
  const c = extract(home);
  assert.equal(c.sessions.length, 4);
  const ids = c.sessions.flatMap((s) => s.moments.map((m) => m.id));
  assert.equal(new Set(ids).size, 4, 'all moment IDs are unique across sessions');
  const index = writeExtract(dir, c);
  assert.equal(new Set(index.sessions.map((s) => s.file)).size, 4, 'all session filenames are unique');
  const back = readExtract(dir);
  assert.deepEqual(back.sessions.map((s) => s.moments[0].text).sort(), ['First session prompt', 'Second session prompt', 'from cli', 'from ide']);
});

test('diff-based line counting excludes unchanged context lines in Edit, MultiEdit and Antigravity', () => {
  assert.equal(changedLines('', 'a\nb\n'), 2);
  assert.equal(changedLines('a\nb\nc', 'a\nb\nc'), 0);
  assert.equal(changedLines('a\nb\nc', 'a\nc'), 0);
  assert.equal(changedLines('1\n2\n3\n4\n5', '1\n2\nTHREE\n4\n5'), 1);
  assert.equal(changedLines('1\n2\n3\n4\n5', '1\nTWO\n3\nFOUR\n5'), 2);
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'wd-lines-'));
  const ctxOld = Array.from({ length: 20 }, (_, i) => `line ${i + 1}`).join('\n');
  const ctxNew = ctxOld.replace('line 10', 'line 10 changed');
  put(path.join(home, '.claude/projects/p1/s-edit.jsonl'), [
    u('fix line 10 and 20'),
    ai([
      { type: 'tool_use', id: 'e1', name: 'Edit', input: { file_path: '/x/app/a.js', old_string: ctxOld, new_string: ctxNew } },
      { type: 'tool_use', id: 'e2', name: 'MultiEdit', input: { file_path: '/x/app/b.js', edits: [{ old_string: 'x\ny\nz', new_string: 'x\nY\nY2\nz' }] } },
    ]),
  ]);
  put(path.join(home, '.gemini/antigravity/brain/g-edit/.system_generated/logs/transcript.jsonl'), [
    { type: 'USER_INPUT', source: 'USER_EXPLICIT', created_at: ts, content: '<USER_REQUEST>tweak two lines</USER_REQUEST>' },
    { type: 'PLANNER_RESPONSE', created_at: ts, tool_calls: [
      { name: 'edit_file', args: JSON.stringify({ Path: '"/x/app/c.js"', Target: JSON.stringify(ctxOld), Replacement: JSON.stringify(ctxNew) }) },
      { name: 'edit_file', args: JSON.stringify({ Path: '"/x/app/d.js"', Edits: [{ Target: 'a\nb\nc', Replacement: 'a\nB\nc' }] }) },
    ] },
  ]);
  const [cl] = extract(home, { agents: ['claude'] }).sessions;
  assert.equal(cl.moments[0].ai_lines, 3, '1 changed line in Edit + 2 in MultiEdit, not 20+');
  const [ag] = extract(home, { agents: ['antigravity'] }).sessions;
  assert.equal(ag.moments[0].ai_lines, 2, '1 changed line in Target/Replacement + 1 in Edits');
});

test('browserCandidates includes Windows, macOS and Linux paths', () => {
  const win = browserCandidates('win32', { PROGRAMFILES: 'C:\\Program Files', 'PROGRAMFILES(X86)': 'C:\\Program Files (x86)', LOCALAPPDATA: 'C:\\Users\\dev\\AppData\\Local' });
  assert.ok(win.includes('C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe'));
  assert.ok(win.includes('C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe'));
  assert.ok(win.includes('C:\\Users\\dev\\AppData\\Local\\Google\\Chrome\\Application\\chrome.exe'));
  assert.ok(win.includes('msedge'));
  assert.ok(browserCandidates('darwin').some((p) => p.includes('Google Chrome.app')));
  assert.ok(browserCandidates('linux').includes('google-chrome-stable'));
});

test('markdown export: clean GFM table, key decisions, pipe escaping, and share redaction', () => {
  const c = extract(fixture(), { agents: ['claude'] });
  const d = {
    lang: 'en',
    projects: [{
      name: 'app',
      summary: 'A small cache service',
      decisions: [{
        topic: 'Cache | Storage',
        type: 'override',
        ai_proposed: 'Use Redis in memory',
        ai_quote: 'I suggest Redis for the cache.',
        decided: 'Use SQLite | local file',
        quote: '아니, SQLite로 해',
        outcome: 'Switched to SQLite',
        evidence: ['src/cache.py'],
        moments: [c.sessions[0].moments[0].id],
        key: true,
      }],
    }],
  };
  const md = renderMarkdown(d, c);
  assert.ok(md.includes('# You Decided\n\n> **Followed the AI 0, Decided myself 1**\n> AI wrote 2 lines, ') && !md.includes('I made'), 'the two counts lead, as in the report and the card');
  assert.ok(md.includes('### Cache | Storage *(2') && md.includes('I suggest Redis for the cache.') && md.includes('`src/cache.py`'));
  assert.ok(md.includes('Cache \\| Storage') && md.includes('Use SQLite \\| local file'), 'pipes inside table cells are escaped');
  assert.ok(md.includes('1 decision, 2 quotes checked against the logs'));
  assert.ok(md.includes('| Date | Topic | AI | Me | Outcome |') && md.includes('| Use Redis in memory | **Use SQLite \\| local file** |') && !/Override|Summary|Key Decisions|All Decisions/.test(md), 'no type labels or stock headings');
  const sharedMd = renderMarkdown(d, c, { share: true });
  assert.ok(!sharedMd.includes('I suggest Redis') && !sharedMd.includes('Use Redis in memory') && !sharedMd.includes('아니, SQLite로 해') && !sharedMd.includes('src/cache.py'));
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'wd-md-'));
  const demo = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'examples', 'demo');
  const out = render(demo, dir, { png: false, md: true });
  assert.ok(out.markdown?.endsWith('decisions.md') && fs.existsSync(out.markdown));
  const outShare = render(demo, dir, { png: false, md: true, share: true });
  assert.ok(outShare.markdown?.endsWith('decisions-share.md') && fs.existsSync(outShare.markdown));
  assert.ok(!fs.readFileSync(outShare.markdown, 'utf8').includes('src/ratelimit.py'));
});

test('readability invariants: WCAG contrast ratios, mobile overflow guards, and keyboard focus styles', () => {
  const c = extract(fixture(), { agents: ['claude'] });
  const d = { lang: 'en', projects: [{ name: 'app', decisions: [{ topic: 'Cache', type: 'override', decided: 'SQLite', quote: '아니, SQLite로 해', ai_quote: 'I suggest Redis', evidence: ['src/cache.py'], moments: [c.sessions[0].moments[0].id] }] }] };
  d.projects[0].decisions.push({ ...d.projects[0].decisions[0], type: 'scope' });
  const html = renderHtml(d, c);
  const lum = (hex) => {
    const [r, g, b] = hex.slice(1).match(/../g).map((x) => {
      const v = parseInt(x, 16) / 255;
      return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
    });
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  };
  const contrast = (a, b) => { const [l1, l2] = [lum(a), lum(b)].sort((x, y) => y - x); return (l1 + 0.05) / (l2 + 0.05); };
  const parseVars = (block) => Object.fromEntries([...block.matchAll(/--(bg|panel|ink|dim|faint):(#[\da-f]{3,6})/gi)].map((m) => [m[1], m[2].length === 4 ? '#' + [...m[2].slice(1)].map((ch) => ch + ch).join('') : m[2]]));
  const light = parseVars(html.match(/:root\{([^}]+)\}/)[1]);
  const dark = parseVars(html.match(/prefers-color-scheme:dark\)\{:root\{([^}]+)\}\}/)[1]);
  for (const [name, t] of [['light', light], ['dark', dark]]) {
    assert.ok(contrast(t.ink, t.bg) >= 7, `${name} ink AAA`);
    assert.ok(contrast(t.dim, t.bg) >= 4.5, `${name} dim >= 4.5:1 on bg`);
    assert.ok(contrast(t.dim, t.panel) >= 4.5, `${name} dim >= 4.5:1 on panel`);
    assert.ok(contrast(t.faint, t.bg) >= 3.0, `${name} faint >= 3.0:1 for large headline text`);
  }
  assert.ok(html.includes('summary{grid-template-columns:1fr 18px'), 'mobile overflow guards present');
  assert.ok(html.includes('summary:focus-visible'), 'keyboard focus styles present');
  assert.ok(html.includes('padding:2px 24px 16px 268px') && html.includes('.line{display:grid;grid-template-columns:88px minmax(0,1fr)'), 'expanded details align cleanly');
});


test('output folder: never deletes or exposes files it did not write', () => {
  const proj = fs.mkdtempSync(path.join(os.tmpdir(), 'wd-own-'));
  fs.mkdirSync(path.join(proj, 'sessions'));
  fs.writeFileSync(path.join(proj, 'sessions', 'keep.txt'), 'important');
  fs.writeFileSync(path.join(proj, 'main.py'), 'print(1)');
  assert.throws(() => prepareOut(proj), /not made by you-decided/, 'a project folder is refused as output');
  assert.equal(fs.readFileSync(path.join(proj, 'sessions', 'keep.txt'), 'utf8'), 'important');
  assert.ok(!fs.existsSync(path.join(proj, '.gitignore')), 'a refused folder is left untouched');

  const fresh = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'wd-own-')), 'out');
  prepareOut(fresh);
  assert.equal(fs.readFileSync(path.join(fresh, '.gitignore'), 'utf8'), '*\n', 'any output folder ignores itself in git');
  prepareOut(fresh);

  fs.mkdirSync(path.join(fresh, 'sessions'));
  fs.writeFileSync(path.join(fresh, 'sessions', 'notes.txt'), 'mine');
  fs.writeFileSync(path.join(fresh, 'sessions', 'claude-old.json'), '{}');
  writeExtract(fresh, extract(fixture(), { agents: ['codex'] }));
  assert.ok(fs.existsSync(path.join(fresh, 'sessions', 'notes.txt')), 'only session files it wrote are replaced');
  assert.ok(!fs.existsSync(path.join(fresh, 'sessions', 'claude-old.json')), 'stale session files are cleared');

  const nested = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'wd-own-')), '.you-decided', 'all');
  prepareOut(nested);
  assert.ok(fs.existsSync(path.join(path.dirname(nested), '.gitignore')), 'inside .you-decided the ignore file sits at its root');

  const legacy = fs.mkdtempSync(path.join(os.tmpdir(), 'wd-own-'));
  fs.writeFileSync(path.join(legacy, 'index.json'), '{"sessions":[]}');
  prepareOut(legacy);
  assert.ok(fs.existsSync(path.join(legacy, '.gitignore')), 'a folder made by an older version is accepted and ignored');
});

test('privacy: common provider tokens are masked', () => {
  const tokens = {
    google: 'AIza' + 'SyD3x9QbF0kLmN2pRsT4uVwXyZ012345678',
    stripe: 'sk_live_' + 'a1'.repeat(12),
    stripeTest: 'rk_test_51Habcdefghijklmnop',
    stripeWebhook: 'whsec_1234567890abcdefghijkl',
    awsSts: 'ASIA' + 'IOSFODNN7EXAMPLE',
    npm: 'npm_abcdefghijklmnopqrstuvwxyz0123456789',
    gitlab: 'glpat-abcdefghij1234567890',
    hf: 'hf_abcdefghijklmnopqrstuvwxyz0123',
    slackHook: 'https://hooks.slack.com/services/T000/B000/XXXXXXXXXXXXXXXX',
  };
  for (const [name, t] of Object.entries(tokens)) assert.ok(!redact(`use ${t} now`).includes(t), `${name} is masked`);
  assert.equal(redact('Authorization: Bearer abc123def456ghi789jkl'), 'Authorization: Bearer [redacted]');
  assert.equal(redact('Authorization: Basic dXNlcjpwYXNz'), 'Authorization: Basic [redacted]');
  assert.equal(redact('use Basic authentication here'), 'use Basic authentication here', 'plain words with Basic stay');
  assert.equal(redact('postgres://admin:S3cretPassw0rd@db.internal:5432/app'), 'postgres://admin:[redacted]@db.internal:5432/app', 'passwords in URLs are masked, not mistaken for emails');
  assert.equal(redact('-----BEGIN RSA PRIVATE KEY-----\nMIIEow\n-----END RSA PRIVATE KEY-----'), '[redacted]');
  assert.equal(redact('run npm_config_cache=x and use the hf_hub library'), 'run npm_config_cache=x and use the hf_hub library', 'ordinary identifiers stay');
});

test('privacy: version numbers are not mistaken for IP addresses', () => {
  assert.equal(redact('upgrade node 20.11.1.0 and python 3.12.1.2'), 'upgrade node 20.11.1.0 and python 3.12.1.2');
  assert.equal(redact('connect to 10.0.0.1 now'), 'connect to [ip] now', 'a real address is still masked');
});

test('check: quotes must be long enough to mean something, and fields must have the right shape', () => {
  const c = extract(fixture(), { agents: ['claude'] });
  const id = c.sessions[0].moments[0].id;
  const one = (d) => check({ projects: [{ name: 'app', decisions: [{ topic: 't', decided: 'x', moments: [id], ...d }] }] }, c).join('\n');
  assert.match(one({ type: 'direction', quote: 'S' }), /too short/, 'one letter is not a quote');
  assert.match(one({ type: 'override', quote: 'SQLite로 해', ai_quote: 'I' }), /ai_quote is too short/);
  assert.equal(one({ type: 'direction', quote: 'SQLite로 해' }), '', 'a short phrase is fine');
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'wd-short-'));
  put(path.join(home, '.claude/projects/p1/s.jsonl'), [ai([{ type: 'text', text: 'Shall I deploy?' }]), u('no')]);
  const sc = extract(home, { agents: ['claude'] });
  assert.deepEqual(check({ projects: [{ name: 'a', decisions: [{ topic: 't', type: 'stop', decided: 'x', quote: 'no', moments: [sc.sessions[0].moments[0].id] }] }] }, sc), [], 'a short message quoted whole is fine');
  assert.match(one({ type: 'direction', quote: 'SQLite로 해', moments: id }), /"moments" must be a list/);
  assert.match(one({ type: 'direction', quote: 'SQLite로 해', evidence: 'src/cache.py' }), /"evidence" must be a list/);
  assert.match(check({ projects: [{ name: 'app', decisions: 'oops' }] }, c).join('\n'), /decisions must be a list/);
  assert.match(check({ projects: ['oops'] }, c).join('\n'), /projects\[0\] must be an object/);
});

test('line counts: rewriting a file the agent already wrote counts only the changed lines', () => {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'wd-rw-'));
  const body = Array.from({ length: 50 }, (_, i) => `line ${i}`).join('\n');
  put(path.join(home, '.claude/projects/p1/s.jsonl'), [
    u('write it'),
    ai([{ type: 'tool_use', id: 'w1', name: 'Write', input: { file_path: '/x/app/a.js', content: body } }]),
    u('change one line'),
    ai([{ type: 'tool_use', id: 'w2', name: 'Write', input: { file_path: '/x/app/a.js', content: body.replace('line 7', 'line seven') } }]),
  ]);
  const [s] = extract(home, { agents: ['claude'] }).sessions;
  assert.deepEqual(s.moments.map((m) => m.ai_lines), [50, 1]);
});

test('projects: an exact name wins over partial matches, and the name cannot escape the output folder', () => {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'wd-proj-'));
  for (const [id, cwd] of [['s1', '/x/app'], ['s2', '/x/webapp']]) {
    put(path.join(home, `.claude/projects/p/${id}.jsonl`), [{ ...u('hello there'), cwd, sessionId: id }]);
  }
  assert.deepEqual(extract(home, { project: 'app' }).sessions.map((s) => s.project), ['app']);
  assert.deepEqual(extract(home, { project: 'APP' }).sessions.map((s) => s.project), ['app'], 'case does not matter');
  assert.deepEqual(extract(home, { project: 'web' }).sessions.map((s) => s.project), ['webapp'], 'partial names still work');
  const a = parseArgs(['extract', '--project', '../../etc']);
  const rel = path.relative(path.join(a.here, '.you-decided'), a.out);
  assert.ok(!rel.startsWith('..') && !path.isAbsolute(rel), `output stays inside .you-decided: ${a.out}`);
});

function twoSessions() {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'wd-keep-'));
  const dir = path.join(home, '.claude/projects/p');
  const say = (id, day, said) => put(path.join(dir, `${id}.jsonl`), [
    { ...ai([{ type: 'text', text: 'I recommend an in-memory counter.' }]), timestamp: `${day}T10:00:00Z` },
    { ...u(said), timestamp: `${day}T10:01:00Z` },
    { ...u('and then run the tests again'), timestamp: `${day}T10:02:00Z` },
  ]);
  say('aaaaaaaa-1', '2026-11-01', 'Limit per API key, not per IP');
  say('bbbbbbbb-2', '2026-12-10', 'Use Postgres for storage please');
  const out = fs.mkdtempSync(path.join(os.tmpdir(), 'wd-keep-out-'));
  const c = extract(home);
  writeExtract(out, c);
  const m = c.sessions[0].moments[0];
  fs.writeFileSync(path.join(out, 'decisions.json'), JSON.stringify({ projects: [{ name: 'app', decisions: [
    { topic: 'limits', type: 'override', decided: 'per key', quote: m.text, ai_quote: m.before, moments: [m.id] }] }] }));
  return { home, out, m, old: path.join(dir, 'aaaaaaaa-1.jsonl') };
}

test('a decision survives when the agent deletes its old log', () => {
  const { home, out, m, old } = twoSessions();
  fs.rmSync(old);
  for (let run = 0; run < 2; run++) {
    const index = writeExtract(out, extract(home));
    assert.equal(index.sessions.length, 2);
    assert.equal(index.sessions[0].new_moments, 0, 'a kept moment is already judged');
  }
  assert.deepEqual(readExtract(out).sessions[0].moments.map((x) => x.id), [m.id], 'only the cited moment is kept');
  assert.ok(fs.existsSync(render(out, out, { png: false, raw: extract(home) }).html));
});

test('a decision survives a later run with --since, and the session is whole again without it', () => {
  const { home, out } = twoSessions();
  writeExtract(out, extract(home, { since: '2026-12-01' }));
  assert.ok(render(out, out, { png: false, raw: extract(home) }).html);
  writeExtract(out, extract(home));
  assert.deepEqual(readExtract(out).sessions.map((s) => s.moments.length), [2, 2]);
});

test('--since inside one session keeps the cited moment in time order, without duplicates', () => {
  const { home, out, m } = twoSessions();
  writeExtract(out, extract(home, { since: '2026-11-01T10:02' }));
  const [s] = readExtract(out).sessions;
  assert.equal(s.moments.length, 2);
  assert.equal(s.moments[0].id, m.id);
});

test('extract refuses a broken decisions.json instead of dropping the moments it cites', () => {
  const { home, out, old } = twoSessions();
  fs.rmSync(old);
  const before = fs.readdirSync(path.join(out, 'sessions')).sort();
  for (const bad of ['{"projects": [', '{}', 'null']) {
    fs.writeFileSync(path.join(out, 'decisions.json'), bad);
    assert.throws(() => writeExtract(out, extract(home)), /decisions\.json/);
  }
  assert.deepEqual(fs.readdirSync(path.join(out, 'sessions')).sort(), before, 'nothing was deleted');
});

test('render checks quotes against the raw log, not only the extracted copy', () => {
  const { home, out, m, old } = twoSessions();
  const file = path.join(out, 'sessions/claude-aaaaaaaa-1.json');
  const s = JSON.parse(fs.readFileSync(file, 'utf8'));
  s.moments[0].text = 'Words the user never wrote';
  fs.writeFileSync(file, JSON.stringify(s));
  const d = JSON.parse(fs.readFileSync(path.join(out, 'decisions.json'), 'utf8'));
  d.projects[0].decisions[0].quote = 'Words the user never wrote';
  fs.writeFileSync(path.join(out, 'decisions.json'), JSON.stringify(d));
  assert.throws(() => render(out, out, { png: false, raw: extract(home) }), new RegExp(`${m.id}.*raw log`));
  fs.rmSync(old);
  assert.equal(render(out, out, { png: false, raw: extract(home) }).unverified, 1, 'without its log, the saved copy is used and reported');
});

test('render finds the raw moment even when filters gave it another id', () => {
  const { home, out } = twoSessions();
  const raw = extract(home);
  raw.sessions[0].moments[0].id += '-2';
  assert.equal(render(out, out, { png: false, raw }).unverified, 0);
});

test('Claude: messages typed while the agent works, and messages that start with markup, are kept', () => {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'wd-said-'));
  const queued = (prompt, extra = {}) => ({ type: 'attachment', cwd: '/x/app', timestamp: ts, attachment: { type: 'queued_command', commandMode: 'prompt', origin: { kind: 'human' }, prompt, ...extra } });
  put(path.join(home, '.claude/projects/p/s.jsonl'), [
    ai([{ type: 'text', text: 'Rewriting every link now.' }]),
    queued('only touch the new links'),
    queued([{ type: 'text', text: 'and keep the old table' }]),
    queued('from another agent', { origin: { kind: 'peer' }, isMeta: true }),
    queued('task done', { commandMode: 'task-notification', origin: { kind: 'task-notification' } }),
    u('<div> should be a <section>'),
    u('<system-reminder>ctx</system-reminder>\nuse the smaller image'),
    u('<command-name>/model</command-name>'),
    u('<local-command-stdout>ok</local-command-stdout>'),
  ]);
  const [s] = extract(home).sessions;
  assert.deepEqual(s.moments.map((m) => m.text), ['only touch the new links', 'and keep the old table', '<div> should be a <section>', 'use the smaller image']);
  assert.equal(s.moments[0].before, 'Rewriting every link now.');
});

test('Claude: an answer to a question the agent asked is a choice, with the options before it', () => {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'wd-ask-'));
  const q = 'Which store should we use?';
  const ask = (id) => ai([{ type: 'tool_use', id, name: 'AskUserQuestion', input: { questions: [{ question: q, options: [
    { label: 'Redis (Recommended)', description: 'Shared by all replicas' }, { label: 'SQLite', description: 'One file' }] }] } }]);
  const result = (id, extra = {}, b = {}) => u([{ type: 'tool_result', tool_use_id: id, content: `Your questions have been answered: "${q}"="SQLite". You can now continue.`, ...b }], extra);
  put(path.join(home, '.claude/projects/p/s.jsonl'), [
    ask('a1'), result('a1', { toolUseResult: { answers: { [q]: 'SQLite' } } }),
    ask('a2'), result('a2'),
    ask('a3'), result('a3', {}, { is_error: true, content: 'failed' }),
  ]);
  const c = extract(home);
  const ms = c.sessions[0].moments;
  assert.deepEqual(ms.map((m) => [m.kind, m.text]), [['choice', 'SQLite'], ['choice', 'SQLite']]);
  assert.equal(ms[0].before, `${q}\n- Redis (Recommended): Shared by all replicas\n- SQLite: One file`);
  assert.deepEqual(check({ projects: [{ name: 'app', decisions: [{ topic: 'store', type: 'override', decided: 'SQLite', quote: 'SQLite', ai_quote: 'Redis (Recommended)', moments: [ms[0].id] }] }] }, c), []);
});

test('the card says where the tool lives, so a shared card leads back to it', () => {
  const c = extract(fixture());
  const { homepage } = JSON.parse(fs.readFileSync(new URL('../package.json', import.meta.url), 'utf8'));
  const shown = homepage.replace('https://', '');
  assert.equal(shown, 'github.com/keemgdeok/you-decided');
  assert.ok(renderCard({ projects: [] }, c, { share: true }).includes(`<span class="mono">${shown}</span>`));
});

test('parseArgs: no command shows the help, flags are parsed, bad input is refused', () => {
  assert.equal(parseArgs([]).cmd, 'help');
  assert.equal(parseArgs(['--help']).cmd, 'help');
  assert.equal(parseArgs(['render', '-h']).cmd, 'help');
  const e = parseArgs(['extract', '--all', '--agent', 'claude,codex']);
  assert.equal(e.all, true);
  assert.deepEqual(e.agents, ['claude', 'codex']);
  const r = parseArgs(['render', '--md', '--share', '--no-open']);
  assert.deepEqual([r.cmd, r.md, r.share, r.open], ['render', true, true, false]);
  assert.throws(() => parseArgs(['quick']), /unknown command/);
  assert.throws(() => parseArgs(['--all']), /unknown command/);
  assert.throws(() => parseArgs(['show', '--page', '0']), /positive integer/);
});

test('show lists the newest sessions first, so a short first run covers recent work', () => {
  const { out } = twoSessions();
  fs.rmSync(path.join(out, 'decisions.json'));
  const files = showNew(out).match(/sessions\/\S+/g);
  assert.deepEqual(files, ['sessions/claude-bbbbbbbb-2.json', 'sessions/claude-aaaaaaaa-1.json']);
});

test('show prints the first files a message led to and counts the rest, so pages hold conversation', () => {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'wd-files-'));
  put(path.join(home, '.claude/projects/p/s.jsonl'), [
    u('split the module in two please'),
    ai(Array.from({ length: 12 }, (_, i) => ({ type: 'tool_use', id: `w${i}`, name: 'Write', input: { file_path: `/x/app/f${i}.js`, content: 'a\n' } }))),
  ]);
  const out = fs.mkdtempSync(path.join(os.tmpdir(), 'wd-files-out-'));
  const file = writeExtract(out, extract(home)).sessions[0].file;
  const shown = showNew(out, { session: file });
  assert.match(shown, /^FILES: f0\.js, .*f9\.js \(\+2 more\)$/m);
  assert.equal(readExtract(out).sessions[0].moments[0].files.length, 12, 'the session file keeps all of them');
});

test('the card waveform labels its own rows and marks the decisions the user made', () => {
  const c = extract(fixture(), { agents: ['claude'] });
  const ms = c.sessions[0].moments;
  const dec = (topic, m) => ({ topic, type: 'direction', decided: 'x', quote: m.text, moments: [m.id] });
  const d = { lang: 'ko', projects: [{ name: 'app', decisions: [dec('A & B', ms[2]), dec('Second', ms[3])] }] };
  d.projects[0].decisions.push({ ...dec('Took', ms[1]), followed: true });
  const fig = renderCard(d, c).match(/<figure class="wave">[\s\S]*?<\/figure>/)[0];
  assert.ok(fig.includes('<span>AI</span>') && fig.includes('<span>나</span>'));
  assert.ok(!fig.includes('figcaption'), 'no sentence explains the picture');
  assert.equal(fig.split('class="d"').length - 1, 2, 'only the decisions the user made are marked on the user row');
  assert.ok(!renderCard(d, c).includes('<a '), 'the card is a picture, so it has no links');
});

test('the card leads with the same two counts as the report, not a claim', () => {
  const c = extract(fixture(), { agents: ['claude'] });
  const ms = c.sessions[0].moments;
  const dec = (topic, m) => ({ topic, type: 'direction', decided: 'x', quote: m.text, moments: [m.id] });
  const d = { lang: 'ko', projects: [{ name: 'app', decisions: [dec('A', ms[2]), dec('B', ms[3]), { ...dec('C', ms[1]), followed: true }] }] };
  for (const share of [false, true]) {
    const card = renderCard(d, c, { share });
    assert.ok(card.includes('<small>AI를 따름</small><b>1</b>') && card.includes('<small>내가 정함</small><b>2</b>'), 'both counts, also on the share card');
    assert.ok(card.includes('<div class="bar"><span style="width:33%">'), 'the bar shows the share that followed the AI');
    assert.ok(card.includes('<span>메시지 3</span>') && !card.includes('class="claim"') && !card.includes('내가 내린 결정'), 'facts in one small line, no "I made N" claim');
  }
});

test('an opened decision reads like the featured one: AI, me, outcome', () => {
  const c = extract(fixture(), { agents: ['claude'] });
  const d = { lang: 'ko', projects: [{ name: 'app', decisions: [{ topic: 'Cache', type: 'override', ai_proposed: 'Redis 제안', ai_quote: 'I suggest Redis', decided: 'SQLite', quote: 'SQLite로 해', outcome: '교체', moments: [c.sessions[0].moments[0].id] }] }] };
  const more = renderHtml(d, c).match(/<div class="more"[\s\S]*?<\/details>/)[0];
  assert.deepEqual([...more.matchAll(/<div class="line[^"]*"><span>([^<]+)/g)].map((m) => m[1]), ['AI', '나', '결과']);
  assert.ok(!more.includes('Redis 제안'), 'the exact words replace the summary of them');
});

test('a line count from Antigravity is shown as a floor', () => {
  const d = { lang: 'en', projects: [] };
  assert.match(renderHtml(d, extract(fixture(), { agents: ['antigravity'] })), />AI wrote \d+\+ lines</);
  assert.match(renderHtml(d, extract(fixture(), { agents: ['claude'] })), />AI wrote 2 lines</);
});

test('a decision is shown by its words, not by a type label or an agent name', () => {
  const c = extract(fixture(), { agents: ['claude'] });
  const m = c.sessions[0].moments[0];
  const dec = (type) => ({ topic: 't', type, decided: 'x', quote: m.text, ai_quote: m.before, moments: [m.id] });
  const d = { lang: 'ko', projects: [{ name: 'app', decisions: ['override', 'correction', 'direction'].map(dec) }] };
  for (const page of [renderHtml(d, c), renderCard(d, c), renderMarkdown(d, c)]) {
    assert.ok(/내가 정함<\/small><b>3<\/b>|내가 정함 3\*\*/.test(page));
    assert.ok(!/뒤집음|바로잡음|방향|override|correction|<input|에이전트/.test(page));
    assert.equal(page.split('Claude Code').length, 2, 'the agent is named once');
  }
});

test('no page joins its labels with middle dots', () => {
  const c = extract(fixture(), { agents: ['claude'] });
  const m = c.sessions[0].moments[0];
  const d = { lang: 'ko', projects: [{ name: 'app', decisions: [{ topic: 'Cache', type: 'override', decided: 'SQLite', quote: 'SQLite로 해', ai_quote: m.before, moments: [m.id], key: true }] }] };
  for (const page of [renderHtml(d, c), renderCard(d, c), renderMarkdown(d, c)]) assert.ok(!page.includes('·'));
  assert.match(renderCard(d, c), /<div class="foot"><span><span>Claude Code<\/span><span>인용 2개 원문 대조<\/span><\/span>/);
});

const item = (i) => ({ type: 'event_msg', timestamp: ts, payload: { type: 'item_completed', item: i } });
const says = (text) => item({ type: 'UserMessage', content: [{ type: 'text', text }] });
const goal = (text) => ({ type: 'response_item', timestamp: ts, payload: { type: 'message', role: 'user', content: [{ type: 'input_text', text: `<codex_internal_context source="user_goal">\nUser set the goal: ${JSON.stringify(text)}\nUser set goal status: "active".\n</codex_internal_context>` }] } });
const newCodex = [
  { type: 'session_meta', payload: { cwd: '/x/repos', source: 'vscode' } },
  { type: 'response_item', timestamp: ts, payload: { type: 'message', role: 'user', content: [{ type: 'input_text', text: '<environment_context>injected</environment_context>' }] } },
  item({ type: 'AgentMessage', content: [{ type: 'Text', text: 'Use one queue.' }] }),
  says('# Files mentioned by the user:\n\n## a.py\n\n## My request for Codex:\nNo, one queue per tenant.'),
  item({ type: 'FileChange', id: 'p1', status: 'completed', changes: { '/x/repos/app/a.py': { type: 'update', unified_diff: '@@ -1 +1,2 @@\n-a\n+b\n+c\n' }, '/x/repos/app/b.py': { type: 'add', content: 'one\n' }, '/x/repos/app/c.py': { type: 'delete', content: 'x\ny\n' } } }),
  { type: 'response_item', timestamp: ts, payload: { type: 'custom_tool_call', name: 'apply_patch', call_id: 'p1', input: '*** Begin Patch\n*** Update File: /x/repos/app/a.py\n+b\n+c\n*** End Patch' } },
  item({ type: 'CommandExecution', command: ['/bin/zsh', '-lc', 'git commit -m "feat: split queues"'], cwd: 'file:///x/repos/app' }),
  says('<send_user_message_question_reply>\n[{"question":"Which store?","answer":"Postgres only"}]\n</send_user_message_question_reply>'),
  { type: 'response_item', timestamp: ts, payload: { type: 'function_call', name: 'request_user_input', call_id: 'q1', arguments: JSON.stringify({ questions: [{ question: 'Who reviews?', options: [{ label: 'Me' }, { label: 'You' }] }] }) } },
  { type: 'response_item', timestamp: ts, payload: { type: 'function_call_output', call_id: 'q1', output: JSON.stringify({ answers: { who: { answers: ['Me'] } } }) } },
  goal('Tidy up the changelog'), goal('Tidy up the changelog'),
];
const codexHome = (files) => {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'wd-'));
  for (const [name, body] of Object.entries(files)) {
    const file = path.join(home, '.codex/sessions/2026/12/02', name);
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, body);
  }
  return home;
};
const lines = (events) => events.map((e) => JSON.stringify(e)).join('\n');

test('Codex: the newer log format keeps messages, answers, goals, edits and commits', () => {
  const c = extract(codexHome({ 'rollout-bbbbbbbb-1111.jsonl': lines(newCodex) }), { agents: ['codex'] });
  const [s] = c.sessions;
  assert.deepEqual(s.moments.map((m) => [m.kind, m.text]), [['prompt', 'No, one queue per tenant.'], ['choice', 'Postgres only'], ['choice', 'Me'], ['prompt', 'Tidy up the changelog']]);
  assert.equal(s.moments[0].before, 'Use one queue.');
  assert.equal(s.moments[1].before, 'Which store?');
  assert.equal(s.moments[2].before, 'Who reviews?\n- Me\n- You');
  assert.deepEqual(s.moments[0].files, ['app/a.py', 'app/b.py', 'app/c.py']);
  assert.equal(s.moments[0].ai_lines, 3, 'the same patch is not counted from the tool call too');
  assert.deepEqual(s.moments[0].commits, ['feat: split queues']);
  assert.deepEqual(c.unread, []);
});

test('Codex: edits and commits made before the format changed are kept, and counted once', () => {
  const call = (name, call_id, args) => ({ type: 'response_item', timestamp: ts, payload: { type: 'function_call', name, call_id, arguments: JSON.stringify(args) } });
  const patch = { type: 'response_item', timestamp: ts, payload: { type: 'custom_tool_call', name: 'apply_patch', call_id: 'c2', input: '*** Begin Patch\n*** Update File: /x/repos/app/a.py\n+b\n*** End Patch' } };
  const c = extract(codexHome({ 'rollout-bbbbbbbb-4444.jsonl': lines([
    { type: 'session_meta', payload: { cwd: '/x/repos' } }, says('Go'),
    call('exec_command', 'c1', { cmd: 'git commit -m "old"', workdir: '/x/repos/app' }),
    patch, item({ type: 'FileChange', id: 'c2', status: 'completed', changes: { '/x/repos/app/a.py': { type: 'update', unified_diff: '+b\n' } } }),
    item({ type: 'CommandExecution', id: 'exec-1', command: ['zsh', '-lc', 'git commit -m "new"'], cwd: 'file:///x/repos/app' }),
  ]) }), { agents: ['codex'] });
  assert.deepEqual(c.sessions[0].moments[0].commits, ['old', 'new']);
  assert.equal(c.sessions[0].moments[0].ai_lines, 1);
});

test('Codex: a subagent talking to itself is not the user', () => {
  const sub = [{ type: 'session_meta', payload: { cwd: '/x/repos', source: { subagent: { other: 'guardian' } } } }, ...newCodex.slice(1)];
  const c = extract(codexHome({ 'rollout-bbbbbbbb-2222.jsonl': lines(sub) }), { agents: ['codex'] });
  assert.deepEqual([c.sessions, c.unread], [[], []]);
});

test('Codex: compressed logs are read, and a session kept in both forms counts once', { skip: !zlib.zstdCompressSync && 'needs Node 22.15' }, () => {
  const name = 'rollout-bbbbbbbb-3333.jsonl';
  const c = extract(codexHome({ [name]: lines(newCodex.slice(0, 5)), [`${name}.zst`]: zlib.zstdCompressSync(lines(newCodex)) }), { agents: ['codex'] });
  assert.equal(c.sessions.length, 1);
  assert.equal(c.sessions[0].moments.length, 4, 'the fuller copy wins');
});

test('logs that cannot be read are reported, never skipped in silence', () => {
  const strange = [{ type: 'session_meta', payload: { cwd: '/x/repos' } }, { type: 'response_item', timestamp: ts, payload: { type: 'message', role: 'assistant', content: [{ type: 'output_text', text: 'hi' }] } }];
  const home = codexHome({ 'rollout-cccccccc-1111.jsonl.zst': 'not zstd', 'rollout-cccccccc-2222.jsonl': lines(strange), 'rollout-cccccccc-3333.jsonl': lines(newCodex) });
  assert.deepEqual(extract(home, { agents: ['codex'] }).unread.map((f) => path.basename(f)), ['rollout-cccccccc-1111.jsonl.zst', 'rollout-cccccccc-2222.jsonl']);
  const cli = path.join(path.dirname(fileURLToPath(import.meta.url)), 'you-decided.mjs');
  const out = execFileSync(process.execPath, [cli, 'extract', '--all', '--home', home, '--out', path.join(home, 'out')], { encoding: 'utf8' });
  assert.match(out, /warning: 2 log files could not be read/);
});

test('redaction keeps type names and plain status words after token, key or password (#14)', () => {
  for (const s of ['token: string', 'key: number', 'apiKey: Optional[str]', 'the token is expired', 'password is wrong', 'the key is missing'])
    assert.equal(redact(s), s, `${s} stays`);
  assert.equal(redact('my password is opensesame'), 'my password is [redacted]', 'a real password in plain words is still hidden');
  assert.equal(redact('api_key=sk_live_abcdef123456'), 'api_key=[redacted]');
});

test('a short last reply keeps the recommendation the agent made earlier in the same turn (#15)', () => {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'wd-turn-'));
  const advice = 'I recommend keeping one image size per page, because the cache cannot share entries across two sizes. Serving both from one page would need our own cache key.';
  put(path.join(home, '.claude/projects/p1/s1.jsonl'), [
    ai([{ type: 'text', text: 'Looking at the image code.' }]),
    u([{ type: 'tool_result', tool_use_id: 'r0', content: 'ok' }]),
    ai([{ type: 'text', text: advice }, { type: 'tool_use', id: 'r1', name: 'Bash', input: { command: 'npm test' } }]),
    u([{ type: 'tool_result', tool_use_id: 'r1', content: 'ok' }]),
    ai([{ type: 'text', text: 'Done.' }]),
    u('ok, go with that'),
    u('and keep the old name'),
    ai([{ type: 'text', text: 'Renamed. Anything else?' }]),
    u('no'),
  ]);
  const [m1, m2, m3] = extract(home, { agents: ['claude'] }).sessions[0].moments;
  assert.ok(m1.before.includes(advice) && m1.before.endsWith('Done.'), 'the advice and the closing line are both kept');
  assert.ok(m2.before.includes(advice), 'a second prompt in a row sees the same turn');
  assert.equal(m3.before, 'Renamed. Anything else?', 'a new turn starts fresh');
});

test('long featured quotes are clamped so the card keeps its waveform and footer (#16)', () => {
  const c = extract(fixture(), { agents: ['claude'] });
  const m = c.sessions[0].moments[0];
  const d = { lang: 'en', projects: [{ name: 'app', decisions: [{ topic: 't', type: 'override', decided: 'x', quote: m.text, ai_quote: m.before, outcome: 'y'.repeat(600), moments: [m.id] }] }] };
  const card = renderCard(d, c);
  for (const row of ['ai', 'me', 'out']) assert.match(card, new RegExp(`\\.vl\\.${row} \\.v\\{[^}]*-webkit-line-clamp:\\d`), `${row} is clamped`);
});

test('render reads only the sessions it was given (#17)', () => {
  const home = fixture();
  const all = extract(home);
  const only = new Set(all.sessions.filter((s) => s.agent === 'claude').map((s) => `${s.agent}:${s.session}`));
  const some = extract(home, { only });
  assert.deepEqual(some.sessions.map((s) => s.agent), ['claude'], 'codex and antigravity logs are skipped');
  assert.deepEqual(some.sessions[0].moments, all.sessions.find((s) => s.agent === 'claude').moments);
});

test('the card waveform has no link code, and --home shortens paths under it (#18)', async () => {
  const c = extract(fixture(), { agents: ['claude'] });
  const m = c.sessions[0].moments[0];
  const card = renderCard({ lang: 'en', projects: [{ name: 'app', decisions: [{ topic: 't', type: 'override', decided: 'x', quote: m.text, moments: [m.id] }] }] }, c);
  assert.ok(!card.includes('.wave a') && !card.includes('class="hit"') && card.includes('role="img"'));
  const { setHome } = await import('./lib/text.mjs');
  setHome('/home/someone');
  try { assert.equal(redact('see /home/someone/app/x.js'), 'see ~/app/x.js'); } finally { setHome(os.homedir()); }
  assert.equal(redact(`see ${os.homedir()}/x`), 'see ~/x');
});

test('show folds code in the agent text, says when it repeats, and keeps each page small enough to read in one go (#20)', () => {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'wd-show-'));
  const code = '```js\n' + Array.from({ length: 30 }, (_, i) => `const v${i} = ${i};`).join('\n') + '\n```';
  const rows = [ai([{ type: 'text', text: `I recommend option B.\n\n${code}\n\nShall I go ahead?` }]), u('yes, B'), u('and keep the old name')];
  for (let i = 0; i < 60; i++) rows.push(ai([{ type: 'text', text: `Step ${i}: ` + '설명 '.repeat(150) }]), u(`next ${i}`));
  put(path.join(home, '.claude/projects/p/s.jsonl'), rows);
  const out = fs.mkdtempSync(path.join(os.tmpdir(), 'wd-show-out-'));
  const file = writeExtract(out, extract(home)).sessions[0].file;
  const first = showNew(out, { session: file });
  assert.match(first, /BEFORE: I recommend option B\.\n\n\[code, 32 lines\]\n\nShall I go ahead\?/, 'a code block is folded to its size');
  assert.match(first, /USER: and keep the old name\nBEFORE: \(same as above\)/, 'a repeated BEFORE is not printed twice');
  assert.ok(readExtract(out).sessions[0].moments[0].before.includes('const v29 = 29;'), 'the saved moment keeps the code for the quote check');
  for (let p = 1; ; p++) {
    const page = showNew(out, { session: file, page: p });
    assert.ok(Buffer.byteLength(page) <= 21000, `page ${p} is ${Buffer.byteLength(page)} bytes`);
    if (!page.includes('(more: ')) { assert.ok(p > 1, 'the session spans several pages'); break; }
  }
});

test('the card shows a translated quote in the report language, without quote marks', () => {
  const c = extract(fixture(), { agents: ['claude'] });
  const m = c.sessions[0].moments[0];
  const f = { topic: 't', type: 'override', decided: 'x', quote: '아니, SQLite로 해', ai_quote: 'I suggest Redis', moments: [m.id] };
  const card = (extra) => renderCard({ lang: 'en', projects: [{ name: 'app', decisions: [{ ...f, ...extra }] }] }, c);
  assert.ok(card({}).includes('“아니, SQLite로 해”'), 'without a translation the exact words stay');
  const en = card({ quote_translation: 'No, use SQLite.', ai_quote_translation: 'Redis, I suggest' });
  assert.ok(en.includes('>No, use SQLite</span>') && en.includes('>Redis, I suggest</span>') && !en.includes('SQLite로'));
});

test('markdown tables: a backslash before a pipe cannot open a new column', () => {
  const c = extract(fixture(), { agents: ['claude'] });
  const d = { lang: 'en', projects: [{ name: 'app', decisions: [{ topic: 'a\\|b', type: 'direction', decided: 'x', moments: [c.sessions[0].moments[0].id] }] }] };
  assert.ok(renderMarkdown(d, c).includes('| a\\\\\\|b |'));
});

test('long runs of one character do not slow the text helpers down', () => {
  const n = 50000;
  const quick = (name, f) => {
    const t = performance.now();
    f();
    assert.ok(performance.now() - t < 1000, `${name} took ${Math.round(performance.now() - t)} ms`);
  };
  const c = extract(fixture(), { agents: ['claude'] });
  const d = { lang: 'en', projects: [{ name: 'app', decisions: [{ topic: `a${' '.repeat(n)}b`, type: 'direction', decided: 'x', moments: [c.sessions[0].moments[0].id] }] }] };
  quick('shellEffects', () => shellEffects(`cat <<EOF\n${'\n'.repeat(n)}x`, '/p'));
  quick('safeSlug', () => safeSlug(`a${'_'.repeat(n)}b`));
  quick('renderMarkdown', () => renderMarkdown(d, c));
  assert.equal(safeSlug('__a__b__'), 'a__b');
  assert.equal(safeSlug('___'), 'session');
});
