import { esc, norm } from './text.mjs';
import { AGENT_NAMES, LABELS } from './labels.mjs';

const REPO = 'github.com/keemgdeok/you-decided';
const tidy = (t) => String(t ?? '').trim().replace(/\s*[.。]$/, '');

const STRONG = ['override', 'correction', 'stop', 'rejection'];
const TALLY_ORDER = ['override', 'correction', 'challenge', 'stop', 'rejection', 'scope', 'direction', 'approval'];

function summarize(decisions, candidates) {
  const moments = new Map(candidates.sessions.flatMap((s) => s.moments.map((m) => [m.id, { ...m, agent: s.agent }])));
  const all = decisions.projects.flatMap((p) => (p.decisions ?? []).map((d) => ({ d, project: p.name })));
  const dateOf = (d) => (d.date ?? moments.get(d.moments?.[0])?.ts ?? '').slice(0, 10);
  const dates = candidates.sessions.flatMap((s) => s.moments).map((m) => m.ts).filter(Boolean).sort();
  const tally = TALLY_ORDER.map((t) => [t, all.filter(({ d }) => d.type === t).length]).filter(([, n]) => n);
  const rank = ({ d }) => [d.featured ? 0 : 1, d.type === 'override' && norm(d.ai_quote) ? 0 : 1, d.key ? 0 : 1, TALLY_ORDER.indexOf(d.type)];
  const cmp = (a, b) => rank(a).reduce((r, x, i) => r || x - rank(b)[i], 0) || dateOf(a.d).localeCompare(dateOf(b.d));
  const featured = [...all].sort(cmp)[0];
  const kinds = candidates.sessions.flatMap((x) => x.moments.map((m) => m.kind));
  const facts = ['prompt', 'interrupt', 'reject'].map((k) => [k, kinds.filter((x) => x === k).length]).filter(([, n]) => n);
  const lines = candidates.sessions.reduce((n, x) => n + x.moments.reduce((k, m) => k + (m.ai_lines ?? 0), 0), 0);
  return { moments, all, dateOf, facts, lines, first: dates[0]?.slice(0, 10), last: dates.at(-1)?.slice(0, 10), tally, featured,
    agents: [...new Set(candidates.sessions.map((s) => AGENT_NAMES[s.agent]))].join(', ') };
}

const BASE_CSS = `:root{--bg:#f6f5f2;--panel:#fff;--ink:#16181c;--dim:#575c66;--faint:#767b85;--line:#e4e2dd}
@media (prefers-color-scheme:dark){:root{--bg:#0e1013;--panel:#15181c;--ink:#e8e9eb;--dim:#9297a1;--faint:#6c727e;--line:#23262c}}
*{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--ink);font:15px/1.6 Pretendard,"Apple SD Gothic Neo",-apple-system,system-ui,sans-serif;word-break:keep-all;overflow-wrap:break-word}
.top{display:flex;justify-content:space-between;align-items:baseline;gap:8px 16px;flex-wrap:wrap;color:var(--dim);font-size:13px}
.top b{color:var(--ink);letter-spacing:.08em}.top>span{display:flex;flex-wrap:wrap;gap:4px 14px}
.claim{font-size:44px;line-height:1.2;font-weight:700;margin:0;letter-spacing:-.01em}.claim span{display:block;white-space:nowrap}.claim span:first-child{color:var(--faint)}
.hero>*{min-width:0}.hero>div:first-child{container-type:inline-size}.hero .claim{font-size:clamp(22px,8.2cqi,44px)}
.facts{margin:18px 0 0;font-size:17px;color:var(--ink);text-wrap:balance}
.tally{list-style:none;margin:20px 0 0;padding:0}.tally li{display:flex;gap:14px;align-items:baseline;padding:4px 0}
.tally .n{font-variant-numeric:tabular-nums;font-weight:700;min-width:26px;text-align:right}.tally .w{color:var(--dim)}.tally .strong .w{color:var(--ink)}
.vs h3{margin:0 0 12px;font-size:13px;font-weight:500;color:var(--dim)}.vs .topic{font-weight:700;margin:0 0 10px}
.box{display:grid;grid-template-columns:max-content minmax(0,1fr);column-gap:16px;align-items:baseline}.box .topic{grid-column:1/-1}.box>*{min-width:0}
.vl{display:contents}.vl>span{padding:5px 0;min-width:0}.vl>span:first-child{color:var(--dim);font-size:13px;white-space:nowrap}
.vl.ai .v,.vl.out .v{color:var(--dim)}.vl.me .v{font-weight:600}
.wave{margin:0}.wave svg{display:block;width:100%;height:72px}.wave .base{stroke:var(--line);stroke-width:1}.wave .a{fill:var(--faint);opacity:.6}.wave .m{fill:var(--faint)}.wave .d{fill:var(--ink)}
.wave figcaption{margin-top:8px;font-size:13px;color:var(--dim)}
.mono,code.i{font-family:ui-monospace,SFMono-Regular,Menlo,monospace}code.i{font-size:.9em;white-space:normal;word-break:normal}`;

