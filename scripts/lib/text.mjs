import os from 'node:os';

export const textOf = (c) => typeof c === 'string' ? c
  : Array.isArray(c) ? c.map((b) => (typeof b === 'string' ? b : b?.text ?? '')).join('\n') : '';
const SECRET = new RegExp([
  'sk-[A-Za-z0-9_-]{16,}',
  '[sr]k_(?:live|test)_[A-Za-z0-9]{16,}',
  'whsec_[A-Za-z0-9]{20,}',
  'AIza[0-9A-Za-z_-]{30,}',
  'gh[pousr]_[A-Za-z0-9]{20,}',
  'github_pat_[A-Za-z0-9_]{20,}',
  'glpat-[A-Za-z0-9_-]{20,}',
  'npm_[A-Za-z0-9]{36}',
  'hf_[A-Za-z0-9]{30,}',
  'A[KS]IA[0-9A-Z]{16}',
  'xox[abpr]-[A-Za-z0-9-]{10,}',
  'https:\\/\\/hooks\\.slack\\.com\\/services\\/[A-Za-z0-9/]+',
  'eyJ[A-Za-z0-9_-]{20,}\\.[A-Za-z0-9_-]+\\.[A-Za-z0-9_-]+',
].join('|'), 'g');
const HEX_SAFE_CTX = /(?:\b(?:commit|rev|revision|sha1?|sha256|sha512|md5|digest|checksum|etag|tree|blob|parent|head|checkout|revert|cherry-pick|reset|show|object|hash|ref)\s*[:=#]?\s*|\/commits?\/|@sha256:)$/i;
const IP_SAFE_PREV = /(?:^|[^A-Za-z0-9])(?:v|ver(?:sion)?\s*[:=]?|release\s*[:=]?|tag\s*[:=]?|(?:node(?:js)?|python[23]?|java|go|ruby|php|npm|pnpm|yarn|pip3?|chrome|chromium|firefox|edge|build)\s+)$|\.$/i;
const isIpv4 = (s) => {
  const parts = s.split('.');
  return parts.length === 4 && parts.every((p) => {
    if (p.length > 1 && p.startsWith('0')) return false;
    const n = Number(p);
    return n >= 0 && n <= 255;
  });
};
const redactHex = (m, off, str) => (HEX_SAFE_CTX.test(str.slice(Math.max(0, off - 36), off)) ? m : '[redacted]');
const redactUpperToken = (m, off, str) => (/^[A-F0-9]{32,}$/.test(m) && HEX_SAFE_CTX.test(str.slice(Math.max(0, off - 36), off)) ? m : '[redacted]');
const redactBase64 = (m) => {
  if (m.startsWith('/') || (m.match(/\//g)?.length ?? 0) > 2) return m;
  const hasMix = /[a-z]/.test(m) && /[A-Z]/.test(m) && /\d/.test(m);
  const hasPad = /={1,2}$/.test(m) && (/[+/]/.test(m) || hasMix);
  return hasMix || hasPad ? '[redacted]' : m;
};
const redactIp = (m, off, str) => {
  if (!isIpv4(m)) return m;
  const prev = str.slice(Math.max(0, off - 16), off);
  const next = str.slice(off + m.length, off + m.length + 3);
  if (IP_SAFE_PREV.test(prev) || /^(?:\.\d|-[A-Za-z])/.test(next)) return m;
  return '[ip]';
};
export let HOME = os.homedir();
export const setHome = (h) => { HOME = h; };
// Words that follow "token:" or "password is" in ordinary talk about code, not secrets.
const PLAIN = /^(?:string|str|number|int|integer|float|bool|boolean|bytes|any|unknown|object|null|none|undefined|optional\b.*|list\b.*|dict\b.*|array\b.*|record\b.*|map\b.*|expired|invalid|valid|wrong|missing|required|empty|correct|incorrect|revoked|rotated|stored|saved|needed|unused|used|sent|hidden|visible|public|private|still|already|never|always|only|just|being|also|here|there|fine|okay|true|false|the|this|that|not|set|unset)[\],;.)]*$/i;
const PRIVATE = [
  [/-----BEGIN [A-Z ]*PRIVATE KEY-----[\s\S]*?-----END [A-Z ]*PRIVATE KEY-----/g, '[redacted]'],
  [SECRET, '[redacted]'],
  [/(\b[a-z][a-z0-9+.-]*:\/\/[^\s:@/]+:)[^\s@/]+@/gi, '$1[redacted]@'],
  [/(\bBearer\s+)[A-Za-z0-9._~+/=-]{16,}/g, '$1[redacted]'],
  [/(\bAuthorization:\s*Basic\s+)[A-Za-z0-9+/=]{8,}/gi, '$1[redacted]'],
  [/((?<![A-Za-z])(?:api[ _-]?)?(?:key|secret|token|password|passwd|pwd|passphrase)(?![A-Za-z])|비밀번호|암호|시크릿|토큰)(\s*[:=]\s*|\s*(?:는|은)\s+|\s+is\s+)(["'`]?)([^\s"'`,;]{4,})/gi,
    (m, k, sep, q, v) => (PLAIN.test(v) ? m : `${k}${sep}${q}[redacted]`)],
  [/\b(?=[A-Z0-9]*\d)(?=[A-Z0-9]*[A-Z])[A-Z0-9]{20,}\b/g, redactUpperToken],
  [/\b[A-Fa-f0-9]{32,}\b/g, redactHex],
  [/(?<![A-Za-z0-9/_.-])[A-Za-z0-9+/]{48,}={0,2}(?![A-Za-z0-9_.-])/g, redactBase64],
  [/\b[\w.-]+@\d{1,3}(?:\.\d{1,3}){3}\b/g, (m) => (isIpv4(m.split('@')[1]) ? '[user@ip]' : m)],
  [/\b[\w.+-]+@[\w-]+(?:\.[\w-]+)*\.[A-Za-z]{2,}\b/g, '[email]'],
  [/\b\d{1,3}(?:\.\d{1,3}){3}\b/g, redactIp],
];
export const redact = (s) => PRIVATE.reduce((t, [re, to]) => t.replace(re, to), String(s ?? '').split(HOME).join('~'));
export const clip = (s, n) => { s = redact(s).trim(); return s.length > n ? s.slice(0, n) + ' …' : s; };
export const clipEnds = (s, head, tail) => {
  s = redact(s).trim();
  return s.length > head + tail ? `${s.slice(0, head).trimEnd()}\n…\n${s.slice(-tail).trimStart()}` : s;
};
export const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
export const norm = (s) => String(s ?? '').replace(/\s+/g, ' ').trim();
