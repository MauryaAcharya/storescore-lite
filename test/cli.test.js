// Runs the real command and the real action script against a small local store.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const os = require('node:os');
const http = require('node:http');
const path = require('node:path');
const { spawn } = require('node:child_process');
const { MAX_BODY, get } = require('../lib/fetcher');
const report = require('../lib/report');

const root = path.join(__dirname, '..');
const GOOD = path.join(root, 'examples/ci/good-product.html');
const BROKEN = path.join(root, 'examples/ci/broken-product.html');

function node(script, args = [], { input, env } = {}) {
  return new Promise(resolve => {
    const p = spawn(process.execPath, [path.join(root, script), ...args], { env: { ...process.env, ...env } });
    let out = '', err = '';
    p.stdout.on('data', d => { out += d; });
    p.stderr.on('data', d => { err += d; });
    p.on('close', code => resolve({ code, out, err }));
    p.stdin.end(input || '');
  });
}
const cli = (args, opts) => node('bin/storescore.js', args, opts);

const server = http.createServer((req, res) => {
  if (req.url === '/products/good') return res.end(fs.readFileSync(GOOD));
  if (req.url === '/') return res.end('<a href="/products/good">shoe</a>');
  if (req.url === '/robots.txt') return res.end('User-agent: CCBot\nDisallow: /');
  if (req.url === '/endless') { // keeps sending until the client hangs up
    const chunk = Buffer.alloc(256 * 1024, 'a');
    const more = () => { while (!res.destroyed && res.write(chunk)); };
    res.on('drain', more);
    return more();
  }
  res.statusCode = 404;
  return res.end();
});
// unref: an open test server must not keep the process alive once the tests are done.
const listening = new Promise(resolve => {
  server.listen(0, '127.0.0.1', () => resolve(`http://127.0.0.1:${server.address().port}`));
  server.unref();
});

test('exit code 0 when the page passes, 1 when it is below the bar', async () => {
  assert.equal((await cli([GOOD, '--min', '90', '--require', 'schema,price,availability'])).code, 0);
  const low = await cli([BROKEN, '--min', '90', '--require=availability']);
  assert.equal(low.code, 1);
  assert.match(low.out, /below the minimum of 90/);
  assert.match(low.out, /Required check "availability"/);
});

test('exit code 2 for typos, bad values and missing files', async () => {
  for (const args of [[], [GOOD, '--minn', '9'], [GOOD, '--min', 'high'], [GOOD, '--min'], [GOOD, '--require', 'prise'], ['dist/nope.html'], ['./nope']]) {
    const r = await cli(args);
    assert.equal(r.code, 2, args.join(' '));
    assert.ok(r.err, 'explains itself on stderr');
  }
});

test('without a bar the report shows a score, not a pass', async () => {
  const r = await cli([BROKEN]);
  assert.equal(r.code, 0);
  assert.match(r.out, /^SCORE/);
});

test('stdin, folders and JSON output', async () => {
  const one = JSON.parse((await cli(['-', '--json'], { input: fs.readFileSync(GOOD) })).out);
  assert.equal(one.lowest, 100);
  const dir = JSON.parse((await cli([path.join(root, 'examples/ci'), '--json', '--min', '80'])).out);
  assert.equal(dir.results.length, 2);
  assert.equal(dir.pass, false);
});

test('a required check that cannot be measured fails instead of passing silently', async () => {
  const r = await cli([GOOD, '--require', 'robots']);
  assert.equal(r.code, 1);
  assert.match(r.out, /could not be measured/);
});

test('local servers are refused by default and scored with --allow-local', async () => {
  const base = await listening;
  const no = await cli([`${base}/products/good`]);
  assert.equal(no.code, 2);
  assert.match(no.out, /--allow-local/);
  const yes = JSON.parse((await cli([`${base}/products/good`, '--allow-local', '--json'])).out);
  assert.equal(yes.results[0].bots.find(b => b.bot === 'CCBot').allowed, false);
  assert.deepEqual(yes.results[0].skipped, []);
});

test('--no-follow scores the page given; without it a homepage leads to a product', async () => {
  const base = await listening;
  const follow = JSON.parse((await cli([base, '--allow-local', '--json'])).out).results[0];
  assert.equal(follow.via, 'homepage link');
  const exact = JSON.parse((await cli([base, '--allow-local', '--no-follow', '--json'])).out).results[0];
  assert.equal(exact.checks.find(c => c.id === 'schema').got, 0);
});

test('the fetcher hangs up on an endless page', { timeout: 10000 }, async () => {
  const base = await listening;
  const r = await get(`${base}/endless`, { allowPrivate: true });
  assert.equal(r.text.length, MAX_BODY);
});

test('the action writes outputs, a summary and annotations, and fails the step', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'storescore-'));
  const env = { STORESCORE_TARGETS: `${GOOD}\n${BROKEN}\n`, STORESCORE_MIN_SCORE: '80', GITHUB_OUTPUT: path.join(dir, 'out'), GITHUB_STEP_SUMMARY: path.join(dir, 'summary') };
  const r = await node('bin/action.js', [], { env });
  assert.equal(r.code, 1);
  assert.match(fs.readFileSync(env.GITHUB_OUTPUT, 'utf8'), /lowest-score=\d+\npassed=false/);
  assert.match(fs.readFileSync(env.GITHUB_STEP_SUMMARY, 'utf8'), /\| ❌ \|/);
  assert.match(r.out, /^::error title=StoreScore/m);
  const bad = await node('bin/action.js', [], { env: { ...env, STORESCORE_REQUIRE: 'nope' } });
  assert.equal(bad.code, 2);
  fs.rmSync(dir, { recursive: true });
});

test('page content cannot inject workflow commands, terminal escapes or Markdown', async () => {
  const evil = '<script type="application/ld+json">{"@type":"Product","name":"x\\n::add-mask::secret\\u001b[2J|<img src=x>","offers":{"price":"1","priceCurrency":"A\\n::error::b"}}</script>';
  const { out } = await cli(['-'], { input: evil });
  assert.doesNotMatch(out, /^\s*::/m);
  assert.ok(!out.includes('\u001b'));
  const md = report.markdown([{ target: 'a|b\n<img src=x>', error: '`x` [l](http://e)' }]);
  assert.ok(md.includes('a\\|b &lt;img src=x>') && md.includes('\\[l\\]'));
  assert.equal(report.annotations([{ target: 'a,b:c', error: 'one\ntwo 5%' }])[0], '::error title=StoreScore%3A a%2Cb%3Ac::one two 5%25');
});
