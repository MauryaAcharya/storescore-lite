const test = require('node:test');
const assert = require('node:assert');
const { analyze, findProductLink, PRODUCT_PATH } = require('../lib/analyze');
const { priceInText, structured } = require('../lib/extract');
const robots = require('../lib/robots');

const FULL = `<html><head><title>Tree Runner</title><meta name="description" content="Light shoes">
<link rel="canonical" href="https://x.com/products/tree">
<script type="application/ld+json">{"@context":"https://schema.org","@graph":[{"@type":"Organization","name":"X"},
{"@type":"Product","name":"Tree Runner","image":"https://x.com/a.jpg","sku":"TR1","gtin13":"0123456789012","brand":{"@type":"Brand","name":"X"},
"aggregateRating":{"ratingValue":4.6,"reviewCount":120},
"offers":{"@type":"Offer","price":"1299.00","priceCurrency":"INR","availability":"https://schema.org/InStock",
"shippingDetails":{"@type":"OfferShippingDetails"},"hasMerchantReturnPolicy":{"@type":"MerchantReturnPolicy"}}}]}</script>
</head><body><p>Price: ₹1,299</p>${'<p>Soft, breathable, made from eucalyptus fibre. </p>'.repeat(40)}</body></html>`;

const EXTRAS = { ttfb: 300, llms: true, endpoint: 'product .json endpoint', robotsFound: true };
const BARE = `<html><head><title>Shop</title></head><body><div id="root"></div><script src="/app.js"></script></body></html>`;

test('a page that does everything right scores 100', () => {
  const r = analyze({ html: FULL, robots: 'User-agent: *\nDisallow: /cart', url: 'https://x.com/products/tree', extras: EXTRAS });
  assert.deepEqual(r.fixes, [], JSON.stringify(r.fixes));
  assert.equal(r.score, 100);
  assert.equal(r.groups.reduce((s, g) => s + g.max, 0), 100, 'weights must add up to 100');
});

test('a JavaScript-only page scores low and the top fix is structured data', () => {
  const r = analyze({ html: BARE, url: 'https://x.com/p/1' });
  assert.ok(r.score <= 15, `score ${r.score}`);
  assert.equal(r.fixes[0].id, 'schema');
});

test('price consistency: matches 1,299 / 1299 / 1 299, rejects 12990', () => {
  assert.ok(priceInText('1299.00', 'Now ₹1,299 only'));
  assert.ok(priceInText(1299, 'Rs. 1299'));
  assert.ok(priceInText('1299', 'EUR 1 299,00'));
  assert.ok(!priceInText('1299', 'only 12990 left'));
  assert.ok(!priceInText('', 'anything'));
});

test('a price in the data that is missing from the page loses the consistency points', () => {
  const html = FULL.replace('<p>Price: ₹1,299</p>', '');
  const c = analyze({ html, url: 'https://x.com/products/tree', extras: EXTRAS }).checks.find(c => c.id === 'consistency');
  assert.equal(c.got, 0);
});

test('ProductGroup with variants and AggregateOffer (Shopify-style) is understood', () => {
  const html = `<script type="application/ld+json">{"@type":"ProductGroup","name":"Kurta","hasVariant":[{"@type":"Product","name":"Kurta S",
    "offers":{"@type":"AggregateOffer","lowPrice":799,"priceCurrency":"INR","availability":"InStock"}}]}</script>`;
  const r = analyze({ html, url: 'https://x.in/products/kurta' });
  assert.equal(r.product.currency, 'INR');
  assert.equal(r.product.price, 799);
  assert.equal(r.product.variants, 1);
});

test('broken JSON-LD is reported, not silently ignored', () => {
  const sd = structured('<script type="application/ld+json">{"@type":"Product" "name":}</script>');
  assert.equal(sd.broken, 1);
  const r = analyze({ html: '<script type="application/ld+json">{bad</script>', url: 'https://x.com/products/a' });
  assert.match(r.checks.find(c => c.id === 'schema').detail, /unreadable/);
});