const txt = (v) => esc(v).replace(/`([^`\n]+)`/g, '<code class="i">$1</code>');

const monthOf = (lang, d) => !d ? '' : lang === 'ko' ? `${d.slice(0, 4)}년 ${Number(d.slice(5, 7))}월`
  : new Date(d + 'T00:00:00Z').toLocaleString('en', { month: 'short', year: 'numeric', timeZone: 'UTC' });

function pieces(decisions, s, L, share) {
  const first = s.lines > 0 ? L.wroteLines(s.lines.toLocaleString('en')) : L.claim[0];
  const claim = `<p class="claim"><span>${esc(first)}</span><span>${esc(L.claim[1])}</span></p>`;
  const tally = (list) => `<ul class="tally">${list.map(([t, n]) => `<li${STRONG.includes(t) ? ' class="strong"' : ''}><span class="n">${n}</span><span class="w">${esc(L.tally[t])}</span></li>`).join('')}</ul>`;
  const f = s.featured?.d;
  const vs = !f ? '' : `<div class="vs"><h3>${esc(L.featured)}</h3><div class="box">
  <p class="topic">${txt(tidy(f.topic))}</p>
  ${!share && f.ai_quote ? `<div class="vl ai"><span>AI</span><span class="v">“${txt(f.ai_quote)}”</span></div>`
    : !share && f.ai_proposed ? `<div class="vl ai"><span>AI</span><span class="v">${txt(tidy(f.ai_proposed))}</span></div>` : ''}
  <div class="vl me"><span>${esc(L.me)}</span><span class="v">${!share && f.quote ? `“${txt(f.quote)}”` : txt(tidy(f.decided))}</span></div>
  ${f.outcome ? `<div class="vl out"><span>${esc(L.outcome)}</span><span class="v">${txt(tidy(f.outcome))}</span></div>` : ''}
