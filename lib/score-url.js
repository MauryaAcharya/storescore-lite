// Fetch a store page + its robots.txt and score it. Shared by the web API and the batch CLI.
const dns = require('dns').promises;
const net = require('net');
const { analyze, findProduct, findProductLink } = require('./analyze');

const UA = 'Mozilla/5.0 (compatible; StoreScoreLite/1.0; +https://github.com/)';

// The API fetches whatever URL a visitor types, so refuse private and loopback addresses.
function isPrivate(ip) {
  if (net.isIPv6(ip)) return ip === '::1' || /^f[cd]/i.test(ip) || /^fe80/i.test(ip) || ip.startsWith('::ffff:') && isPrivate(ip.slice(7));
  const [a, b] = ip.split('.').map(Number);
  return a === 10 || a === 127 || a === 0 || (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) || (a === 100 && b >= 64 && b <= 127);
}

async function assertPublic(url) {
  const u = new URL(url);
  if (!/^https?:$/.test(u.protocol)) throw new Error('Only http(s) URLs');
  const { address } = await dns.lookup(u.hostname);
  if (isPrivate(address)) throw new Error('That address is not a public website');
}

// Follow redirects by hand so every hop is checked (a public URL could redirect to an internal one).
async function get(url, ms = 12000) {
  const signal = AbortSignal.timeout(ms);
  for (let hop = 0; hop < 6; hop++) {
    await assertPublic(url);
    const r = await fetch(url, { headers: { 'user-agent': UA, accept: 'text/html,*/*' }, redirect: 'manual', signal });
    const loc = r.headers.get('location');
    if (r.status >= 300 && r.status < 400 && loc) { url = new URL(loc, url).href; continue; }
    const text = r.ok ? (await r.text()).slice(0, 3_000_000) : '';
    return { ok: r.ok, status: r.status, url, text };
  }
  throw new Error('Too many redirects');
}

async function scoreUrl(input) {
  let url = input.trim();
  if (!/^https?:\/\//i.test(url)) url = 'https://' + url;
  let page = await get(url);
  if (!page.ok) throw new Error(`The store returned HTTP ${page.status}`);

  // Pasted a homepage? Follow the first product link so we score an actual product page.
  let followed = false;
  if (!findProduct(page.text) && !/\/products?\//i.test(new URL(page.url).pathname)) {
    const link = findProductLink(page.text, page.url);
    if (link) {
      const p = await get(link);
      if (p.ok) { page = p; followed = true; }
    }
  }

  const origin = new URL(page.url).origin;
  const robots = await get(origin + '/robots.txt', 8000).then(r => (r.ok ? r.text : ''), () => '');
  // If we never reached a product page, say so instead of grading a homepage as if it were one.
  const productPage = !!findProduct(page.text) || /\/products?\//i.test(new URL(page.url).pathname);
  return { ...analyze({ html: page.text, robots, url: page.url }), input, followedFromHomepage: followed, productPage, robotsFound: !!robots };
}

module.exports = { scoreUrl, isPrivate };
