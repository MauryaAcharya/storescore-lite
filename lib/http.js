// Shared HTTP helpers for the serverless functions: query params, JSON responses, per-IP rate limit.
const hits = new Map();
const WINDOW_MS = 60e3;
const LIMIT = 30;

function rateLimited(req) {
  const ip = String(req.headers['x-forwarded-for'] || req.socket?.remoteAddress || 'local').split(',')[0].trim();
  const now = Date.now();
  const recent = (hits.get(ip) || []).filter(t => now - t < WINDOW_MS);
  recent.push(now);
  hits.set(ip, recent);
  if (hits.size > 5000) hits.delete(hits.keys().next().value);
  return recent.length > LIMIT;
}

const query = req => new URL(req.url, 'http://x').searchParams;

function send(res, status, body, { cacheSeconds = 0, type = 'application/json' } = {}) {
  res.statusCode = status;
  res.setHeader('content-type', type);
  res.setHeader('access-control-allow-origin', '*');
  if (cacheSeconds) res.setHeader('cache-control', `public, s-maxage=${cacheSeconds}, stale-while-revalidate=${cacheSeconds * 4}`);
  res.end(typeof body === 'string' ? body : JSON.stringify(body));
}

const errorMessage = e => (e?.name === 'TimeoutError' ? 'The store took too long to respond' : e?.message || 'Something went wrong');

// Wrap a handler with rate limiting and error handling.
const handler = fn => async (req, res) => {
  if (rateLimited(req)) return send(res, 429, { error: 'Too many requests. Try again in a minute.' });
  try { await fn(req, res, query(req)); } catch (e) { send(res, 422, { error: errorMessage(e) }); }
};

module.exports = { handler, send, query, rateLimited };
