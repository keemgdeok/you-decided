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
  const facts = [['prompt', 'choice'], ['interrupt'], ['reject']].map((ks) => [ks[0], kinds.filter((x) => ks.includes(x)).length]).filter(([, n]) => n);
  const lines = candidates.sessions.reduce((n, x) => n + x.moments.reduce((k, m) => k + (m.ai_lines ?? 0), 0), 0);
  // Antigravity cuts long edits in its logs, so its count is a floor.
  const wrote = lines && lines.toLocaleString('en') + (candidates.sessions.some((x) => x.agent === 'antigravity') ? '+' : '');
  return { moments, all, dateOf, facts, wrote, first: dates[0]?.slice(0, 10), last: dates.at(-1)?.slice(0, 10), tally, featured,
    agents: [...new Set(candidates.sessions.map((s) => AGENT_NAMES[s.agent]))].join(', ') };
}

const BASE_CSS = `:root{--bg:#f6f5f2;--panel:#fff;--ink:#16181c;--dim:#575c66;--faint:#767b85;--line:#e4e2dd}
@media (prefers-color-scheme:dark){:root{--bg:#0e1013;--panel:#15181c;--ink:#e8e9eb;--dim:#9297a1;--faint:#6c727e;--line:#23262c}}
*{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--ink);font:15px/1.6 Pretendard,"Apple SD Gothic Neo",-apple-system,system-ui,sans-serif;word-break:keep-all;overflow-wrap:break-word}
.top{display:flex;justify-content:space-between;align-items:baseline;gap:8px 16px;flex-wrap:wrap;color:var(--dim);font-size:13px}
.top b{color:var(--ink);letter-spacing:.08em}.top>span{display:flex;flex-wrap:wrap;gap:4px 14px}
.claim{font-size:44px;line-height:1.2;font-weight:700;margin:0;letter-spacing:-.01em}.claim span{display:block;white-space:nowrap}.claim span:first-child{color:var(--faint)}
.hero>*{min-width:0}.hero>div:first-child{container-type:inline-size}.hero .claim{font-size:clamp(22px,8.2cqi,44px)}
.tally{list-style:none;margin:20px 0 0;padding:0}.tally li{display:flex;gap:14px;align-items:baseline;padding:4px 0}
.tally .n{font-variant-numeric:tabular-nums;font-weight:700;min-width:26px;text-align:right}.tally .w{color:var(--dim)}.tally .strong .w{color:var(--ink)}.tally small{margin-left:14px;font-size:.85em;color:var(--dim)}
.vs .topic{font-weight:700;margin:0 0 10px}
.box{display:grid;grid-template-columns:max-content minmax(0,1fr);column-gap:16px;align-items:baseline}.box .topic{grid-column:1/-1}.box>*{min-width:0}
.vl{display:contents}.vl>span{padding:5px 0;min-width:0}.vl>span:first-child{color:var(--dim);font-size:13px;white-space:nowrap}
.vl.ai .v,.vl.out .v{color:var(--dim)}.vl.me .v{font-weight:600}
.wave{margin:0;display:grid;grid-template:74fr 26fr/auto 1fr;column-gap:14px;height:72px;color:var(--dim);font-size:13px;line-height:1}.wave span:first-child{align-self:end;padding-bottom:3px}.wave span:last-child{color:var(--ink);padding-top:3px}.wave svg{grid-area:1/2/3/3;display:block;width:100%;height:100%;min-height:0}.wave .hit{fill:transparent}.wave a:hover .hit,.wave a:focus-visible .hit{fill:color-mix(in srgb,var(--ink) 14%,transparent)}.wave a{outline:none}.wave .base{stroke:var(--line);stroke-width:1}.wave .a{fill:var(--faint);opacity:.6}.wave .m{fill:var(--faint)}.wave .d{fill:var(--ink)}
.mono,code.i{font-family:ui-monospace,SFMono-Regular,Menlo,monospace}code.i{font-size:.9em;white-space:normal;word-break:normal}`;

