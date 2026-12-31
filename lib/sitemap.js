// Find product URLs from a store's sitemap(s), so stores with JavaScript-only homepages can still be scored.
const { tryGet } = require('./fetcher');
const { PRODUCT_PATH } = require('./analyze');

const locs = xml => [...xml.matchAll(/<loc>\s*(?:<!\[CDATA\[)?([^<\]]+?)(?:\]\]>)?\s*<\/loc>/gi)].map(m => m[1].trim());

// Breadth-first through sitemap indexes, preferring child sitemaps that look product-related. Bounded fetches.
async function productUrls(origin, robotsSitemaps = [], { limit = 200, maxFetches = 6, allowPrivate = false } = {}) {
  const queue = [...new Set([...robotsSitemaps, origin + '/sitemap.xml'])];
  const seen = new Set();
  const products = new Set();
  let fetches = 0;
  while (queue.length && fetches < maxFetches && products.size < limit) {
    const url = queue.shift();
    if (seen.has(url)) continue;
    seen.add(url);
    fetches++;
    const r = await tryGet(url, { ms: 8000, accept: 'application/xml,text/xml,*/*', allowPrivate });
    if (!r.ok || !/<(urlset|sitemapindex)/i.test(r.text)) continue;
    const found = locs(r.text);
    if (/<sitemapindex/i.test(r.text)) {
      // product sitemaps first (Shopify: sitemap_products_1.xml; Woo: product-sitemap.xml)
      found.sort((a, b) => /product/i.test(b) - /product/i.test(a)).forEach(u => queue.push(u));
    } else {
      for (const u of found) if (PRODUCT_PATH.test(new URL(u, origin).pathname)) products.add(u);
    }
  }
  return [...products].slice(0, limit);
}

// Evenly spaced sample, so we don't only grade the newest (or oldest) products.
function sample(list, n) {
  if (list.length <= n) return list;
  const step = list.length / n;
  return Array.from({ length: n }, (_, i) => list[Math.floor(i * step + step / 2)]);
}

module.exports = { productUrls, sample, locs };
