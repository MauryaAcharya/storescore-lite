// GET /api/badge?url=<store>  -> an SVG badge stores can embed ("AI-agent ready | 92/100").
// Each embed links back to the full report: a small growth loop.
const { handler, send } = require('../lib/http');
const { scoreUrl } = require('../lib/score-url');

const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const COLORS = { A: '#15803d', B: '#4d7c0f', C: '#b45309', D: '#c2410c', F: '#b91c1c' };

function svg(label, value, color) {
  const w1 = 8 + label.length * 6.6;
  const w2 = 10 + value.length * 7;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w1 + w2}" height="20" role="img" aria-label="${esc(label)}: ${esc(value)}">
<linearGradient id="g" x2="0" y2="100%"><stop offset="0" stop-color="#fff" stop-opacity=".1"/><stop offset="1" stop-opacity=".1"/></linearGradient>
<rect rx="3" width="${w1 + w2}" height="20" fill="#0d1b2a"/><rect rx="3" x="${w1}" width="${w2}" height="20" fill="${color}"/>
<rect rx="3" width="${w1 + w2}" height="20" fill="url(#g)"/>
<g fill="#fff" font-family="Verdana,DejaVu Sans,sans-serif" font-size="11">
<text x="${w1 / 2}" y="14" text-anchor="middle">${esc(label)}</text><text x="${w1 + w2 / 2}" y="14" text-anchor="middle" font-weight="bold">${esc(value)}</text></g></svg>`;
}

module.exports = handler(async (req, res, q) => {
  const url = q.get('url');
  if (!url) return send(res, 400, svg('AI-agent ready', 'no url', '#6b7280'), { type: 'image/svg+xml' });
  try {
    const r = await scoreUrl(url);
    const value = r.productPage ? `${r.score}/100` : 'n/a';
    send(res, 200, svg('AI-agent ready', value, r.productPage ? COLORS[r.grade] : '#6b7280'), { type: 'image/svg+xml', cacheSeconds: 86400 });
  } catch {
    send(res, 200, svg('AI-agent ready', 'error', '#6b7280'), { type: 'image/svg+xml', cacheSeconds: 600 });
  }
});

module.exports.svg = svg;