</div></div>`;
  const said = L.facts(s.facts);
  const facts = said ? `<p class="facts">${esc(said)}</p>` : '';
  return { claim, tally, vs, facts, wave: wave(decisions, s, L) };
}

function waveFromMoments(ms, markOf, legend, bins = 120) {
  if (!ms.some((m) => m.ai_chars)) return '';
  const n = Math.min(bins, ms.length);
  const cols = Array.from({ length: n }, () => ({ out: 0, mark: 0 }));
  ms.forEach((m, i) => {
    const c = cols[Math.floor((i * n) / ms.length)];
    c.out += m.ai_chars ?? 0;
    c.mark = Math.max(c.mark, markOf(m));
  });
  const top = Math.sqrt(Math.max(...cols.map((c) => c.out)) || 1);
  const w = 1000 / n, bw = n < 12 ? Math.min(10, Math.max(3, w * 0.08)) : Math.min(5, Math.max(1.5, w * 0.5));
  const tw = Math.max(1.5, Math.min(bw, n < 12 ? 4 : 3));
  const bars = cols.map((c, i) => {
    const x = (i * w + (w - bw) / 2).toFixed(1);
    const tx = (i * w + (w - tw) / 2).toFixed(1);
    const h = c.out ? Math.max(2, (Math.sqrt(c.out) / top) * 70) : 0;
    const tick = { 1: [76, 6, 'm'], 2: [76, 20, 'd'], 3: [76, 24, 'd'] }[c.mark];
    return `${h ? `<rect class="a" x="${x}" y="${(72 - h).toFixed(1)}" width="${bw.toFixed(1)}" height="${h.toFixed(1)}" rx="1"/>` : ''}<rect class="${tick[2]}" x="${tx}" y="${tick[0]}" width="${tw.toFixed(1)}" height="${tick[1]}" rx="0.5"/>`;
  }).join('');
  return `<figure class="wave"><svg viewBox="0 0 1000 100" preserveAspectRatio="none" role="img" aria-label="${esc(legend)}"><line class="base" x1="0" y1="74" x2="1000" y2="74"/>${bars}</svg><figcaption>${esc(legend)}</figcaption></figure>`;
}

function wave(decisions, s, L, bins = 120) {
  const picked = new Map(s.all.flatMap(({ d }) => (d.moments ?? []).map((id) => [id, STRONG.includes(d.type) || d === s.featured?.d ? 3 : 2])));
  const ms = [...s.moments.values()].sort((a, b) => String(a.ts).localeCompare(String(b.ts)));
  return waveFromMoments(ms, (m) => picked.get(m.id) ?? 1, L.legend, bins);
}

export function renderHtml(decisions, candidates, { share = false } = {}) {
  const lang = decisions.lang ?? 'en';
  const L = LABELS[lang] ?? LABELS.en;
  const s = summarize(decisions, candidates);
  const { moments, dateOf } = s;
  const range = !s.first ? '' : s.first === s.last ? s.first : `${s.first} ~ ${s.last}`;
  const single = decisions.projects.length === 1 ? decisions.projects[0].name : '';
  const viaOf = (d) => [...new Set((d.moments ?? []).map((id) => AGENT_NAMES[moments.get(id)?.agent]).filter(Boolean))].join(', ');
  const byDate = (list) => [...list].sort((a, b) => dateOf(a).localeCompare(dateOf(b)));
  const line = (label, v) => `<div class="line"><span>${esc(label)}</span><div>${v}</div></div>`;
  const detail = (d) => [
    !share && d.quote ? `<blockquote>“${txt(d.quote)}”${d.quote_translation ? `<span class="tr">${txt(tidy(d.quote_translation))}</span>` : ''}</blockquote>` : '',
    !share && d.ai_proposed ? line(L.proposed, txt(tidy(d.ai_proposed))) : '',
    !share && d.ai_quote ? line(L.aiSaid, `“${txt(d.ai_quote)}”${d.ai_quote_translation ? ` (${txt(tidy(d.ai_quote_translation))})` : ''}`) : '',
    d.outcome ? line(L.outcome, txt(tidy(d.outcome))) : '',
    !share && d.evidence?.length ? line(L.evidence, `<code>${d.evidence.map(esc).join(',</code> <code>')}</code>`) : '',
  ].filter(Boolean).join('\n    ');
  const row = (d) => `<li class="r-${esc(d.type)}${d.key ? ' key' : ''}"><details><summary><span class="d">${esc(dateOf(d))}</span><span class="t${STRONG.includes(d.type) ? ' strong' : ''}">${esc(L.types[d.type] ?? d.type)}</span><span class="what"><b>${txt(tidy(d.topic))}</b>${txt(tidy(d.decided))}</span></summary>
  <div class="more">${detail(d)}${viaOf(d) ? line(L.via, esc(viaOf(d))) : ''}</div></details></li>`;
  const section = (p, i) => {
    const list = p.decisions ?? [];
    const types = TALLY_ORDER.filter((t) => list.some((d) => d.type === t));
    const keyCount = list.filter((d) => d.key).length;
    const id = (t) => `f${i}-${t}`;
    const tabs = ['all', ...(keyCount ? ['key'] : []), ...types];
    const filters = types.length < 2 && !keyCount ? '' : `<input type="radio" name="f${i}" id="${id('all')}" checked>${keyCount ? `<input type="radio" name="f${i}" id="${id('key')}">` : ''}${types.map((t) => `<input type="radio" name="f${i}" id="${id(t)}">`).join('')}
  <div class="filters"><label for="${id('all')}">${esc(L.all)} ${list.length}</label>${keyCount ? `<label for="${id('key')}">${esc(L.key)} ${keyCount}</label>` : ''}${types.map((t) => `<label for="${id(t)}">${esc(L.types[t])} ${list.filter((d) => d.type === t).length}</label>`).join('')}</div>
  <style>${keyCount ? `#${id('key')}:checked~.rows>li:not(.key){display:none}` : ''}${types.map((t) => `#${id(t)}:checked~.rows>li:not(.r-${t}){display:none}`).join('')}${tabs.map((t) => `#${id(t)}:checked~.filters label[for=${id(t)}]`).join(',')}{color:var(--ink);border-bottom-color:var(--ink)}${tabs.map((t) => `#${id(t)}:focus-visible~.filters label[for=${id(t)}]`).join(',')}{outline:2px solid var(--ink);outline-offset:3px;border-radius:2px}</style>`;
    return `<section>
  <h2>${esc(p.name)}</h2>${p.summary ? `<p class="psum">${txt(tidy(p.summary))}</p>` : ''}
  ${filters}
  <ul class="rows">${byDate(list).map(row).join('\n')}</ul>
</section>`;
  };
  const { claim, tally, vs, facts, wave: wv } = pieces(decisions, s, L, share);

  return `<!DOCTYPE html>
