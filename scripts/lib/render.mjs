import { esc, norm } from './text.mjs';
import { AGENT_NAMES, LABELS } from './labels.mjs';

const REPO = 'github.com/keemgdeok/you-decided';
const tidy = (t) => String(t ?? '').trim().replace(/\s*[.。]$/, '');

// Types only choose which decision leads the page; they are not shown.
const TYPE_RANK = ['override', 'correction', 'challenge', 'stop', 'rejection', 'scope', 'direction', 'approval'];

function summarize(decisions, candidates) {
  const moments = new Map(candidates.sessions.flatMap((s) => s.moments.map((m) => [m.id, { ...m, agent: s.agent }])));
  const all = decisions.projects.flatMap((p) => (p.decisions ?? []).map((d) => ({ d, project: p.name })));
  const dateOf = (d) => (d.date ?? moments.get(d.moments?.[0])?.ts ?? '').slice(0, 10);
  const dates = candidates.sessions.flatMap((s) => s.moments).map((m) => m.ts).filter(Boolean).sort();
  const rank = ({ d }) => [d.featured ? 0 : 1, d.type === 'override' && norm(d.ai_quote) ? 0 : 1, d.key ? 0 : 1, TYPE_RANK.indexOf(d.type)];
  const cmp = (a, b) => rank(a).reduce((r, x, i) => r || x - rank(b)[i], 0) || dateOf(a.d).localeCompare(dateOf(b.d));
  const mine = all.filter(({ d }) => !d.followed);
  const featured = [...mine].sort(cmp)[0];
  const kinds = candidates.sessions.flatMap((x) => x.moments.map((m) => m.kind));
  const facts = [['prompt', 'choice'], ['interrupt'], ['reject']].map((ks) => [ks[0], kinds.filter((x) => ks.includes(x)).length]).filter(([, n]) => n);
  const lines = candidates.sessions.reduce((n, x) => n + x.moments.reduce((k, m) => k + (m.ai_lines ?? 0), 0), 0);
  // Antigravity cuts long edits in its logs, so its count is a floor.
  const wrote = lines && lines.toLocaleString('en') + (candidates.sessions.some((x) => x.agent === 'antigravity') ? '+' : '');
  return { moments, all, dateOf, facts, wrote, first: dates[0]?.slice(0, 10), last: dates.at(-1)?.slice(0, 10), featured, mine,
    agents: [...new Set(candidates.sessions.map((s) => AGENT_NAMES[s.agent]))].join(', ') };
}

const BASE_CSS = `:root{--bg:#f6f5f2;--panel:#fff;--ink:#16181c;--dim:#575c66;--faint:#767b85;--line:#e4e2dd}
@media (prefers-color-scheme:dark){:root{--bg:#0e1013;--panel:#15181c;--ink:#e8e9eb;--dim:#9297a1;--faint:#6c727e;--line:#23262c}}
*{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--ink);font:15px/1.6 Pretendard,"Apple SD Gothic Neo",-apple-system,system-ui,sans-serif;word-break:keep-all;overflow-wrap:break-word}
.top{display:flex;justify-content:space-between;align-items:baseline;gap:8px 16px;flex-wrap:wrap;color:var(--dim);font-size:13px}
.top b{color:var(--ink);letter-spacing:.08em}.top>span{display:flex;flex-wrap:wrap;gap:4px 14px}
.claim{font-size:44px;line-height:1.2;font-weight:700;margin:0;letter-spacing:-.01em}.claim span{display:block;white-space:nowrap}.claim span:not(:last-child){color:var(--faint)}
.hero>*{min-width:0}.hero>div:first-child{container-type:inline-size}.hero .claim{font-size:clamp(22px,8.2cqi,44px)}
.tally{list-style:none;margin:20px 0 0;padding:0}.tally li{display:flex;gap:14px;align-items:baseline;padding:4px 0}
.tally .n{font-variant-numeric:tabular-nums;font-weight:700;min-width:26px;text-align:right}.tally .w{color:var(--dim)}
.vs .topic{font-weight:700;margin:0 0 10px}
.box{display:grid;grid-template-columns:max-content minmax(0,1fr);column-gap:16px;align-items:baseline}.box .topic{grid-column:1/-1}.box>*{min-width:0}
.vl{display:contents}.vl>span{padding:5px 0;min-width:0}.vl>span:first-child{color:var(--dim);font-size:13px;white-space:nowrap}
.vl.ai .v,.vl.out .v{color:var(--dim)}.vl.me .v{font-weight:600}
.wave{margin:0;display:grid;grid-template:74fr 26fr/auto 1fr;column-gap:14px;height:72px;color:var(--dim);font-size:13px;line-height:1}.wave span:first-child{align-self:end;padding-bottom:3px}.wave span:last-child{color:var(--ink);padding-top:3px}.wave svg{grid-area:1/2/3/3;display:block;width:100%;height:100%;min-height:0}.wave .hit{fill:transparent}.wave a:hover .hit,.wave a:focus-visible .hit{fill:color-mix(in srgb,var(--ink) 14%,transparent)}.wave a{outline:none}.wave .base{stroke:var(--line);stroke-width:1}.wave .a{fill:var(--faint);opacity:.6}.wave .m{fill:var(--faint)}.wave .d{fill:var(--ink)}
.mono,code.i{font-family:ui-monospace,SFMono-Regular,Menlo,monospace}code.i{font-size:.9em;white-space:normal;word-break:normal}`;

