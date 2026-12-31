// Score a list of targets and decide pass or fail. Used by the CLI and the GitHub Action.
// A target is a URL, an .html file, a folder of .html files, or "-" for HTML on stdin.
const fs = require('fs');
const path = require('path');
const { scoreUrl, scoreHtml, pool } = require('./score-url');
const { CHECKS } = require('./checks');

class UsageError extends Error {}

const isLocalHost = h => /^(localhost|127\.|\[::1\]|0\.0\.0\.0)/.test(h);

function htmlFiles(dir) {
  return fs.readdirSync(dir, { withFileTypes: true })
    .filter(e => e.name !== 'node_modules' && !e.name.startsWith('.'))
    .sort((a, b) => a.name.localeCompare(b.name))
    .flatMap(e => (e.isDirectory() ? htmlFiles(path.join(dir, e.name)) : /\.html?$/i.test(e.name) ? [path.join(dir, e.name)] : []));
}

function expand(targets) {
  return targets.flatMap(t => {
    if (t === '-' || /^https?:\/\//i.test(t)) return [t];
    if (fs.existsSync(t)) {
      if (!fs.statSync(t).isDirectory()) return [t];
      const files = htmlFiles(t);
      if (!files.length) throw new UsageError(`No .html files in ${t}`);
      return files;
    }
    // Not on disk. A path-like name is a typo or a missing build, not a website.
    if (/\.html?$/i.test(t) || /^[./\\]/.test(t) || !/^[^\s/\\]+(\.[^\s/\\]+|:\d+)/.test(t)) throw new UsageError(`File not found: ${t}`);
    return [t];
  });
}

function parseRequire(value) {
  const ids = String(value || '').split(/[\s,]+/).filter(Boolean);
  const unknown = ids.filter(id => !CHECKS.some(c => c.id === id));
  if (unknown.length) throw new UsageError(`Unknown check: ${unknown.join(', ')}. Known checks: ${CHECKS.map(c => c.id).join(', ')}`);
  return ids;
}

function parseMin(value) {
  if (value == null || value === '') return null;
  const n = Number(value);
  if (!Number.isFinite(n) || n < 0 || n > 100) throw new UsageError(`The minimum score must be a number from 0 to 100, got "${value}"`);
  return n;
}

function judge(r, { min, required }) {
  const reasons = [];
  if (min != null && r.score < min) reasons.push(`Score ${r.score} is below the minimum of ${min}`);
  for (const id of required) {
    const c = r.checks.find(x => x.id === id);
    if (!c) reasons.push(`Required check "${id}" could not be measured here`);
    else if (c.got < c.max) reasons.push(`Required check "${id}" got ${c.got} of ${c.max} (${c.detail}). ${c.fix}`);
  }
  return reasons;
}

async function scoreTarget(target, { follow, allowLocal, url, robots, stdin }) {
  if (target === '-') return scoreHtml(stdin(), { url, robots });
  if (!/^https?:\/\//i.test(target) && fs.existsSync(target)) return scoreHtml(fs.readFileSync(target, 'utf8'), { url, robots });
  const r = await scoreUrl(target, { follow, allowPrivate: allowLocal });
  // Same rule as the web app: no product page, no score. With follow off you have said this is the page.
  if (!r.productPage && follow) throw new Error('No product page found there. Pass a product URL, or --no-follow to score this exact page');
  return r;
}

async function run(targets, { min, require: requireIds, follow = true, allowLocal = false, url, robotsFile, concurrency = 4, stdin = () => fs.readFileSync(0, 'utf8') } = {}) {
  const required = parseRequire(requireIds);
  const minimum = parseMin(min);
  const list = expand(targets);
  if (!list.length) throw new UsageError('Nothing to score');
  if (robotsFile && !fs.existsSync(robotsFile)) throw new UsageError(`File not found: ${robotsFile}`);
  const gated = minimum != null || required.length > 0;
  const robots = robotsFile ? fs.readFileSync(robotsFile, 'utf8') : undefined;

  const results = await pool(list, concurrency, async target => {
    try {
      const r = await scoreTarget(target, { follow, allowLocal, url, robots, stdin });
      const reasons = judge(r, { min: minimum, required });
      return { target, ...r, gated, pass: !reasons.length, reasons };
    } catch (e) {
      let error = e?.name === 'TimeoutError' ? 'The site took too long to respond' : e?.cause?.code ? `${e.message} (${e.cause.code})` : e.message;
      let host = '';
      try { host = new URL(/^https?:/i.test(target) ? target : `http://${target}`).hostname; } catch { /* keep the first message */ }
      if (!allowLocal && isLocalHost(host)) error = 'Local addresses are blocked by default. Add --allow-local to score your own dev server';
      return { target, error, pass: false, reasons: [] };
    }
  });

  const scored = results.filter(r => !r.error);
  return {
    results,
    lowest: scored.length ? Math.min(...scored.map(r => r.score)) : null,
    // 2: something could not be scored. 1: scored, but below the bar. 0: all good.
    exitCode: results.some(r => r.error) ? 2 : results.some(r => !r.pass) ? 1 : 0,
  };
}

module.exports = { run, UsageError };
