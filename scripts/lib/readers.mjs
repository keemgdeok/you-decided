import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';
import { HOME, redact, clip, clipEnds, textOf } from './text.mjs';

// Logs that exist but could not be read; extract reports them so a missing session is never silent.
const unread = new Set();
export function* jsonl(file) {
  let text;
  try {
    const raw = fs.readFileSync(file);
    text = (file.endsWith('.zst') ? zlib.zstdDecompressSync(raw) : raw).toString('utf8');
  } catch (e) { if (e.code !== 'ENOENT') unread.add(file); return; }
  for (const line of text.split('\n')) {
    if (!line.trim()) continue;
    try { yield JSON.parse(line); } catch {}
  }
}
export const ls = (dir) => { try { return fs.readdirSync(dir, { withFileTypes: true }); } catch { return []; } };

const gitRoots = new Map();
export function gitRoot(p) {
  for (let d = p; d && d !== path.dirname(d) && d !== HOME; d = path.dirname(d)) {
    if (gitRoots.has(d)) return gitRoots.get(d);
    if (fs.existsSync(path.join(d, '.git'))) { gitRoots.set(d, d); return d; }
  }
  return null;
}
const MANIFESTS = ['package.json', 'pyproject.toml', 'setup.py', 'go.mod', 'Cargo.toml', 'pom.xml', 'build.gradle', 'Gemfile', 'composer.json', 'SKILL.md'];
const SOURCE_DIRS = new Set(['src', 'lib', 'app', 'apps', 'docs', 'doc', 'test', 'tests', 'scripts', 'bin', 'config', 'assets', 'public', 'packages', 'internal', 'cmd', 'pkg', 'db', 'migrations', '.github']);
function projectOf(cwd, paths, files) {
  const relOf = (f) => (cwd && f.startsWith(cwd + path.sep) ? path.relative(cwd, f) : '');
  const rels = paths.map(relOf);
  const inside = (cwd && MANIFESTS.some((m) => fs.existsSync(path.join(cwd, m))))
    || files.map(relOf).some((r) => r && (!r.includes(path.sep) || SOURCE_DIRS.has(r.split(path.sep)[0])));
  const votes = {};
  paths.forEach((f, i) => {
    const seg = rels[i].includes(path.sep) ? rels[i].split(path.sep)[0] : '';
    const r = gitRoot(f) ?? (!inside && seg && !seg.startsWith('[') ? path.join(cwd, seg) : null);
    if (r) votes[r] = (votes[r] ?? 0) + 1;
  });
  const top = Object.entries(votes).sort((a, b) => b[1] - a[1])[0]?.[0] ?? (cwd && gitRoot(cwd));
  return top ? path.basename(top) : cwd ? path.basename(cwd) : '(no project)';
}