<html lang="${esc(lang)}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'">
<title>YOU DECIDED</title>
<style>
${BASE_CSS}
main{max-width:900px;margin:0 auto;padding:40px 24px 80px}
.hero{display:grid;grid-template-columns:1.1fr 1fr;gap:48px;margin:40px 0 40px;align-items:start}
main>.wave{margin-bottom:12px}
.vs .box{background:var(--panel);border:1px solid var(--line);border-radius:8px;padding:18px 20px}
section{margin-top:44px}h2{font-size:20px;margin:0 0 4px}.psum{color:var(--dim);margin:0 0 14px}
section>input{position:absolute;opacity:0;pointer-events:none}
.filters{display:flex;flex-wrap:wrap;gap:6px 18px;color:var(--dim);font-size:13px;margin:0 0 6px}
.filters label{cursor:pointer;border-bottom:1px solid transparent;padding-bottom:2px}
.rows{list-style:none;margin:0;padding:0;border-top:1px solid var(--line)}.rows>li{position:relative;border-bottom:1px solid var(--line);padding-left:12px}.rows>li.key::before{content:"";position:absolute;left:0;top:6px;bottom:6px;width:2px;background:var(--ink);border-radius:1px}
summary{display:grid;grid-template-columns:92px 104px minmax(0,1fr) 18px;gap:12px;align-items:baseline;padding:11px 6px 11px 2px;cursor:pointer;list-style:none;border-radius:4px}
summary::-webkit-details-marker{display:none}summary:after{content:"▸";color:var(--dim);font-size:13px;justify-self:end}details[open] summary:after{content:"▾";color:var(--ink)}
summary:hover{background:color-mix(in srgb,var(--ink) 4%,transparent)}summary:hover:after{color:var(--ink)}summary:hover .what b{text-decoration:underline}
summary:focus-visible{outline:2px solid var(--ink);outline-offset:2px}
.d,.t{color:var(--dim);font-size:13px;font-variant-numeric:tabular-nums}.t.strong{color:var(--ink)}.what{min-width:0}.what b{margin-right:10px}.key .what{color:var(--ink)}
.more{padding:2px 24px 16px 222px}
blockquote{margin:0 0 10px;white-space:pre-wrap;line-height:1.6}.tr{display:block;color:var(--dim);font-size:13px;margin-top:2px}
.line{display:grid;grid-template-columns:88px minmax(0,1fr);gap:12px;align-items:baseline;font-size:13.5px;line-height:1.55;color:var(--dim);margin:4px 0}.line>span{color:var(--ink)}.line>div{min-width:0}
code{font:12.5px ui-monospace,SFMono-Regular,Menlo,monospace;white-space:nowrap}
@media(max-width:720px){main{padding:28px 18px 64px}.hero{grid-template-columns:1fr;gap:28px;margin:28px 0 32px}.claim span{white-space:normal}.hero .claim{font-size:clamp(22px,7.2cqi,36px)}summary{grid-template-columns:auto 1fr 18px}.what{grid-column:1/3;order:3}.more{padding:2px 6px 14px 2px}.line{grid-template-columns:72px minmax(0,1fr);gap:8px}code{white-space:normal;word-break:break-all}}
</style></head><body><main>
<header class="top"><b>YOU DECIDED</b><span>${[single, range, s.agents].filter(Boolean).map((x) => `<span>${esc(x)}</span>`).join('')}</span></header>
<div class="hero"><div>${claim}${facts}${tally(s.tally)}</div>${vs}</div>
${wv}
${decisions.projects.map(section).join('\n')}
</main></body></html>`;
}

export function renderCard(decisions, candidates, { share = false } = {}) {
  const lang = decisions.lang ?? 'en';
  const L = LABELS[lang] ?? LABELS.en;
  const s = summarize(decisions, candidates);
  const { claim, tally, vs, facts, wave: wv } = pieces(decisions, s, L, share);
  const quotes = s.all.reduce((n, { d }) => n + (norm(d.quote) ? 1 : 0) + (norm(d.ai_quote) ? 1 : 0), 0);
  const [m1, m2] = [monthOf(lang, s.first), monthOf(lang, s.last)];
  const months = m1 === m2 ? m1 : s.first?.slice(0, 4) === s.last?.slice(0, 4) && lang === 'ko' ? `${m1} ~ ${m2.slice(6)}` : `${m1} ~ ${m2}`;
  const names = decisions.projects.map((p) => p.name);
  const who = names.length > 2 ? L.projects(names.length) : names.join(', ');
  return `<!DOCTYPE html>