const txt = (v) => esc(v).replace(/`([^`\n]+)`/g, '<code class="i">$1</code>');

const monthOf = (lang, d) => !d ? '' : lang === 'ko' ? `${d.slice(0, 4)}년 ${Number(d.slice(5, 7))}월`
  : new Date(d + 'T00:00:00Z').toLocaleString('en', { month: 'short', year: 'numeric', timeZone: 'UTC' });

function pieces(s, L, share, { types = [], anchors } = {}) {
  const first = s.wrote ? L.wroteLines(s.wrote) : L.claim[0];
  const claim = `<p class="claim"><span>${esc(first)}</span><span>${esc(L.claim[1])}</span></p>`;
  const stats = [...s.facts.map(([k, n]) => [n, L.noun(k, n)]), [s.all.length, L.noun('decision', s.all.length), types.map(([t, n]) => L.tag(n, L.types[t].toLowerCase())).join(', ') + (types.length && types.length < s.tally.length ? ' …' : '')]];
  const tally = `<ul class="tally">${stats.map(([n, w, parts]) => `<li${parts == null ? '' : ' class="strong"'}><span class="n">${n}</span><span class="w">${esc(w)}${parts ? `<small>${esc(parts)}</small>` : ''}</span></li>`).join('')}</ul>`;
  const f = s.featured?.d;
  const vs = !f ? '' : `<div class="vs"><div class="box">
  <p class="topic">${txt(tidy(f.topic))}</p>
  ${!share && f.ai_quote ? `<div class="vl ai"><span>AI</span><span class="v">“${txt(f.ai_quote)}”</span></div>`
    : !share && f.ai_proposed ? `<div class="vl ai"><span>AI</span><span class="v">${txt(tidy(f.ai_proposed))}</span></div>` : ''}
  <div class="vl me"><span>${esc(L.me)}</span><span class="v">${!share && f.quote ? `“${txt(f.quote)}”` : txt(tidy(f.decided))}</span></div>
  ${f.outcome ? `<div class="vl out"><span>${esc(L.outcome)}</span><span class="v">${txt(tidy(f.outcome))}</span></div>` : ''}