const txt = (v) => esc(v).split(/`([^`\n]+)`/).map((x, i) => (i % 2 ? `<code class="i">${x}</code>` : x.replace(/(?<!\s)\*\*|\*\*(?!\s)/g, ''))).join('');

const monthOf = (lang, d) => !d ? '' : lang === 'ko' ? `${d.slice(0, 4)}년 ${Number(d.slice(5, 7))}월`
  : new Date(d + 'T00:00:00Z').toLocaleString('en', { month: 'short', year: 'numeric', timeZone: 'UTC' });

// A decision's two sides, [AI, me], as [kind, text, translation]: kind 'q' is someone's exact words, 's' a summary.
function sides(d, share) {
  if (d.followed) return share ? [['s', d.decided], ['', '']] : [['q', d.ai_quote, d.ai_quote_translation], ['q', d.quote, d.quote_translation]];
  return [share ? ['', ''] : d.ai_proposed ? ['s', d.ai_proposed] : d.ai_quote ? ['q', d.ai_quote, d.ai_quote_translation] : ['s', '—'], ['s', d.decided]];
}

const headline = (s, L) => [s.wrote && L.wroteLines(s.wrote), L.made(s.mine.length)].filter(Boolean);
function pieces(s, L, share, anchors) {
  const claim = `<p class="claim">${headline(s, L).map((x) => `<span>${esc(x)}</span>`).join('')}</p>`;
  const stats = s.facts.map(([k, n]) => [n, L.noun(k, n)]);
  const tally = `<ul class="tally">${stats.map(([n, w]) => `<li><span class="n">${n}</span><span class="w">${esc(w)}</span></li>`).join('')}</ul>`;
  const f = s.featured?.d;
  const vs = !f ? '' : `<div class="vs"><div class="box">
  <p class="topic">${txt(tidy(f.topic))}</p>
  ${!share && f.ai_quote ? `<div class="vl ai"><span>AI</span><span class="v">“${txt(f.ai_quote)}”</span></div>`
    : !share && f.ai_proposed ? `<div class="vl ai"><span>AI</span><span class="v">${txt(tidy(f.ai_proposed))}</span></div>` : ''}
  <div class="vl me"><span>${esc(L.me)}</span><span class="v">${!share && f.quote ? `“${txt(f.quote)}”` : txt(tidy(f.decided))}</span></div>
  ${f.outcome ? `<div class="vl out"><span>${esc(L.outcome)}</span><span class="v">${txt(tidy(f.outcome))}</span></div>` : ''}
