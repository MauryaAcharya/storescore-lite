// Vercel serverless function: GET /api/score?url=<store or product URL>
const { scoreUrl } = require('../lib/score-url');

module.exports = async (req, res) => {
  const url = new URL(req.url, 'http://x').searchParams.get('url');
  res.setHeader('content-type', 'application/json');
  if (!url) { res.statusCode = 400; return res.end(JSON.stringify({ error: 'Pass ?url=' })); }
  try {
    res.setHeader('cache-control', 's-maxage=3600');
    res.end(JSON.stringify(await scoreUrl(url)));
  } catch (e) {
    res.statusCode = 422;
    res.end(JSON.stringify({ error: e.name === 'TimeoutError' ? 'The store took too long to respond' : e.message }));
  }
};