<html lang="${esc(lang)}"><head><meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'">
<title>YOU DECIDED</title>
<style>
${BASE_CSS}
html,body{width:1200px;height:630px;overflow:hidden}
.card{width:1200px;height:630px;padding:48px 64px 40px;display:grid;grid-template-columns:1fr 1fr;grid-template-rows:auto 1fr auto auto;column-gap:64px}
.top{grid-column:1/-1;font-size:16px}.left{align-self:center;container-type:inline-size}.claim{font-size:clamp(30px,9.4cqi,50px)}
.facts{font-size:19px;margin-top:18px}.tally{margin-top:12px;font-size:18px}.tally li{padding:2px 0}
.vs{align-self:center;font-size:18px}.vs h3{font-size:14px}.box{column-gap:24px}.vl>span:first-child{font-size:14px}.vl.me .v{font-size:23px;line-height:1.35}
.card>.wave{grid-column:1/-1;margin:8px 0 14px}.card>.wave svg{height:64px}.card>.wave figcaption{display:none}
.foot{grid-column:1/-1;display:flex;justify-content:space-between;color:var(--dim);font-size:14px}
</style></head><body><div class="card">
<div class="top"><b>YOU DECIDED</b><span><span>${esc(who)}</span><span>${esc(months)}</span></span></div>
<div class="left">${claim}${facts}${tally(s.tally.slice(0, 3))}</div>
${vs}
${wv}
<div class="foot"><span>${esc(share || !quotes ? L.decisions(s.all.length) : L.checked(s.all.length, quotes))}</span><span class="mono">${REPO}</span></div>
</div></body></html>`;
}

export function detectLang(candidates) {
  const prompts = candidates.sessions.flatMap((s) => s.moments).filter((m) => m.kind === 'prompt' && m.text);
  if (!prompts.length) return 'en';
  const ko = prompts.filter((m) => /[가-힣]/.test(m.text)).length;
  return ko / prompts.length >= 0.2 ? 'ko' : 'en';
}

function summarizeQuick(candidates) {
  const moments = candidates.sessions
    .flatMap((s) => s.moments.map((m) => ({ ...m, agent: s.agent, project: s.project })))
    .sort((a, b) => String(a.ts).localeCompare(String(b.ts)));
  const kinds = moments.map((m) => m.kind);
  const facts = ['prompt', 'interrupt', 'reject'].map((k) => [k, kinds.filter((x) => x === k).length]).filter(([, n]) => n);
  const lines = moments.reduce((n, m) => n + (m.ai_lines ?? 0), 0);
  const allFiles = new Set(moments.flatMap((m) => m.files.map((f) => `${m.project}:${f}`)));
  const commits = moments.reduce((n, m) => n + (m.commits?.length ?? 0), 0);
  const dates = moments.map((m) => m.ts).filter(Boolean).sort();
  const byProj = new Map();
  for (const s of candidates.sessions) {
    const p = byProj.get(s.project) ?? { name: s.project, sessions: 0, prompts: 0, interrupts: 0, rejects: 0, lines: 0, files: new Set(), commits: 0 };
    p.sessions++;
    for (const m of s.moments) {
      if (m.kind === 'prompt') p.prompts++;
      else if (m.kind === 'interrupt') p.interrupts++;
      else if (m.kind === 'reject') p.rejects++;
      p.lines += m.ai_lines ?? 0;
      for (const f of m.files ?? []) p.files.add(f);
      p.commits += m.commits?.length ?? 0;
    }
    byProj.set(s.project, p);
  }
  const projects = [...byProj.values()]
    .map((p) => ({ ...p, files: p.files.size }))
    .sort((a, b) => b.lines - a.lines || b.prompts - a.prompts || a.name.localeCompare(b.name));
  const interventions = moments.filter((m) => m.kind === 'reject' || m.kind === 'interrupt');
  const rejects = interventions.filter((m) => m.kind === 'reject');
  const interrupts = interventions.filter((m) => m.kind === 'interrupt');
  const highlight = rejects.findLast((m) => norm(m.text)) ?? rejects.at(-1) ?? interrupts.findLast((m) => norm(m.before)) ?? interrupts.at(-1) ?? null;
  const agents = [...new Set(candidates.sessions.map((s) => AGENT_NAMES[s.agent]))].join(', ');
  return {
    moments, facts, lines, files: allFiles.size, commits, sessions: candidates.sessions.length,
    first: dates[0]?.slice(0, 10), last: dates.at(-1)?.slice(0, 10), projects, interventions, highlight, agents,
  };
}

// Log excerpts are markdown; the quick views show them as one line of plain text.
const plain = (t) => norm(
  String(t ?? '')
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/^\s*#{1,6}\s+/gm, '')
    .replace(/\*\*|__|`/g, '')
    .replace(/(^|\s)-{3,}(?=\s|$)/g, '$1'),
);