</div></div>`;
  return { claim, tally, vs, wave: wave(s, L, [...stats, [s.all.length, L.noun('decision', s.all.length)]], anchors) };
}

// Bars are what the AI wrote, short ticks the user's messages, tall ticks their decisions.
function wave(s, L, stats, anchors, bins = 120) {
  const picked = new Map(s.mine.flatMap(({ d }) => (d.moments ?? []).slice(0, 1).map((id) => [id, d])));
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
  const { dateOf } = s;
  const range = !s.first ? '' : s.first === s.last ? s.first : `${s.first} ~ ${s.last}`;
  const byDate = (list) => [...list].sort((a, b) => dateOf(a).localeCompare(dateOf(b)));
  const line = (label, v, cls = '') => `<div class="line${cls}"><span>${esc(label)}</span><div>${v}</div></div>`;
  const detail = (d) => [
    // The row already shows the summary or, for a followed decision, both quotes.
    share || d.followed || !d.ai_quote || !d.ai_proposed ? '' : line('AI', `“${txt(d.ai_quote)}”${d.ai_quote_translation ? ` (${txt(tidy(d.ai_quote_translation))})` : ''}`),
    !share && !d.followed && d.quote ? line(L.me, `“${txt(d.quote)}”${d.quote_translation ? ` (${txt(tidy(d.quote_translation))})` : ''}`, ' me') : '',
    d.outcome ? line(L.outcome, txt(tidy(d.outcome))) : '',
    !share && d.evidence?.length ? line(L.evidence, `<code>${d.evidence.map(esc).join(',</code> <code>')}</code>`) : '',
  ].filter(Boolean).join('\n    ');
  const cell = ([k, v, tr]) => !v ? '' : k === 'q' ? `“${txt(v)}”${tr ? ` (${txt(tidy(tr))})` : ''}` : txt(tidy(v));
  const row = (d) => {
    const [a, m] = sides(d, share).map(cell);
    return `<li class="by-${d.followed ? 'ai' : 'me'}"><details><summary><span class="d">${esc(dateOf(d))}</span><b class="tp">${txt(tidy(d.topic))}</b> <span class="ai">${a && `<i>AI</i>${a}`}</span> <span class="mm">${m && `<i>${esc(L.me)}</i>${m}`}</span></summary>
  <div class="more">${detail(d)}</div></details></li>`;
  };
  const section = (p, i) => {
    const list = p.decisions ?? [];
    return `<section>
  <h2>${esc(p.name)}</h2>${p.summary ? `<p class="psum">${txt(tidy(p.summary))}</p>` : ''}
  <div class="head"><span></span><span></span><span>AI</span><span>${esc(L.me)}</span></div>
  <ul class="rows">${byDate(list).map(row).join('\n')}</ul>
</section>`;
  };
  const followed = s.all.length - s.mine.length;
  const sub = [s.wrote && L.wroteLines(s.wrote), ...s.facts.map(([k, n]) => L.tag(n, L.noun(k, n)))].filter(Boolean);

  return `<!DOCTYPE html>
