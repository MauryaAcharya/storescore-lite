// GET /api/score?url=<product or store URL>   -> one product page
// GET /api/score?url=<store>&mode=store&n=3   -> sample of N products from the sitemap, aggregated
// Both include outreach copy (opener, subject lines, email) unless &outreach=0.
const { handler, send } = require('../lib/http');
const { scoreUrl, scoreStore } = require('../lib/score-url');
const outreach = require('../lib/outreach');

module.exports = handler(async (req, res, q) => {
  const url = q.get('url');
  if (!url) return send(res, 400, { error: 'Pass ?url=' });
  const store = q.get('mode') === 'store';
  const n = Math.max(1, Math.min(5, Number(q.get('n')) || 3));
  const r = store ? await scoreStore(url, { n }) : await scoreUrl(url);
  if (r.error) return send(res, 422, r);
  const name = q.get('name') || new URL(r.url || r.origin).hostname.replace(/^www\./, '');
  if (q.get('outreach') !== '0') r.outreach = { opener: outreach.opener(name, r), email: outreach.email(name, r), followUp: outreach.followUp(name, r) };
  send(res, 200, r, { cacheSeconds: 3600 });
});
