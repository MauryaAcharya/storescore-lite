// GET /api/compare?a=<store or product>&b=<competitor>  -> both scores, per-check diff, competitor opener
const { handler, send } = require('../lib/http');
const { scoreUrl } = require('../lib/score-url');
const outreach = require('../lib/outreach');

const nameOf = r => new URL(r.url).hostname.replace(/^www\./, '');

module.exports = handler(async (req, res, q) => {
  const a = q.get('a');
  const b = q.get('b');
  if (!a || !b) return send(res, 400, { error: 'Pass ?a= and ?b=' });
  const [ra, rb] = await Promise.all([scoreUrl(a), scoreUrl(b)]);
  const diff = ra.checks.map(c => {
    const o = rb.checks.find(x => x.id === c.id);
    return { id: c.id, label: c.label, group: c.group, max: c.max, a: c.got, b: o.got, delta: c.got - o.got };
  });
  const [na, nb] = [nameOf(ra), nameOf(rb)];
  send(res, 200, {
    a: { ...ra, store: na },
    b: { ...rb, store: nb },
    diff,
    winner: ra.score === rb.score ? 'tie' : ra.score > rb.score ? 'a' : 'b',
    outreach: {
      toA: outreach.email(na, ra, { competitor: { ...rb, store: nb } }),
      toB: outreach.email(nb, rb, { competitor: { ...ra, store: na } }),
    },
  }, { cacheSeconds: 3600 });
});