function quickPieces(q, L, share) {
  const first = q.lines > 0 ? L.wroteLines(q.lines.toLocaleString('en')) : L.quickClaim[0];
  const claim = `<p class="claim"><span>${esc(first)}</span><span>${esc(L.quickClaim[1])}</span></p>`;
  const said = L.facts(q.facts);
  const facts = said ? `<p class="facts">${esc(said)}</p>` : '';
  const stats = [
    [q.sessions, L.quickStats.sessions(q.sessions), false],
    [q.files, L.quickStats.files(q.files), true],
    [q.commits, L.quickStats.commits(q.commits), false],
  ].filter(([n]) => n > 0);
  const tally = `<ul class="tally">${stats.map(([n, w, strong]) => `<li${strong ? ' class="strong"' : ''}><span class="n">${n.toLocaleString('en')}</span><span class="w">${esc(w)}</span></li>`).join('')}</ul>`;
  const h = q.highlight;
  let vs = '';
  if (h && !share) {
    const isRej = h.kind === 'reject';
    const aiText = plain((h.before ?? '').replace(/^Rejected\s*→\s*/i, ''));
    const shortAi = aiText.length > 160 ? aiText.slice(0, 160).trimEnd() + ' …' : aiText;
    const meText = norm(h.text) ? `“${txt(h.text.length > 140 ? h.text.slice(0, 140).trimEnd() + ' …' : h.text)}”` : esc(isRej ? L.quickBlockedDesc : L.quickStoppedDesc);
    vs = `<div class="vs"><h3>${esc(isRej ? L.quickBlocked : L.quickStopped)}</h3><div class="box">
  <p class="topic">${esc(h.project)} · ${esc((h.ts ?? '').slice(0, 10))}</p>
  ${shortAi ? `<div class="vl ai"><span>AI</span><span class="v">${txt(shortAi)}</span></div>` : ''}
  <div class="vl me"><span>${esc(L.me)}</span><span class="v">${meText}</span></div>
</div></div>`;
  } else if (q.projects.length) {
    const top = q.projects.slice(0, 4);
    vs = `<div class="vs"><h3>${esc(L.quickBreakdown)}</h3><div class="box">
  ${top.map((p) => `<div class="vl"><span class="v">${esc(p.name)}</span><span class="v">${esc([p.lines ? L.quickLines(p.lines.toLocaleString('en')) : '', L.quickPrompts(p.prompts)].filter(Boolean).join(' · '))}</span></div>`).join('\n  ')}
</div></div>`;
  }
  const wv = waveFromMoments(q.moments, (m) => (m.kind === 'reject' ? 3 : m.kind === 'interrupt' ? 2 : 1), L.quickLegend);
  return { claim, facts, tally, vs, wave: wv };
}