</div></div>`;
  return { claim, tally, vs, wave: wave(s, L, stats, anchors) };
}

// Bars are what the AI wrote, short ticks the user's messages, tall ticks their decisions.
function wave(s, L, stats, anchors, bins = 120) {
  const picked = new Map(s.all.flatMap(({ d }) => (d.moments ?? []).slice(0, 1).map((id) => [id, d])));
  const ms = [...s.moments.values()].sort((a, b) => String(a.ts).localeCompare(String(b.ts)));
  if (!ms.some((m) => m.ai_chars)) return '';
  const n = Math.min(bins, ms.length);
  const cols = Array.from({ length: n }, () => ({ out: 0, d: null }));
  ms.forEach((m, i) => {
    const c = cols[Math.floor((i * n) / ms.length)];
    c.out += m.ai_chars ?? 0;
    c.d ??= picked.get(m.id);
  });
  const top = Math.sqrt(Math.max(...cols.map((c) => c.out)) || 1);
  const w = 1000 / n, bw = n < 12 ? Math.min(10, Math.max(3, w * 0.08)) : Math.min(5, Math.max(1.5, w * 0.5));
  const tw = Math.max(1.5, Math.min(bw, n < 12 ? 4 : 3));
  const bars = cols.map((c, i) => {
    const x = (i * w + (w - bw) / 2).toFixed(1);
    const tx = (i * w + (w - tw) / 2).toFixed(1);
    const h = c.out ? Math.max(2, (Math.sqrt(c.out) / top) * 70) : 0;
    const marks = `${h ? `<rect class="a" x="${x}" y="${(72 - h).toFixed(1)}" width="${bw.toFixed(1)}" height="${h.toFixed(1)}" rx="1"/>` : ''}<rect class="${c.d ? 'd' : 'm'}" x="${tx}" y="76" width="${tw.toFixed(1)}" height="${c.d ? 22 : 6}" rx="0.5"/>`;
    return c.d && anchors ? `<a href="#${anchors.get(c.d)}"><title>${esc(tidy(c.d.topic))}</title><rect class="hit" x="${(i * w).toFixed(1)}" y="0" width="${w.toFixed(1)}" height="100"/>${marks}</a>` : marks;
  }).join('');
  const said = stats.map(([k, word]) => L.tag(k, word)).join(', ');
  return `<figure class="wave"><span>AI</span><svg viewBox="0 0 1000 100" preserveAspectRatio="none" role="${anchors ? 'group' : 'img'}" aria-label="${esc(said)}"><line class="base" x1="0" y1="74" x2="1000" y2="74"/>${bars}</svg><span>${esc(L.me)}</span></figure>`;
}

export function renderHtml(decisions, candidates, { share = false } = {}) {
  const lang = decisions.lang ?? 'en';
  const L = LABELS[lang] ?? LABELS.en;
  const s = summarize(decisions, candidates);
  const { moments, dateOf } = s;
  const range = !s.first ? '' : s.first === s.last ? s.first : `${s.first} ~ ${s.last}`;
  const anchors = new Map(decisions.projects.flatMap((p, pi) => (p.decisions ?? []).map((d, di) => [d, `d-${pi}-${di}`])));
  const viaOf = (d) => [...new Set((d.moments ?? []).map((id) => AGENT_NAMES[moments.get(id)?.agent]).filter(Boolean))].join(', ');
  const byDate = (list) => [...list].sort((a, b) => dateOf(a).localeCompare(dateOf(b)));
  const line = (label, v, cls = '') => `<div class="line${cls}"><span>${esc(label)}</span><div>${v}</div></div>`;
  const detail = (d) => [
    share ? '' : d.ai_quote ? line('AI', `“${txt(d.ai_quote)}”${d.ai_quote_translation ? ` (${txt(tidy(d.ai_quote_translation))})` : ''}`)
      : d.ai_proposed ? line('AI', txt(tidy(d.ai_proposed))) : '',
    !share && d.quote ? line(L.me, `“${txt(d.quote)}”${d.quote_translation ? ` (${txt(tidy(d.quote_translation))})` : ''}`, ' me') : '',
    d.outcome ? line(L.outcome, txt(tidy(d.outcome))) : '',
    !share && d.evidence?.length ? line(L.evidence, `<code>${d.evidence.map(esc).join(',</code> <code>')}</code>`) : '',
  ].filter(Boolean).join('\n    ');
  const row = (d) => `<li class="r-${esc(d.type)}${d.key ? ' key' : ''}"><details><summary><span class="d">${esc(dateOf(d))}</span><span class="t${STRONG.includes(d.type) ? ' strong' : ''}">${esc(L.types[d.type] ?? d.type)}</span><span class="what"><b>${txt(tidy(d.topic))}</b>${txt(tidy(d.decided))}</span></summary>
  <div class="more" id="${anchors.get(d)}">${detail(d)}${viaOf(d) ? line(L.via, esc(viaOf(d))) : ''}</div></details></li>`;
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
  const { claim, tally, vs, wave: wv } = pieces(s, L, share, { anchors });

  return `<!DOCTYPE html>
