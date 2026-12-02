// Safe HTTP fetch for a public tool that fetches whatever URL a visitor types.
// - refuses private/loopback/link-local addresses (SSRF), checked on every redirect hop
// - measures time to first byte
// - caps body size
const dns = require('dns').promises;
const net = require('net');

const UA = 'Mozilla/5.0 (compatible; StoreScoreLite/2.0; +https://github.com/MauryaAcharya/storescore-lite)';
const MAX_BODY = 3_000_000;

function isPrivate(ip) {
  if (net.isIPv6(ip)) {
    const v = ip.toLowerCase();
    if (v.startsWith('::ffff:')) return isPrivate(v.slice(7));
    return v === '::1' || v === '::' || /^f[cd]/.test(v) || /^fe[89ab]/.test(v);
  }
  const [a, b] = ip.split('.').map(Number);
  return a === 10 || a === 127 || a === 0 || a >= 224 ||
    (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31) ||
    (a === 192 && b === 168) || (a === 100 && b >= 64 && b <= 127);
}

async function assertPublic(url) {
  const u = new URL(url);
  if (!/^https?:$/.test(u.protocol)) throw new Error('Only http(s) URLs are supported');
  if (u.port && !['80', '443', ''].includes(u.port)) throw new Error('Only standard web ports are allowed');
  const addrs = await dns.lookup(u.hostname, { all: true });
  if (!addrs.length || addrs.some(a => isPrivate(a.address))) throw new Error('That address is not a public website');
}

async function get(url, { ms = 12000, accept = 'text/html,application/xhtml+xml,*/*' } = {}) {
  const signal = AbortSignal.timeout(ms);
  const started = Date.now();
  for (let hop = 0; hop < 6; hop++) {
    await assertPublic(url);
    const r = await fetch(url, { headers: { 'user-agent': UA, accept, 'accept-language': 'en-IN,en;q=0.9' }, redirect: 'manual', signal });
    const loc = r.headers.get('location');
    if (r.status >= 300 && r.status < 400 && loc) { url = new URL(loc, url).href; continue; }
    const ttfb = Date.now() - started;
    let text = '';
    if (r.ok) {
      const buf = await r.arrayBuffer();
      text = Buffer.from(buf.byteLength > MAX_BODY ? buf.slice(0, MAX_BODY) : buf).toString('utf8');
    }
    return { ok: r.ok, status: r.status, url, text, ttfb, type: r.headers.get('content-type') || '' };
  }
  throw new Error('Too many redirects');
}

// Same as get, but never throws: used for optional extras (robots.txt, llms.txt, sitemaps).
const tryGet = (url, opts) => get(url, opts).catch(() => ({ ok: false, status: 0, url, text: '', ttfb: 0, type: '' }));

module.exports = { get, tryGet, isPrivate, UA };