export function renderQuickHtml(candidates, { lang, share = false } = {}) {
  const code = LABELS[lang] ? lang : detectLang(candidates);
  const L = LABELS[code];
  const q = summarizeQuick(candidates);
  const { claim, facts, tally, vs, wave: wv } = quickPieces(q, L, share);
  const range = !q.first ? '' : q.first === q.last ? q.first : `${q.first} ~ ${q.last}`;
  const single = q.projects.length === 1 ? q.projects[0].name : '';
  const ivRow = (m) => {
    const isRej = m.kind === 'reject';
    const aiText = plain((m.before ?? '').replace(/^Rejected\s*→\s*/i, ''));
    const topic = isRej ? L.quickBlockedDesc : L.quickStoppedDesc;
    const summaryText = !share && norm(m.text) ? m.text.slice(0, 120) : m.project;
    return `<li><details><summary><span class="d">${esc((m.ts ?? '').slice(0, 10))}</span><span class="t strong">${esc(isRej ? L.types.rejection : L.types.stop)}</span><span class="what"><b>${esc(topic)}</b>${esc(summaryText)}</span></summary>
  <div class="more">${!share && norm(m.text) ? `<blockquote>“${txt(m.text)}”</blockquote>` : ''}${!share && aiText ? `<div class="line"><span>AI</span><div>${txt(aiText)}</div></div>` : ''}<div class="line"><span>${esc(L.via)}</span><div>${esc(AGENT_NAMES[m.agent] ?? m.agent)} · ${esc(m.project)}</div></div></div></details></li>`;
  };
  const projRows = q.projects.map((p) => `<li><div class="prow"><span class="pname">${esc(p.name)}</span><span class="pmeta">${esc([
    p.lines ? L.quickLines(p.lines.toLocaleString('en')) : '',
    L.quickPrompts(p.prompts),
    p.interrupts ? `${L.types.stop} ${p.interrupts}` : '',
    p.rejects ? `${L.types.rejection} ${p.rejects}` : '',
  ].filter(Boolean).join(' · '))}</span></div></li>`).join('\n');

  return `<!DOCTYPE html>
<html lang="${esc(code)}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'">
<title>YOU DECIDED</title>
<style>
${BASE_CSS}
main{max-width:900px;margin:0 auto;padding:40px 24px 80px}
.hero{display:grid;grid-template-columns:1.1fr 1fr;gap:48px;margin:40px 0 40px;align-items:start}
main>.wave{margin-bottom:12px}
.vs .box{background:var(--panel);border:1px solid var(--line);border-radius:8px;padding:18px 20px}
section{margin-top:44px}h2{font-size:20px;margin:0 0 12px}
.rows{list-style:none;margin:0;padding:0;border-top:1px solid var(--line)}.rows>li{border-bottom:1px solid var(--line)}
summary{display:grid;grid-template-columns:92px 104px minmax(0,1fr) 18px;gap:12px;align-items:baseline;padding:11px 6px 11px 2px;cursor:pointer;list-style:none;border-radius:4px}
summary::-webkit-details-marker{display:none}summary:after{content:"▸";color:var(--dim);font-size:13px;justify-self:end}details[open] summary:after{content:"▾";color:var(--ink)}
summary:hover{background:color-mix(in srgb,var(--ink) 4%,transparent)}summary:hover:after{color:var(--ink)}
summary:focus-visible{outline:2px solid var(--ink);outline-offset:2px}
.d,.t{color:var(--dim);font-size:13px;font-variant-numeric:tabular-nums}.t.strong{color:var(--ink)}.what{min-width:0}.what b{margin-right:10px}
.more{padding:2px 24px 16px 222px}
blockquote{margin:0 0 10px;white-space:pre-wrap;line-height:1.6}
.line{display:grid;grid-template-columns:88px minmax(0,1fr);gap:12px;align-items:baseline;font-size:13.5px;line-height:1.55;color:var(--dim);margin:4px 0}.line>span{color:var(--ink)}.line>div{min-width:0}
.prow{display:flex;justify-content:space-between;gap:16px;padding:11px 2px;flex-wrap:wrap}.pname{font-weight:600}.pmeta{color:var(--dim);font-size:13px;font-variant-numeric:tabular-nums}
.cta{margin-top:44px;padding:16px 20px;background:var(--panel);border:1px solid var(--line);border-radius:8px;color:var(--dim);font-size:14px}
@media(max-width:720px){main{padding:28px 18px 64px}.hero{grid-template-columns:1fr;gap:28px;margin:28px 0 32px}.claim span{white-space:normal}.hero .claim{font-size:clamp(22px,7.2cqi,36px)}summary{grid-template-columns:auto 1fr 18px}.what{grid-column:1/3;order:3}.more{padding:2px 6px 14px 2px}.line{grid-template-columns:72px minmax(0,1fr);gap:8px}}
</style></head><body><main>
<header class="top"><b>YOU DECIDED</b><span>${[single, range, q.agents].filter(Boolean).map((x) => `<span>${esc(x)}</span>`).join('')}</span></header>
<div class="hero"><div>${claim}${facts}${tally}</div>${vs}</div>
${wv}
${q.interventions.length > 1 || (share && q.interventions.length > 0) ? `<section><h2>${esc(L.quickInterventions)}</h2><ul class="rows">${q.interventions.map(ivRow).join('\n')}</ul></section>` : ''}
${q.projects.length ? `<section><h2>${esc(L.quickProjects)}</h2><ul class="rows">${projRows}</ul></section>` : ''}
<p class="cta">${esc(L.quickCta)}</p>
</main></body></html>`;
}

export function renderQuickCard(candidates, { lang } = {}) {
  const code = LABELS[lang] ? lang : detectLang(candidates);
  const L = LABELS[code];
  const q = summarizeQuick(candidates);
  // The card is made for posting, and quick mode has no human review, so it never carries raw log text.
  const { claim, facts, tally, vs, wave: wv } = quickPieces(q, L, true);
  const [m1, m2] = [monthOf(code, q.first), monthOf(code, q.last)];
  const months = m1 === m2 ? m1 : q.first?.slice(0, 4) === q.last?.slice(0, 4) && code === 'ko' ? `${m1} ~ ${m2.slice(6)}` : `${m1} ~ ${m2}`;
  const names = q.projects.map((p) => p.name);
  const who = names.length > 2 ? L.projects(names.length) : names.join(', ');
  return `<!DOCTYPE html>
<html lang="${esc(code)}"><head><meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'">
<title>YOU DECIDED</title>
<style>
${BASE_CSS}
html,body{width:1200px;height:630px;overflow:hidden}
.card{width:1200px;height:630px;padding:48px 64px 40px;display:grid;grid-template-columns:1fr 1fr;grid-template-rows:auto 1fr auto auto;column-gap:64px}
.top{grid-column:1/-1;font-size:16px}.left{align-self:center;container-type:inline-size}.claim{font-size:clamp(30px,9.4cqi,50px)}
.facts{font-size:19px;margin-top:18px}.tally{margin-top:12px;font-size:18px}.tally li{padding:2px 0}
.vs{align-self:center;font-size:18px}.vs h3{font-size:14px}.box{column-gap:24px}.vl>span:first-child{font-size:14px}.vl.me .v{font-size:22px;line-height:1.35}
.card>.wave{grid-column:1/-1;margin:8px 0 14px}.card>.wave svg{height:64px}.card>.wave figcaption{display:none}
.foot{grid-column:1/-1;display:flex;justify-content:space-between;color:var(--dim);font-size:14px}
</style></head><body><div class="card">
<div class="top"><b>YOU DECIDED</b><span><span>${esc(who)}</span><span>${esc(months)}</span></span></div>
<div class="left">${claim}${facts}${tally}</div>
${vs}
${wv}
<div class="foot"><span>${esc(L.quickFoot(q.sessions, q.files, q.commits))}</span><span class="mono">${REPO}</span></div>
</div></body></html>`;
}

