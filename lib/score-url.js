// Network layer: fetch a page plus its robots.txt / llms.txt / endpoints, then score it.
// scoreUrl  -> one product page (follows a product link or the sitemap if given a homepage)
// scoreStore -> samples N products from the sitemap and aggregates
const { get, tryGet } = require('./fetcher');
const { analyze, findProductLink, grade, PRODUCT_PATH } = require('./analyze');
const { structured } = require('./extract');
const { CHECKS } = require('./checks');
const robotsLib = require('./robots');
const { productUrls, sample } = require('./sitemap');
const cache = require('./cache');

const normalize = input => {
  let url = String(input || '').trim();
  if (!url) throw new Error('Enter a URL');
  if (!/^https?:\/\//i.test(url)) url = 'https://' + url;
  return new URL(url).href;
};

// Per-origin facts, fetched once and cached (robots.txt, llms.txt, sitemaps).
async function originFacts(origin, { allowPrivate = false } = {}) {
  return cache.wrap(`origin:${allowPrivate}:${origin}`, 15 * 60e3, async () => {
    const [robots, llms] = await Promise.all([
      tryGet(origin + '/robots.txt', { ms: 8000, accept: 'text/plain,*/*', allowPrivate }),
      tryGet(origin + '/llms.txt', { ms: 6000, accept: 'text/plain,text/markdown,*/*', allowPrivate }),
    ]);
    const robotsText = robots.ok && !/<html/i.test(robots.text.slice(0, 500)) ? robots.text : '';
    const llmsOk = llms.ok && !/<html/i.test(llms.text.slice(0, 500)) && llms.text.trim().length > 20;
    return { robots: robotsText, robotsFound: !!robotsText, llms: llmsOk, sitemaps: robotsLib.parse(robotsText).sitemaps };
  });
}

// Shopify (and most Shopify-like platforms) serve /products/<handle>.json: a ready-made agent endpoint.
async function endpointFor(pageUrl, { allowPrivate = false } = {}) {
  const u = new URL(pageUrl);
  if (!/\/products\/[^/]+\/?$/.test(u.pathname)) return '';
  const r = await tryGet(u.origin + u.pathname.replace(/\/$/, '') + '.json', { ms: 6000, accept: 'application/json', allowPrivate });
  if (r.ok && /^\s*\{/.test(r.text) && /"product"\s*:/.test(r.text.slice(0, 200))) return 'product .json endpoint';
  return '';
}

const isProductPage = (html, url) => !!structured(html).product || PRODUCT_PATH.test(new URL(url).pathname);

// follow: false scores exactly the page given, never a product found from it.
// allowPrivate: true permits localhost and private addresses. For your own machine or CI only.
async function scoreUrl(input, { allowSitemap = true, follow = true, allowPrivate = false } = {}) {
  const url = normalize(input);
  const net = { allowPrivate };
  return cache.wrap(`url:${allowPrivate}:${follow}:${allowSitemap}:${url}`, 10 * 60e3, async () => {
    let page = await get(url, net);
    if (!page.ok) throw new Error(`The store returned HTTP ${page.status}`);
    let origin = new URL(page.url).origin;
    let facts = await originFacts(origin, net);
    let via = 'direct';

    if (follow && !isProductPage(page.text, page.url)) {
      let next = findProductLink(page.text, page.url);
      if (next) via = 'homepage link';
      if (!next && allowSitemap) {
        const urls = await productUrls(origin, facts.sitemaps, { limit: 20, allowPrivate });
        if (urls.length) { next = urls[0]; via = 'sitemap'; }
      }
      if (next) {
        const p = await get(next, net).catch(() => null);
        if (p?.ok) { page = p; origin = new URL(p.url).origin; facts = await originFacts(origin, net); } else via = 'direct';
      }
    }

    const productPage = isProductPage(page.text, page.url);
    const endpoint = productPage ? await endpointFor(page.url, net) : '';
    const result = analyze({ html: page.text, robots: facts.robots, url: page.url, extras: { ttfb: page.ttfb, llms: facts.llms, endpoint, robotsFound: facts.robotsFound } });
    return { ...result, input, via, productPage, scoredAt: new Date().toISOString() };
  });
}

// Run async tasks with a concurrency cap.
async function pool(items, n, fn) {
  const out = new Array(items.length);
  let i = 0;
  await Promise.all(Array.from({ length: Math.min(n, items.length) }, async () => {
    while (i < items.length) { const k = i++; out[k] = await fn(items[k], k); }
  }));
  return out;
}

async function scoreStore(input, { n = 3, concurrency = 3, allowPrivate = false } = {}) {
  const url = normalize(input);
  const origin = new URL(url).origin;
  return cache.wrap(`store:${allowPrivate}:${origin}:${n}`, 15 * 60e3, async () => {
    const facts = await originFacts(origin, { allowPrivate });
    const urls = sample(await productUrls(origin, facts.sitemaps, { limit: 300, allowPrivate }), n);
    if (!urls.length) {
      // No sitemap: fall back to the single-page path (homepage -> first product link).
      const one = await scoreUrl(url, { allowPrivate });
      return aggregate(origin, [one], 'homepage link (no product sitemap)');
    }
    const results = await pool(urls, concurrency, u => scoreUrl(u, { allowSitemap: false, allowPrivate }).catch(e => ({ url: u, error: e.message })));
    return aggregate(origin, results, `sitemap sample of ${urls.length}`);
  });
}

function aggregate(origin, results, method) {
  const ok = results.filter(r => !r.error && r.productPage);
  if (!ok.length) return { origin, method, error: 'Could not reach any product page', pages: results };
  const avg = Math.round(ok.reduce((s, r) => s + r.score, 0) / ok.length);
  const checks = ok[0].checks.map(c => {
    const all = ok.map(r => r.checks.find(x => x.id === c.id));
    return { ...c, got: Math.round(all.reduce((s, x) => s + x.got, 0) / ok.length), passRate: all.filter(x => x.got === x.max).length / ok.length };
  });
  const groups = ok[0].groups.map(g => ({ ...g, got: Math.round(ok.reduce((s, r) => s + r.groups.find(x => x.id === g.id).got, 0) / ok.length) }));
  const worst = ok.reduce((a, b) => (b.score < a.score ? b : a));
  return {
    origin,
    method,
    score: avg,
    grade: grade(avg),
    spread: { min: Math.min(...ok.map(r => r.score)), max: Math.max(...ok.map(r => r.score)) },
    groups,
    checks,
    bots: ok[0].bots,
    fixes: checks.filter(c => c.got < c.max).sort((a, b) => (b.max - b.got) - (a.max - a.got)).map(c => ({ id: c.id, label: c.label, lost: c.max - c.got, fix: c.fix, detail: c.detail, passRate: c.passRate })),
    worst: { url: worst.url, score: worst.score },
    product: worst.product, // the agent's view of the weakest page: the most honest picture of the store
    url: worst.url,
    pages: results.map(r => (r.error ? { url: r.url, error: r.error } : { url: r.url, score: r.score, grade: r.grade, name: r.product?.name })),
    productPage: true,
    scoredAt: new Date().toISOString(),
  };
}

// Score HTML you already have (a built file, a rendered template) without any network.
// Checks that need a live site are skipped and the score is scaled to what could be measured.
// Pass robots (text) and url to include the robots.txt check.
function scoreHtml(html, { url = 'https://example.com/products/example', robots } = {}) {
  const skip = CHECKS.filter(c => c.network && !(c.id === 'robots' && robots != null)).map(c => c.id);
  return { ...analyze({ html, robots: robots ?? '', url, skip }), productPage: !!structured(html).product };
}

module.exports = { scoreUrl, scoreStore, scoreHtml, normalize, pool };
