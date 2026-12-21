import { norm } from './text.mjs';
import { LABELS } from './labels.mjs';

export const TYPES = ['direction', 'override', 'scope', 'correction', 'challenge', 'approval', 'stop', 'rejection'];
export const MIN_QUOTE = 8;

export function check(decisions, candidates) {
  const moments = new Map(candidates.sessions.flatMap((s) => s.moments.map((m) => [m.id, m])));
  const errors = [];
  if (!Array.isArray(decisions?.projects)) return ['decisions.projects must be an array'];
  if (decisions.lang && !LABELS[decisions.lang]) errors.push(`lang "${decisions.lang}" must be one of ${Object.keys(LABELS).join(', ')}`);
  const isObj = (x) => x && typeof x === 'object' && !Array.isArray(x);
  const listOf = (p) => (isObj(p) && Array.isArray(p.decisions) ? p.decisions.filter(isObj) : []);
  const all = decisions.projects.flatMap(listOf);
  const keys = all.filter((d) => d.key).length;
  if (keys > 5) errors.push(`${keys} decisions have "key": true; mark at most 5, the ones a reader must see`);
  const featured = all.filter((d) => d.featured).length;
  if (featured > 1) errors.push(`${featured} decisions have "featured": true; mark at most 1`);
  decisions.projects.forEach((p, pi) => {
    if (!isObj(p)) { errors.push(`projects[${pi}] must be an object with "name" and "decisions"`); return; }
    if (!norm(p.name)) errors.push(`projects[${pi}].name is missing`);
    if (p.decisions != null && !Array.isArray(p.decisions)) { errors.push(`${p.name ?? pi}: decisions must be a list`); return; }
    (p.decisions ?? []).forEach((d, di) => {
      const at = `${p.name ?? pi} / decisions[${di}]`;
      if (!isObj(d)) { errors.push(`${at} must be an object`); return; }
      for (const k of ['topic', ...(d.followed ? [] : ['type']), 'decided', 'moments']) {
        const missing = !d[k] || (Array.isArray(d[k]) ? !d[k].length : typeof d[k] === 'string' && !norm(d[k]));
        if (missing) errors.push(`${at}: "${k}" is missing`);
      }
      for (const k of ['moments', 'evidence']) if (d[k] != null && !Array.isArray(d[k])) errors.push(`${at}: "${k}" must be a list, like ["${d[k]}"]`);
      if (d.type && !TYPES.includes(d.type)) errors.push(`${at}: type "${d.type}" must be one of ${TYPES.join(', ')}`);
      const ids = Array.isArray(d.moments) ? d.moments : [];
      const ms = ids.map((id) => moments.get(id));
      ids.forEach((id, i) => { if (!ms[i]) errors.push(`${at}: unknown moment "${id}"`); });
      const own = ms.filter(Boolean);
      const q = norm(d.quote);
      const aq = norm(d.ai_quote);
      // A quote must be a real phrase: at least MIN_QUOTE characters, or the whole message when it is shorter.
      const tooShort = (s, field) => s.length < MIN_QUOTE && !own.some((m) => norm(m[field]) === s);
      if (!q) {
        if (!['stop', 'rejection'].includes(d.type)) errors.push(`${at}: "quote" is missing: copy the user's words from a cited moment`);
        else if (d.quote != null && d.quote !== '') errors.push(`${at}: "quote" is empty`);
      } else if (!own.some((m) => norm(m.text).includes(q))) {
        errors.push(`${at}: quote is not the user's exact words in its moments: "${String(d.quote).slice(0, 60)}"`);
      } else if (tooShort(q, 'text')) {
        errors.push(`${at}: quote is too short: "${q}": copy at least ${MIN_QUOTE} characters, or the whole message`);
      }
      if (!aq) {
        if (d.followed) errors.push(`${at}: "ai_quote" is missing: a followed decision must quote what the agent recommended, from a moment's "before"`);
        else if (d.type === 'override') errors.push(`${at}: "ai_quote" is missing: an override must quote what the agent recommended, from a moment's "before"`);
        else if (d.ai_quote != null && d.ai_quote !== '') errors.push(`${at}: "ai_quote" is empty`);
      } else if (!own.some((m) => norm(m.before).includes(aq))) {
        errors.push(`${at}: ai_quote is not the agent's exact words before its moments: "${String(d.ai_quote).slice(0, 60)}"`);
      } else if (tooShort(aq, 'before')) {
        errors.push(`${at}: ai_quote is too short: "${aq}": copy at least ${MIN_QUOTE} characters of the agent's recommendation`);
      }
      const seen = new Set(own.flatMap((m) => [...m.files, ...m.commits]));
      for (const ev of Array.isArray(d.evidence) ? d.evidence : []) if (!seen.has(ev)) errors.push(`${at}: evidence "${ev}" does not follow its moments`);
    });
  });
  return errors;
}
