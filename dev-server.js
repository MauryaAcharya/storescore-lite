// Local server that mirrors Vercel: static files from /public, /api/score from api/score.js.
const http = require('http');
const fs = require('fs');
const path = require('path');
const score = require('./api/score');

const PORT = process.env.PORT || 3005;
http.createServer((req, res) => {
  if (req.url.startsWith('/api/score')) return score(req, res);
  const file = path.join(__dirname, 'public', req.url === '/' ? 'index.html' : path.normalize(req.url).replace(/^(\.\.[/\\])+/, ''));
  fs.readFile(file, (err, buf) => {
    if (err) { res.statusCode = 404; return res.end('not found'); }
    res.setHeader('content-type', file.endsWith('.html') ? 'text/html; charset=utf-8' : 'application/octet-stream');
    res.end(buf);
  });
}).listen(PORT, () => console.log(`StoreScore Lite on http://localhost:${PORT}`));