function newSession(agent, id) {
  return { agent, session: id, cwd: '', project: '', started: '', moments: [], _abs: [], _files: [], _full: new Map() };
}
function addMoment(s, ts, kind, text, before) {
  s.started ||= ts;
  const base = `${s.agent[0]}${String(s.session).slice(0, 8)}-${String(ts ?? '').replace(/\D/g, '').slice(4, 14) || s.moments.length + 1}`;
  let id = base;
  for (let k = 2; s.moments.some((m) => m.id === id); k++) id = `${base}-${k}`;
  s.moments.push({ id, ts, kind, text: clip(text, 2000), before: clipEnds(before, 400, 800), files: [], commits: [], ai_chars: 0, ai_lines: 0 });
}
const toLines = (t) => (t ? String(t).replace(/\n$/, '').split('\n') : []);
const lineCount = (t) => toLines(t).length;
export function changedLines(oldText, newText) {
  const next = toLines(newText);
  if (!next.length) return 0;
  const prev = toLines(oldText);
  if (!prev.length) return next.length;
  let start = 0;
  while (start < prev.length && start < next.length && prev[start] === next[start]) start++;
  let endP = prev.length - 1, endN = next.length - 1;
  while (endP >= start && endN >= start && prev[endP] === next[endN]) { endP--; endN--; }
  const a = prev.slice(start, endP + 1);
  const b = next.slice(start, endN + 1);
  if (!b.length) return 0;
  if (!a.length || a.length * b.length > 40000) return b.length;
  const dp = new Uint32Array(b.length + 1);
  for (let i = 0; i < a.length; i++) {
    let diag = 0;
    for (let j = 0; j < b.length; j++) {
      const top = dp[j + 1];
      dp[j + 1] = a[i] === b[j] ? diag + 1 : Math.max(dp[j + 1], dp[j]);
      diag = top;
    }
  }
  return b.length - dp[b.length];
}
function wrote(s, text, code = '', lines = null) {
  const m = s.moments.at(-1);
  if (!m) return;
  m.ai_chars += String(text ?? '').length + String(code ?? '').length;
  m.ai_lines += lines ?? lineCount(code);
}
// A whole-file write counts only the lines that differ from the last version the agent wrote in this session.
function wroteFile(s, file, content) {
  const prev = file ? s._full.get(file) : undefined;
  wrote(s, '', content, prev == null ? null : changedLines(prev, content));
  if (file) s._full.set(file, content);
}
const hint = (s, p) => { if (typeof p === 'string' && path.isAbsolute(p) && !p.includes(`${path.sep}.gemini${path.sep}`)) s._abs.push(p); };
function touch(s, file, guessed = false) {
  const m = s.moments.at(-1);
  if (!m || !file) return;
  if (!guessed) { hint(s, file); s._files.push(file); }
  const rel = s.cwd && file.startsWith(s.cwd + path.sep) ? path.relative(s.cwd, file) : redact(file);
  if (!m.files.includes(rel)) m.files.push(rel);
}
const COMMIT = /(?:^|&&|\|\||;|\n)\s*(?:\w+=\S+\s+)*git\s+(?:-C\s+\S+\s+)?commit\b/;
const HEREDOC = /<<-?\s*(['"]?)(\w+)\1([^\n]*)\n[\s\S]*?\n\s*\2(?=\s|$)/g;
const unquote = (x) => x.replace(/^(['"])(.*)\1$/, '$2');

export function shellEffects(cmd, base) {
  const commits = [], files = [];
  const shell = cmd.replace(HEREDOC, '<<heredoc$3');
  if (COMMIT.test(shell)) {
    const msg = cmd.match(/-m\s+"\$\(cat\s+<<-?\s*['"]?\w+['"]?\n\s*([^\n]+)/) ?? cmd.match(/-m\s+(?:"([^"]+)"|'([^']+)')/);
    commits.push(msg ? (msg[1] ?? msg[2]) : 'git commit');
  }
  const add = (dir, f) => { f = unquote(f); if (/^[\w.~/@+-]+$/.test(f) && /[A-Za-z]/.test(f) && !f.startsWith('/dev/')) files.push(path.resolve(dir, f.replace(/^~(?=\/)/, HOME))); };
  let dir = base;
  for (const seg of shell.split(/&&|\|\||;|\n/)) {
    const bare = seg.replace(/'[^']*'|"[^"]*"/g, (q) => (q.length === 2 || /^['"][^\s'"]+['"]$/.test(q) ? q : '§'));
    const words = bare.trim().split(/\s+/).filter(Boolean);
    if (words[0] === 'cd' && words[1]) { const d = unquote(words[1]); if (!/[$`]/.test(d)) dir = path.resolve(dir, d.replace(/^~(?=\/|$)/, HOME)); continue; }
    for (const m of bare.matchAll(/(?:^|[\s(])(?:\d?>>?|tee(?:\s+-a)?)\s*([^\s;&|<>()]+)/g)) add(dir, m[1]);
    const i = words.findIndex((w) => w === 'sed');
    if (i >= 0 && words.slice(i).some((w) => /^-i/.test(w))) {
      const args = words.slice(i + 1).filter((w) => !w.startsWith('-') && w !== "''");
      args.slice(1).filter((w) => /[./]/.test(w)).forEach((w) => add(dir, w));
    }
    const mv = words.findIndex((w) => w === 'mv' || w === 'cp');
    if (mv >= 0 && words.length - mv > 2) add(dir, words.at(-1));
  }
  const vars = Object.fromEntries([...cmd.matchAll(/\b(\w+)\s*=\s*(['"])([^'"\n]+)\2/g)].map((m) => [m[1], m[3]]));
  for (const m of cmd.matchAll(/(?:open\(|writeFileSync\()\s*(?:(['"])([^'"\n]+)\1|(\w+))\s*(,\s*['"]([wa])|,)/g)) {
    if (m[0].startsWith('open(') && !m[5]) continue;
    const f = m[2] ?? vars[m[3]];
    if (f && /[./]/.test(f)) add(dir, f);
  }
  return { commits, files: [...new Set(files)] };
}
function shell(s, cmd, base) {
  const m = s.moments.at(-1);
  if (!m || !cmd) return;
  const { commits, files } = shellEffects(cmd, base || s.cwd || HOME);
  for (const c of commits) m.commits.push(clip(c, 120));
  for (const f of files) touch(s, f, true);
}
function finish(s) {
  s.project = projectOf(s.cwd, s._abs, s._files);
  Object.defineProperty(s, 'paths', { value: [s.cwd, ...s._abs].filter(Boolean) });
  s.cwd = redact(s.cwd);
  delete s._abs;
  delete s._files;
  delete s._full;
  return s;
}

// Text the agent app injects comes in tags like <command-name>; a message that opens with plain HTML is the user's.
const spoken = (t) => {
  t = String(t ?? '').replace(/<system-reminder>[\s\S]*?<\/system-reminder>/g, '').replace(/<pasted_content\b[^>]*>[\s\S]*?<\/pasted_content[^>]*>/g, '[pasted]').trim();
  return /^<[a-z]+[-_][\w-]*[\s>]/i.test(t) ? '' : t;
};

const isHuman = (e) => !e.isMeta && (!e.origin?.kind || e.origin.kind === 'human');
const asked = (questions) => questions.map((q) => [q?.question, ...(q?.options ?? []).map((o) => `- ${o?.label}${o?.description ? `: ${o.description}` : ''}`)].join('\n')).join('\n\n');
const answersIn = (t) => [...t.matchAll(/"[^"]*"="([^"]*)"/g)].map((m) => m[1]);

export function readClaude(home, only) {
  const out = [];
  const root = path.join(home, '.claude', 'projects');
  for (const p of ls(root).filter((d) => d.isDirectory())) {
    for (const f of ls(path.join(root, p.name)).filter((d) => d.name.endsWith('.jsonl'))) {
      const s = newSession('claude', f.name.replace(/\.jsonl$/, ''));
      if (only && !only.has(`claude:${s.session}`)) continue;
      // The agent's text since the user last spoke. A short closing line like "Done." keeps the advice before it.
      let turn = [], spoke = false;
      const lastText = () => { let out = ''; for (let i = turn.length - 1; i >= 0 && out.length < 400; i--) out = out ? `${turn[i]}\n\n${out}` : turn[i]; return out; };
      const say = (ts, kind, text) => { addMoment(s, ts, kind, text, lastText()); spoke = true; };
      const tools = {}, questions = {};
      for (const e of jsonl(path.join(root, p.name, f.name))) {
        if (e.isSidechain) continue;
        if (e.cwd) s.cwd ||= e.cwd;
        const c = e.message?.content;
        const a = e.attachment;
        if (e.type === 'attachment' && a?.type === 'queued_command' && a.commandMode === 'prompt' && isHuman(a)) {
          const said = spoken(textOf(a.prompt));
          if (said) say(e.timestamp, 'prompt', said);
          continue;
        }
        if (e.type === 'assistant' && Array.isArray(c)) {
          for (const b of c) {
            if (b.type === 'text' && b.text?.trim()) { if (spoke) { turn = []; spoke = false; } turn.push(b.text); wrote(s, b.text); }
            if (b.type !== 'tool_use') continue;
            const i = b.input ?? {};
            if (b.name === 'Edit') {
              wrote(s, '', i.new_string ?? '', changedLines(i.old_string, i.new_string));
            } else if (b.name === 'MultiEdit' && Array.isArray(i.edits)) {
              const code = i.edits.map((x) => x?.new_string).filter((x) => typeof x === 'string').join('\n');
              const lines = i.edits.reduce((n, x) => n + changedLines(x?.old_string, x?.new_string), 0);
              wrote(s, '', code, lines);
            } else if (b.name === 'Write' && typeof i.content === 'string') {
              wroteFile(s, i.file_path, i.content);
            } else {
              const code = [i.new_string, i.content, i.new_source].filter((x) => typeof x === 'string').join('\n');
              if (code) wrote(s, '', code);
            }
            tools[b.id] = `${b.name}: ${i.description ?? i.command ?? i.file_path ?? i.url ?? ''}`;
            if (b.name === 'AskUserQuestion' && Array.isArray(i.questions)) questions[b.id] = asked(i.questions);
            if (/^(Edit|Write|MultiEdit|NotebookEdit)$/.test(b.name)) touch(s, i.file_path ?? i.notebook_path);
            if (b.name === 'Bash' && i.command) shell(s, i.command, e.cwd);
          }
          continue;
        }
        if (e.type !== 'user') continue;
        const human = !e.isCompactSummary && isHuman(e);
        if (Array.isArray(c) && human && !c.some((b) => b.type === 'tool_result')) {
          const said = c.filter((b) => b.type === 'text').map((b) => spoken(b.text)).filter((t) => t && !/^\[Request interrupted/.test(t)).join('\n');
          if (said) { say(e.timestamp, 'prompt', said); continue; }
        }
        if (Array.isArray(c)) {
          for (const b of c) {
            const t = b.type === 'tool_result' ? textOf(b.content) : b.type === 'text' ? b.text ?? '' : '';
            if (b.is_error && /^The user doesn't want to proceed with this tool use/.test(t)) {
              const why = t.match(/the user said:\s*([\s\S]*)/i)?.[1] ?? '';
              addMoment(s, e.timestamp, 'reject', why, `Rejected → ${tools[b.tool_use_id] ?? 'tool call'}`);
            } else if (!b.is_error && questions[b.tool_use_id]) {
              const said = Object.values(e.toolUseResult?.answers ?? answersIn(t)).join('\n');
              if (said) addMoment(s, e.timestamp, 'choice', said, questions[b.tool_use_id]);
            } else if (/^\[Request interrupted by user/.test(t) && s.moments.at(-1)?.kind !== 'reject') say(e.timestamp, 'interrupt', '');
          }
          continue;
        }
        if (typeof c !== 'string' || !human) continue;
        if (/^\[Request interrupted by user/.test(c)) say(e.timestamp, 'interrupt', '');
        else if (spoken(c)) say(e.timestamp, 'prompt', spoken(c));
      }
      if (s.moments.length) out.push(finish(s));
    }
  }
  return out;
}

const codexLog = /\.jsonl(\.zst)?$/;
const codexRequest = (m) => spoken(m.split(/^## My request(?: for Codex)?:\s*$/m).at(-1));
const inTag = (text, tag) => text.match(new RegExp(`^\\s*<${tag}[^>]*>\\s*([\\s\\S]*?)\\s*</${tag}>`))?.[1];
const parsed = (text) => { try { return JSON.parse(text); } catch { return null; } };
export function readCodex(home, only) {
  const sessions = new Map();
  for (const sub of ['sessions', 'archived_sessions']) {
    const root = path.join(home, '.codex', sub);
    let all = [];
    try { all = fs.readdirSync(root, { recursive: true }); } catch { continue; }
    for (const f of all.map(String).filter((x) => codexLog.test(x)).sort()) {
      const file = path.join(root, f);
      const s = newSession('codex', path.basename(f).replace(codexLog, '').slice(-36));
      if (only && !only.has(`codex:${s.session}`)) continue;
      const events = [...jsonl(file)];
      if (events.find((e) => e.type === 'session_meta')?.payload?.source?.subagent) continue;
      // Newer logs repeat a tool call as an item with the same id. Take each once: the call, or the item when there is no such call.
      const items = new Set(events.filter((e) => e.payload?.type === 'item_completed').map((e) => e.payload.item?.id));
      const calls = new Set(events.filter((e) => e.type === 'response_item' && /^(exec_command|shell|shell_command)$/.test(e.payload?.name)).map((e) => e.payload.call_id));
      let lastText = '', replied = false;
      const questions = {}, goals = new Set();
      const heard = (ts, text) => {
        const replies = parsed(inTag(text, 'send_user_message_question_reply') ?? '');
        if (Array.isArray(replies)) addMoment(s, ts, 'choice', replies.map((r) => r?.answer).filter(Boolean).join('\n'), replies.map((r) => r?.question).join('\n\n'));
        else if (codexRequest(text)) addMoment(s, ts, 'prompt', codexRequest(text), lastText);
      };
      const spoke = (text) => { if (text) { lastText = text; wrote(s, text); } };
      for (const e of events) {
        const p = e.payload ?? {};
        if ((e.type === 'session_meta' || e.type === 'turn_context') && p.cwd) { s.cwd ||= p.cwd; continue; }
        if (e.type === 'event_msg' && p.type === 'agent_message' && p.message) spoke(p.message);
        else if (e.type === 'event_msg' && p.type === 'user_message' && p.message) heard(e.timestamp, p.message);
        else if (e.type === 'event_msg' && p.type === 'turn_aborted' && p.reason === 'interrupted') addMoment(s, e.timestamp, 'interrupt', '', lastText);
        else if (e.type === 'event_msg' && p.type === 'item_completed') {
          const i = p.item ?? {};
          if (i.type === 'AgentMessage') spoke(textOf(i.content));
          else if (i.type === 'UserMessage') heard(e.timestamp, textOf(i.content));
          else if (i.type === 'FileChange' && i.status === 'completed') {
            for (const [changed, c] of Object.entries(i.changes ?? {})) {
              if (c?.type === 'add') wrote(s, '', c.content ?? '');
              else if (c?.unified_diff) wrote(s, '', c.unified_diff.split('\n').filter((l) => l.startsWith('+')).map((l) => l.slice(1)).join('\n'));
              touch(s, changed);
            }
          } else if (i.type === 'CommandExecution' && !calls.has(i.id)) {
            const cwd = String(i.cwd ?? '').startsWith('file://') ? fileURLToPath(i.cwd) : i.cwd;
            hint(s, cwd);
            shell(s, [i.command].flat().at(-1), cwd);
          }
        } else if (e.type === 'response_item' && p.type === 'message') {
          replied ||= p.role === 'assistant';
          // The app logs a /goal as "User set the goal", and again when only its status changes.
          const goal = p.role === 'user' && parsed(inTag(textOf(p.content), 'codex_internal_context')?.match(/^User set the goal: (".*")$/m)?.[1] ?? '');
          if (goal && !goals.has(goal)) { goals.add(goal); heard(e.timestamp, goal); }
        } else if (e.type === 'response_item' && p.type === 'function_call_output' && questions[p.call_id]) {
          const said = Object.values(parsed(textOf(p.output))?.answers ?? {}).flatMap((x) => x?.answers ?? []).join('\n');
          if (said) addMoment(s, e.timestamp, 'choice', said, questions[p.call_id]);
        } else if (e.type === 'response_item' && /call$/.test(p.type ?? '')) {
          const raw = String(p.arguments ?? p.input ?? '');
          const a = parsed(raw) ?? raw;
          if (p.name === 'request_user_input' && Array.isArray(a?.questions)) questions[p.call_id] = asked(a.questions);
          if (a?.workdir) hint(s, a.workdir);
          if (!items.has(p.call_id) && p.name !== 'exec') {
            const body = typeof a === 'string' ? a : [a?.cmd, a?.command, a?.input].flat().filter((x) => typeof x === 'string').join('\n');
            if (body.includes('*** Begin Patch')) wrote(s, '', body.split('\n').filter((l) => /^\+(?!\+\+)/.test(l)).map((l) => l.slice(1)).join('\n'));
            for (const m of raw.matchAll(/^\*\*\* (?:Add|Update|Delete) File: (.+)$/gm)) touch(s, path.resolve(a?.workdir || s.cwd || '/', m[1].trim()));
          }
          if (typeof a !== 'string') shell(s, [a?.cmd, a?.command].flat().filter((x) => typeof x === 'string').join('\n'), a?.workdir);
        }
      }
      if (replied && !s.moments.length) unread.add(file);
      // Codex can keep a session both plain and compressed.
      const other = sessions.get(s.session);
      if (s.moments.length > (other?.moments.length ?? 0)) sessions.set(s.session, finish(s));
      if (sessions.has(s.session)) unread.delete(file);
    }
  }
  return [...sessions.values()];
}

export function readAntigravity(home, only) {
  const out = [];
  const gem = path.join(home, '.gemini');
  for (const app of ls(gem).filter((d) => d.isDirectory() && /^antigravity(-cli|-ide)?$/.test(d.name))) {
    const brain = path.join(gem, app.name, 'brain');
    for (const b of ls(brain).filter((d) => d.isDirectory())) {
      const s = newSession('antigravity', b.name);
      if (only && !only.has(`antigravity:${s.session}`)) continue;
      let lastText = '';
      for (const e of jsonl(path.join(brain, b.name, '.system_generated', 'logs', 'transcript.jsonl'))) {
        if (e.type === 'USER_INPUT' && e.source === 'USER_EXPLICIT' && typeof e.content === 'string') {
          addMoment(s, e.created_at, 'prompt', e.content.match(/<USER_REQUEST>([\s\S]*?)(<\/USER_REQUEST>|$)/)?.[1] ?? e.content, lastText);
        } else if (e.status === 'CANCELED') addMoment(s, e.created_at, 'interrupt', '', lastText);
        if (e.type === 'PLANNER_RESPONSE' && typeof e.content === 'string' && e.content.trim()) { lastText = e.content; wrote(s, e.content); }
        for (const c of e.tool_calls ?? []) {
          let a = c.args;
          if (typeof a === 'string') try { a = JSON.parse(a); } catch { continue; }
          const unq = (x) => { const t = String(x ?? ''); return !t.startsWith('"') ? t
            : t.slice(1).replace(/"$/, '').replace(/\\(["\\/bfnrt])/g, (m, ch) => ({ n: '\n', t: '\t', r: '\r', b: '\b', f: '\f' })[ch] ?? ch); };
          for (const k of ['Cwd', 'DirectoryPath', 'AbsolutePath', 'Path', 'SearchPath']) hint(s, unq(a?.[k]));
          if (path.isAbsolute(unq(a?.Cwd)) && unq(a?.Cwd) !== HOME) s.cwd ||= unq(a.Cwd);
          if (/edit|write|create|replace/i.test(c.name ?? '')) {
            let edits = Array.isArray(a?.Edits) ? a.Edits : [];
            if (!edits.length && typeof a?.Edits === 'string') {
              try {
                let parsed = JSON.parse(a.Edits);
                if (typeof parsed === 'string') parsed = JSON.parse(parsed);
                if (Array.isArray(parsed)) edits = parsed;
              } catch {}
            }
            if (edits.length) {
              const code = edits.map((x) => unq(x?.Replacement ?? x?.ReplacementContent ?? '')).filter(Boolean).join('\n');
              const lines = edits.reduce((n, x) => n + changedLines(unq(x?.Target ?? x?.TargetContent ?? ''), unq(x?.Replacement ?? x?.ReplacementContent ?? '')), 0);
              wrote(s, '', code, lines);
            } else if (a?.Replacement || a?.ReplacementContent) {
              const oldText = unq(a?.Target ?? a?.TargetContent ?? '');
              const newText = unq(a?.Replacement ?? a?.ReplacementContent ?? '');
              wrote(s, '', newText, changedLines(oldText, newText));
            } else {
              const code = ['Content', 'CodeContent'].map((k) => a?.[k]).filter(Boolean).map(unq).join('\n');
              if (code) wroteFile(s, unq(a?.TargetFile ?? a?.Path), code);
            }
          }
          const v = unq(a?.TargetFile ?? (/edit|write|create|replace/i.test(c.name ?? '') ? a?.Path : ''));
          if (path.isAbsolute(v)) touch(s, v);
          if (a?.CommandLine) shell(s, unq(a.CommandLine), unq(a?.Cwd) || undefined);
        }
      }
      if (s.moments.length) out.push(finish(s));
    }
  }
  return out;
}

export const READERS = { claude: readClaude, codex: readCodex, antigravity: readAntigravity };

export function extract(home, { agents = Object.keys(READERS), project, since, within, only } = {}) {
  unread.clear();
  let sessions = agents.flatMap((a) => READERS[a](home, only));
  if (within) sessions = sessions.filter((s) => s.paths.some((p) => p === within || p.startsWith(within + path.sep)));
  if (since) sessions = sessions.map((s) => ({ ...s, moments: s.moments.filter((m) => m.ts >= since) })).filter((s) => s.moments.length);
  if (project) {
    const want = project.toLowerCase();
    const exact = sessions.filter((s) => s.project.toLowerCase() === want);
    sessions = exact.length ? exact : sessions.filter((s) => s.project.toLowerCase().includes(want) || s.cwd.toLowerCase().includes(want));
  }
  sessions.sort((a, b) => a.started.localeCompare(b.started));
  const seenIds = new Set();
  for (const s of sessions) {
    for (const m of s.moments) {
      if (seenIds.has(m.id)) {
        const base = m.id;
        let k = 2;
        while (seenIds.has(`${base}-${k}`)) k++;
        m.id = `${base}-${k}`;
      }
      seenIds.add(m.id);
    }
  }
  return { generated: new Date().toISOString(), sessions, unread: [...unread] };
}
