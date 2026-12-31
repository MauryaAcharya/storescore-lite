const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const { CHECKS, GROUPS } = require('../lib/checks');
const api = require('../lib');

const root = path.join(__dirname, '..');
const read = f => fs.readFileSync(path.join(root, f), 'utf8');
const good = read('examples/ci/good-product.html');
const broken = read('examples/ci/broken-product.html');

test('every check is well formed, unique, and the points add up to 100', () => {
  assert.equal(CHECKS.reduce((s, c) => s + c.max, 0), 100);
  assert.equal(new Set(CHECKS.map(c => c.id)).size, CHECKS.length);
  for (const c of CHECKS) {
    assert.ok(GROUPS[c.group], `${c.id} has an unknown group`);
    assert.ok(c.label && c.max > 0 && typeof c.run === 'function' && c.fix, c.id);
  }
});

test('every check file is registered, and every check is in the types', () => {
  const files = fs.readdirSync(path.join(root, 'lib/checks')).filter(f => f !== 'index.js').map(f => f.replace('.js', '')).sort();
  assert.deepEqual(files, CHECKS.map(c => c.id).sort(), 'file name and id must match, and index.js must list it');
  const types = read('lib/index.d.ts');
  for (const c of CHECKS) assert.ok(types.includes(`'${c.id}'`), `${c.id} is missing from CheckId in lib/index.d.ts`);
});

test('scoreHtml: a complete page scores 100 without a network, and says what it skipped', () => {
  const r = api.scoreHtml(good);
  assert.equal(r.score, 100);
  assert.deepEqual(r.skipped, ['robots', 'llms', 'endpoint', 'ttfb']);
  assert.ok(!r.checks.some(c => r.skipped.includes(c.id)));
});

test('scoreHtml: robots rules are used when given', () => {
  const r = api.scoreHtml(good, { url: 'https://example.com/products/a', robots: 'User-agent: GPTBot\nDisallow: /products/' });
  assert.ok(!r.skipped.includes('robots'));
  assert.equal(r.bots.find(b => b.bot === 'GPTBot').allowed, false);
  assert.ok(r.score < 100);
});

test('scoreHtml: a broken page loses points for the right reasons', () => {
  const r = api.scoreHtml(broken);
  assert.ok(r.score < 50, `score ${r.score}`);
  assert.equal(r.checks.find(c => c.id === 'schema').got, 8);
  assert.equal(r.checks.find(c => c.id === 'availability').got, 0);
});

test('the package exports what the types promise', () => {
  const promised = [...read('lib/index.d.ts').matchAll(/export (?:function|const) (\w+)/g)].map(m => m[1]).sort();
  assert.deepEqual(Object.keys(api).sort(), promised);
});