<html lang="${esc(lang)}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'">
<title>YOU DECIDED</title>
<style>
${BASE_CSS}
main{max-width:960px;margin:0 auto;padding:40px 24px 80px}
.sub{color:var(--dim);margin:44px 0 8px;text-align:center}.sub span+span:before{content:", "}
.split{display:grid;grid-template-columns:1fr 72px 1fr;align-items:end;margin:0 0 10px}.split div{font-weight:700;line-height:1}.split .l{text-align:right;color:var(--faint)}
.split small{display:block;font-size:15px;font-weight:600;margin-bottom:8px;color:var(--dim)}.split b{font-size:64px;font-variant-numeric:tabular-nums}
.bar{display:flex;height:10px;border-radius:5px;overflow:hidden;background:var(--ink)}.bar span{background:var(--faint)}
section{margin-top:44px}h2{font-size:20px;margin:0 0 4px}.psum{color:var(--dim);margin:0 0 14px}
.rows{list-style:none;margin:0;padding:0;border-top:1px solid var(--line)}.rows>li{border-bottom:1px solid var(--line)}
.head,summary{display:grid;grid-template-columns:88px 150px minmax(0,1fr) minmax(0,1fr) 18px;gap:14px;align-items:baseline}.head{color:var(--dim);font-size:13px;padding:0 2px 8px}
summary{padding:11px 2px;cursor:pointer;list-style:none;border-radius:4px}
summary::-webkit-details-marker{display:none}summary:after{content:"▸";color:var(--dim);font-size:13px;justify-self:end}details[open] summary:after{content:"▾";color:var(--ink)}
summary:hover{background:color-mix(in srgb,var(--ink) 4%,transparent)}summary:hover:after{color:var(--ink)}summary:hover .tp{text-decoration:underline}
summary:focus-visible{outline:2px solid var(--ink);outline-offset:2px}
.d{color:var(--dim);font-size:13px;font-variant-numeric:tabular-nums}.tp{min-width:0}.ai,.mm{min-width:0;color:var(--dim);text-wrap:balance}.by-me .mm,.by-ai .ai{color:var(--ink);font-weight:600}summary i{display:none;font-style:normal}
.more{padding:2px 24px 16px 268px}
.line{display:grid;grid-template-columns:88px minmax(0,1fr);gap:12px;align-items:baseline;font-size:13.5px;line-height:1.55;color:var(--dim);margin:4px 0}.line>div{min-width:0;white-space:pre-wrap;text-wrap:balance}.line.me>div{color:var(--ink);font-size:15px}
code{font:12.5px ui-monospace,SFMono-Regular,Menlo,monospace}
@media(max-width:720px){main{padding:28px 18px 64px}.split{grid-template-columns:1fr 24px 1fr}.split b{font-size:48px}.head{display:none}summary{grid-template-columns:1fr 18px;gap:2px 8px}summary>*{grid-column:1}summary:after{grid-column:2;grid-row:1}.ai,.mm{padding-left:32px;text-indent:-32px}summary i{display:inline-block;width:32px;text-indent:0;color:var(--dim);font-weight:400;font-size:13px}.more{padding:2px 6px 14px 2px}.line{grid-template-columns:72px minmax(0,1fr);gap:8px}code{white-space:normal;word-break:break-all}}
</style></head><body><main>
<header class="top"><b>YOU DECIDED</b><span>${[range, s.agents].filter(Boolean).map((x) => `<span>${esc(x)}</span>`).join('')}</span></header>
<p class="sub">${sub.map((x) => `<span>${esc(x)}</span>`).join('')}</p>
<div class="split"><div class="l"><small>${esc(L.followed)}</small><b>${followed}</b></div><span></span><div><small>${esc(L.mine)}</small><b>${s.mine.length}</b></div></div>
<div class="bar"><span style="width:${s.all.length ? Math.round((100 * followed) / s.all.length) : 0}%"></span></div>
${decisions.projects.map(section).join('\n')}
</main></body></html>`;
}

export function renderCard(decisions, candidates, { share = false } = {}) {
  const lang = decisions.lang ?? 'en';
  const L = LABELS[lang] ?? LABELS.en;
  const s = summarize(decisions, candidates);
  const { claim, tally, vs, wave: wv } = pieces(s, L, share);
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
  const range = !s.first ? '' : s.first === s.last ? s.first : `${s.first} ~ ${s.last}`;
  const meta = [...s.facts.map(([k, n]) => L.tag(n, L.noun(k, n))), range, s.agents].filter(Boolean).join(', ');
  const quotes = s.all.reduce((n, { d }) => n + (norm(d.quote) ? 1 : 0) + (norm(d.ai_quote) ? 1 : 0), 0);
  const byDate = (list) => [...list].sort((a, b) => dateOf(a).localeCompare(dateOf(b)));
  const out = ['# You Decided', '', `> **${headline(s, L).join(', ')}**`];
  if (meta) out.push(`> ${meta}`);
  for (const p of decisions.projects) {
    const list = byDate(p.decisions ?? []);
    out.push('', `## ${p.name}`);
    if (p.summary) out.push('', tidy(p.summary));
    const highlights = list.filter((d) => d.key || d.featured);
    if (highlights.length) {
      for (const d of highlights) {
        const dt = dateOf(d);
        out.push('', `### ${tidy(d.topic)}${dt && ` *(${dt})*`}`);
        if (!share && d.ai_quote) out.push(`- **${L.aiSaid}**: "${d.ai_quote}"${d.ai_quote_translation ? ` (${tidy(d.ai_quote_translation)})` : ''}`);
        else if (!share && d.ai_proposed) out.push(`- **${L.proposed}**: ${tidy(d.ai_proposed)}`);
        if (!share && d.quote) out.push(`- **${L.me}**: "${d.quote}"${d.quote_translation ? ` (${tidy(d.quote_translation)})` : ''}`);
        out.push(`- **${L.mdDecision}**: ${tidy(d.decided)}`);
        if (d.outcome) out.push(`- **${L.outcome}**: ${tidy(d.outcome)}`);
        if (!share && d.evidence?.length) out.push(`- **${L.evidence}**: ${d.evidence.map((e) => `\`${e}\``).join(', ')}`);
      }
    }
    if (list.length) {
      out.push('', `| ${L.mdCols.join(' | ')} |`, '|---|---|---|---|---|');
      for (const d of list) {
        // The side that decided is bold, as it is strong in the report.
        const [a, m] = sides(d, share).map(([k, v], i) => (!v ? '' : (b => ((i === 0) === Boolean(d.followed) ? `**${b}**` : b))(k === 'q' ? `"${mdCell(v)}"` : mdCell(tidy(v)))));
        out.push(`| ${mdCell(dateOf(d))} | ${mdCell(tidy(d.topic))} | ${a} | ${m} | ${mdCell(tidy(d.outcome))} |`);
      }
    }
  }
  const foot = [L.tag(s.all.length, L.noun('decision', s.all.length)), !share && quotes && L.checked(quotes)].filter(Boolean).join(', ');
  out.push('', '---', `*${foot}, generated by [you-decided](https://${REPO})*`, '');
  return out.join('\n');
}