export function formatQuickSummary(candidates, { lang } = {}) {
  const code = LABELS[lang] ? lang : detectLang(candidates);
  const L = LABELS[code];
  const q = summarizeQuick(candidates);
  const first = q.lines > 0 ? L.wroteLines(q.lines.toLocaleString('en')) : L.quickClaim[0];
  const range = !q.first ? '' : q.first === q.last ? q.first : `${q.first} ~ ${q.last}`;
  return [
    L.sentence(first, L.quickClaim[1]),
    L.facts(q.facts),
    [L.quickFoot(q.sessions, q.files, q.commits), q.agents, range].filter(Boolean).join(' · '),
  ].filter(Boolean).join('\n');
}


const mdCell = (s) => String(s ?? '').replace(/\|/g, '\\|').replace(/\s+/g, ' ').trim();

export function renderMarkdown(decisions, candidates, { share = false } = {}) {
  const lang = decisions.lang ?? 'en';
  const L = LABELS[lang] ?? LABELS.en;
  const s = summarize(decisions, candidates);
  const { dateOf } = s;
  const first = s.lines > 0 ? L.wroteLines(s.lines.toLocaleString('en')) : L.claim[0];
  const range = !s.first ? '' : s.first === s.last ? s.first : `${s.first} ~ ${s.last}`;
  const meta = [L.facts(s.facts), range, s.agents].filter(Boolean).join(' · ');
  const quotes = s.all.reduce((n, { d }) => n + (norm(d.quote) ? 1 : 0) + (norm(d.ai_quote) ? 1 : 0), 0);
  const byDate = (list) => [...list].sort((a, b) => dateOf(a).localeCompare(dateOf(b)));
  const out = ['# You Decided', '', `> **${L.sentence(first, L.claim[1])}**`];
  if (meta) out.push(`> ${meta}`);
  if (s.tally.length) {
    out.push('', `## ${L.mdSummary}`, '');
    for (const [t, n] of s.tally) out.push(`- **${L.types[t] ?? t}**: ${n} (${L.tally[t]})`);
  }
  for (const p of decisions.projects) {
    const list = byDate(p.decisions ?? []);
    out.push('', `## ${p.name}`);
    if (p.summary) out.push('', tidy(p.summary));
    const highlights = list.filter((d) => d.key || d.featured);
    if (highlights.length) {
      out.push('', `### ${L.mdKey}`);
      for (const d of highlights) {
        const dt = dateOf(d);
        const type = L.types[d.type] ?? d.type;
        out.push('', `#### ${tidy(d.topic)} *(${[type, dt].filter(Boolean).join(' · ')})*`);
        if (!share && d.ai_quote) out.push(`- **${L.aiSaid}**: "${d.ai_quote}"${d.ai_quote_translation ? ` (${tidy(d.ai_quote_translation)})` : ''}`);
        else if (!share && d.ai_proposed) out.push(`- **${L.proposed}**: ${tidy(d.ai_proposed)}`);
        if (!share && d.quote) out.push(`- **${L.me}**: "${d.quote}"${d.quote_translation ? ` (${tidy(d.quote_translation)})` : ''}`);
        out.push(`- **${L.mdDecision}**: ${tidy(d.decided)}`);
        if (d.outcome) out.push(`- **${L.outcome}**: ${tidy(d.outcome)}`);
        if (!share && d.evidence?.length) out.push(`- **${L.evidence}**: ${d.evidence.map((e) => `\`${e}\``).join(', ')}`);
      }
    }
    if (list.length) {
      out.push('', `### ${L.mdAll}`, '', `| ${L.mdCols.join(' | ')} |`, '|---|---|---|---|---|');
      for (const d of list) {
        out.push(`| ${mdCell(dateOf(d))} | ${mdCell(L.types[d.type] ?? d.type)} | ${mdCell(tidy(d.topic))} | ${mdCell(tidy(d.decided))} | ${mdCell(tidy(d.outcome))} |`);
      }
    }
  }
  const foot = share || !quotes ? L.decisions(s.all.length) : L.checked(s.all.length, quotes);
  out.push('', '---', `*${foot} · generated by [you-decided](https://${REPO})*`, '');
  return out.join('\n');
}