test('JSON-LD with a trailing comma is repaired, used, and given half credit with the reason', () => {
  const html = `<script type="application/ld+json">{"@type":"Product","name":"Rockerz","offers":{"@type":"Offer","price":"1299","priceCurrency":"INR"},
    "review":[{"@type":"Review"},
    ]}</script>`;
  const r = analyze({ html, url: 'https://x.in/products/rockerz' });
  const c = r.checks.find(c => c.id === 'schema');
  assert.equal(c.got, 8);
  assert.match(c.detail, /syntax errors/);
  assert.equal(r.product.price, '1299');
});

test('shipping and returns are found on the offer or anywhere in the graph', () => {
  const html = `<script type="application/ld+json">[{"@type":"Product","name":"A","offers":{"@type":"Offer","price":5,"priceCurrency":"USD"}},
    {"@type":"MerchantReturnPolicy","returnPolicyCategory":"https://schema.org/MerchantReturnFiniteReturnWindow"}]</script>`;
  const sd = structured(html);
  assert.equal(sd.returns, true);
  assert.equal(sd.shipping, false);
});

test('robots.txt: bot groups, wildcards, $ anchors, longest match, allow wins ties', () => {
  const txt = `User-agent: *\nDisallow: /checkout\nDisallow: /*.pdf$\n\nUser-agent: GPTBot\nUser-agent: CCBot\nDisallow: /\n\nUser-agent: ClaudeBot\nDisallow: /products/\nAllow: /products/public-*\n\nSitemap: https://x.com/sitemap.xml`;
  assert.equal(robots.allows(txt, 'GPTBot', '/products/a'), false);
  assert.equal(robots.allows(txt, 'CCBot', '/'), false);
  assert.equal(robots.allows(txt, 'PerplexityBot', '/products/a'), true);
  assert.equal(robots.allows(txt, 'PerplexityBot', '/checkout/x'), false);
  assert.equal(robots.allows(txt, 'PerplexityBot', '/guide.pdf'), false);
  assert.equal(robots.allows(txt, 'PerplexityBot', '/guide.pdf?x=1'), true);
  assert.equal(robots.allows(txt, 'ClaudeBot', '/products/a'), false);
  assert.equal(robots.allows(txt, 'ClaudeBot', '/products/public-tee'), true);
  assert.equal(robots.allows('User-agent: *\nDisallow:', 'GPTBot', '/x'), true);
  assert.deepEqual(robots.parse(txt).sitemaps, ['https://x.com/sitemap.xml']);
});

test('blocked AI agents cost points and are named', () => {
  const r = analyze({ html: FULL, robots: 'User-agent: GPTBot\nDisallow: /', url: 'https://x.com/products/tree', extras: EXTRAS });
  const c = r.checks.find(c => c.id === 'robots');
  assert.ok(c.got < 12);
  assert.match(c.detail, /GPTBot/);
});

test('time to first byte bands', () => {
  const t = ms => analyze({ html: FULL, url: 'https://x.com/products/tree', extras: { ...EXTRAS, ttfb: ms } }).checks.find(c => c.id === 'ttfb').got;
  assert.deepEqual([t(200), t(1500), t(3000), t(9000)], [5, 3, 1, 0]);
});

test('product link discovery and product-path detection', () => {
  assert.equal(findProductLink('<a href="/collections/all">x</a><a href="/products/blue-tee?variant=1">t</a>', 'https://s.in/'), 'https://s.in/products/blue-tee');
  assert.equal(findProductLink('<a href="/products/digital-gift-cards">g</a><a href="`/products/${item.handle}`">x</a><a href="/products/wool-runner">w</a>', 'https://s.in/'), 'https://s.in/products/wool-runner');
  assert.ok(PRODUCT_PATH.test('/products/blue-tee'));
  assert.ok(PRODUCT_PATH.test('/p/blue-tee-123'));
  assert.ok(!PRODUCT_PATH.test('/collections/men'));
});