<html lang="${esc(lang)}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'">
<title>YOU DECIDED</title>
<style>
${BASE_CSS}
main{max-width:900px;margin:0 auto;padding:40px 24px 80px}
.hero{display:grid;grid-template-columns:1.1fr 1fr;gap:48px;margin:40px 0 40px;align-items:start}
.rows>li:has(.more:target){display:block!important;background:color-mix(in srgb,var(--ink) 5%,transparent)}.more{scroll-margin-top:80px}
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
.line{display:grid;grid-template-columns:88px minmax(0,1fr);gap:12px;align-items:baseline;font-size:13.5px;line-height:1.55;color:var(--dim);margin:4px 0}.line>div{min-width:0;white-space:pre-wrap}.line.me>div{color:var(--ink);font-size:15px}
code{font:12.5px ui-monospace,SFMono-Regular,Menlo,monospace}
@media(max-width:720px){main{padding:28px 18px 64px}.hero{grid-template-columns:1fr;gap:28px;margin:28px 0 32px}.claim span{white-space:normal}.hero .claim{font-size:clamp(22px,7.2cqi,36px)}summary{grid-template-columns:auto 1fr 18px}.what{grid-column:1/3;order:3}.more{padding:2px 6px 14px 2px}.line{grid-template-columns:72px minmax(0,1fr);gap:8px}code{white-space:normal;word-break:break-all}}
</style></head><body><main>
<header class="top"><b>YOU DECIDED</b><span>${[range, s.agents].filter(Boolean).map((x) => `<span>${esc(x)}</span>`).join('')}</span></header>
<div class="hero"><div>${claim}${tally}</div>${vs}</div>
${wv}
${decisions.projects.map(section).join('\n')}
</main></body></html>`;
}

export function renderCard(decisions, candidates, { share = false } = {}) {
  const lang = decisions.lang ?? 'en';
  const L = LABELS[lang] ?? LABELS.en;
  const s = summarize(decisions, candidates);
  // Stops and rejections already have their own rows, counted from the logs.
  const types = s.tally.filter(([t]) => !['stop', 'rejection'].includes(t)).slice(0, 3);
  const { claim, tally, vs, wave: wv } = pieces(s, L, share, { types });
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
.tally{margin-top:22px;font-size:18px}.tally li{padding:2px 0}
.vs{align-self:center;font-size:18px}.box{column-gap:24px}.vl>span:first-child{font-size:14px}.vl.me .v{font-size:23px;line-height:1.35}
.card>.wave{grid-column:1/-1;margin:8px 0 14px}.card>.wave{height:64px;font-size:14px}
.foot{grid-column:1/-1;display:flex;justify-content:space-between;color:var(--dim);font-size:14px}
.foot span+span{margin-left:16px}
</style></head><body><div class="card">
<div class="top"><b>YOU DECIDED</b><span><span>${esc(who)}</span><span>${esc(months)}</span></span></div>
<div class="left">${claim}${tally}</div>
${vs}
${wv}
<div class="foot"><span>${[s.agents, !share && quotes && L.checked(quotes)].filter(Boolean).map((x) => `<span>${esc(x)}</span>`).join('')}</span><span class="mono">${REPO}</span></div>
</div></body></html>`;
}

const mdCell = (s) => String(s ?? '').replace(/\|/g, '\\|').replace(/\s+/g, ' ').trim();

export function renderMarkdown(decisions, candidates, { share = false } = {}) {
  const lang = decisions.lang ?? 'en';
  const L = LABELS[lang] ?? LABELS.en;
  const s = summarize(decisions, candidates);
  const { dateOf } = s;
  const first = s.wrote ? L.wroteLines(s.wrote) : L.claim[0];
  const range = !s.first ? '' : s.first === s.last ? s.first : `${s.first} ~ ${s.last}`;
  const meta = [...s.facts.map(([k, n]) => L.tag(n, L.noun(k, n))), range, s.agents].filter(Boolean).join(', ');
  const quotes = s.all.reduce((n, { d }) => n + (norm(d.quote) ? 1 : 0) + (norm(d.ai_quote) ? 1 : 0), 0);
  const byDate = (list) => [...list].sort((a, b) => dateOf(a).localeCompare(dateOf(b)));
  const out = ['# You Decided', '', `> **${L.sentence(first, L.claim[1])}**`];
  if (meta) out.push(`> ${meta}`);
  if (s.tally.length) {
    out.push('', `## ${L.mdSummary}`, '');
    for (const [t, n] of s.tally) out.push(`- **${L.types[t] ?? t}**: ${n}`);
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
        out.push('', `#### ${tidy(d.topic)} *(${[type, dt].filter(Boolean).join(', ')})*`);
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
  const foot = [L.tag(s.all.length, L.noun('decision', s.all.length)), !share && quotes && L.checked(quotes)].filter(Boolean).join(', ');
  out.push('', '---', `*${foot}, generated by [you-decided](https://${REPO})*`, '');
  return out.join('\n');
}
