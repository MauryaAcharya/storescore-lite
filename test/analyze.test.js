const test = require('node:test');
const assert = require('node:assert');
const { analyze, robotsAllows, findProductLink } = require('../lib/analyze');
const { isPrivate } = require('../lib/score-url');

const good = `<html><head><title>Tree Runner</title><meta name="description" content="Light shoes">
<script type="application/ld+json">{"@context":"https://schema.org","@graph":[{"@type":"Organization","name":"X"},
{"@type":"Product","name":"Tree Runner","image":"https://x.com/a.jpg","sku":"TR1","gtin13":"0123456789012","brand":{"@type":"Brand","name":"X"},
"aggregateRating":{"ratingValue":4.6,"reviewCount":120},
"offers":{"@type":"Offer","price":"98.00","priceCurrency":"USD","availability":"https://schema.org/InStock"}}]}</script>
</head><body>${'<p>Soft, breathable, made from eucalyptus fibre. </p>'.repeat(40)}</body></html>`;

const bare = `<html><head><title>Shop</title></head><body><div id="root"></div><script src="/app.js"></script></body></html>`;

test('a fully marked-up product page scores 100', () => {
  const r = analyze({ html: good, robots: 'User-agent: *\nDisallow: /cart', url: 'https://x.com/products/tree' });
  assert.equal(r.score, 100);
  assert.equal(r.product.price, '98.00');
  assert.equal(r.product.availability, 'InStock');
  assert.equal(r.fixes.length, 0);
});

test('a JavaScript-only page with no data scores near zero and says why', () => {
  const r = analyze({ html: bare, robots: '', url: 'https://x.com/p/1' });
  assert.ok(r.score <= 20, `score ${r.score}`);
  assert.equal(r.fixes[0].label, 'Product structured data (schema.org JSON-LD)');
});

test('AggregateOffer and Shopify-style ProductGroup are understood', () => {
  const html = `<script type="application/ld+json">{"@type":"ProductGroup","name":"Kurta","hasVariant":[{"@type":"Product","name":"Kurta S",
    "offers":{"@type":"AggregateOffer","lowPrice":799,"priceCurrency":"INR","availability":"InStock"}}]}</script>`;
  const r = analyze({ html, robots: '', url: 'https://x.in/products/kurta' });
  assert.equal(r.product.currency, 'INR');
  assert.equal(r.product.price, 799);
});

test('robots.txt: bot-specific groups, wildcards, longest match', () => {
  const robots = `User-agent: *\nDisallow: /checkout\n\nUser-agent: GPTBot\nUser-agent: CCBot\nDisallow: /\n\nUser-agent: ClaudeBot\nDisallow: /products/\nAllow: /products/public-*`;
  assert.equal(robotsAllows(robots, 'GPTBot', '/products/a'), false);
  assert.equal(robotsAllows(robots, 'CCBot', '/'), false);
  assert.equal(robotsAllows(robots, 'PerplexityBot', '/products/a'), true);
  assert.equal(robotsAllows(robots, 'PerplexityBot', '/checkout/x'), false);
  assert.equal(robotsAllows(robots, 'ClaudeBot', '/products/a'), false);
  assert.equal(robotsAllows(robots, 'ClaudeBot', '/products/public-tee'), true);
  assert.equal(robotsAllows('User-agent: *\nDisallow:', 'GPTBot', '/x'), true);
});

test('blocked AI bots cost points and are named', () => {
  const r = analyze({ html: good, robots: 'User-agent: GPTBot\nDisallow: /', url: 'https://x.com/products/tree' });
  const c = r.checks.find(c => c.id === 'robots');
  assert.ok(c.got < 15);
  assert.match(c.detail, /GPTBot/);
});

test('finds a product link on a homepage', () => {
  assert.equal(findProductLink('<a href="/collections/all">x</a><a href="/products/blue-tee">t</a>', 'https://s.in/'), 'https://s.in/products/blue-tee');
});

test('refuses private network addresses', () => {
  for (const ip of ['127.0.0.1', '10.1.2.3', '192.168.0.5', '172.20.1.1', '169.254.169.254', '::1']) assert.ok(isPrivate(ip), ip);
  assert.ok(!isPrivate('8.8.8.8'));
});
