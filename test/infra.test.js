const test = require('node:test');
const assert = require('node:assert');
const { isPrivate } = require('../lib/fetcher');
const { locs, sample } = require('../lib/sitemap');
const outreach = require('../lib/outreach');
const cache = require('../lib/cache');
const { svg } = require('../api/badge');
const { rateLimited } = require('../lib/http');

test('SSRF guard refuses private, loopback, link-local and mapped addresses', () => {
  for (const ip of ['127.0.0.1', '10.1.2.3', '192.168.0.5', '172.20.1.1', '169.254.169.254', '0.0.0.0', '100.64.0.1', '::1', 'fd00::1', 'fe80::1', '::ffff:127.0.0.1', '::ffff:7f00:1', '::ffff:a9fe:a9fe', '224.0.0.1'])
    assert.ok(isPrivate(ip), ip);
  for (const ip of ['8.8.8.8', '172.32.0.1', '2606:4700::1111', '::ffff:808:808']) assert.ok(!isPrivate(ip), ip);
});

test('sitemap parsing handles CDATA and evenly samples', () => {
  const xml = '<urlset><url><loc>https://s.in/products/a</loc></url><url><loc><![CDATA[https://s.in/products/b]]></loc></url></urlset>';
  assert.deepEqual(locs(xml), ['https://s.in/products/a', 'https://s.in/products/b']);
  const list = Array.from({ length: 100 }, (_, i) => i);
  assert.deepEqual(sample(list, 4), [12, 37, 62, 87]);
  assert.deepEqual(sample([1, 2], 5), [1, 2]);
});

const scored = {
  score: 62, grade: 'C', productPage: true, url: 'https://snitch.co.in/products/x',
  fixes: [{ id: 'shipping', label: 'Shipping details', lost: 5, fix: 'Add shipping.' }, { id: 'returns', label: 'Return policy', lost: 5, fix: 'Add returns.' }],
};

test('outreach: opener leads with the number and the plain-English gap', () => {
  const o = outreach.opener('Snitch', scored);
  assert.match(o, /62\/100/);
  assert.match(o, /shipping cost or delivery time/);
});

test('outreach: competitor angle only when the competitor actually scores higher', () => {
  assert.match(outreach.opener('Snitch', scored, { score: 95, store: 'allbirds.com', productPage: true }), /allbirds\.com scores 95/);
  assert.doesNotMatch(outreach.opener('Snitch', scored, { score: 40, store: 'x.com', productPage: true }), /scores 40/);
  assert.match(outreach.subjects('Snitch', scored, { score: 95, store: 'Allbirds', productPage: true })[0], /Allbirds 95 vs Snitch 62/);
});

test('outreach: schema gap wording depends on missing vs syntax error', () => {
  const base = { score: 50, grade: 'C', productPage: true };
  assert.match(outreach.opener('A', { ...base, fixes: [{ id: 'schema', label: 's', lost: 16, detail: 'not found' }] }), /no product data/);
  assert.match(outreach.opener('A', { ...base, fixes: [{ id: 'schema', label: 's', lost: 8, detail: 'found, but the JSON has syntax errors' }] }), /syntax error/);
});

test('outreach: never writes from an unverified score', () => {
  assert.equal(outreach.opener('X', { ...scored, productPage: false }), '');
  assert.equal(outreach.email('X', { error: 'nope' }), null);
});

test('outreach: email has 3 subject options and lists the top fixes', () => {
  const e = outreach.email('Snitch', scored, { sender: 'Maurya', reportUrl: 'https://r' });
  assert.equal(e.subjects.length, 3);
  assert.match(e.body, /1\. Add shipping\./);
  assert.match(e.body, /Full report: https:\/\/r/);
  assert.match(e.body, /Maurya$/);
});

test('cache: dedupes in-flight work and drops failures', async () => {
  cache.clear();
  let calls = 0;
  const fn = async () => { calls++; await new Promise(r => setTimeout(r, 20)); return 'v'; };
  const [a, b] = await Promise.all([cache.wrap('k', 1000, fn), cache.wrap('k', 1000, fn)]);
  assert.equal(a + b, 'vv');
  assert.equal(calls, 1);
  await assert.rejects(cache.wrap('bad', 1000, async () => { throw new Error('x'); }));
  assert.equal(await cache.wrap('bad', 1000, async () => 'ok'), 'ok');
});

test('badge SVG escapes text', () => {
  const s = svg('AI <ready>', '9/10', '#000');
  assert.match(s, /AI &lt;ready&gt;/);
  assert.doesNotMatch(s, /<ready>/);
});

test('rate limiter allows a burst then blocks', () => {
  const req = { headers: { 'x-forwarded-for': '203.0.113.9' }, socket: {} };
  let blocked = false;
  for (let i = 0; i < 31; i++) blocked = rateLimited(req);
  assert.ok(blocked);
});
