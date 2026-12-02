// Local server that mirrors Vercel: static files from /public, /api/<name> from api/<name>.js.
const http = require('http');
const fs = require('fs');
const path = require('path');

const PORT = process.env.PORT || 3005;
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.json': 'application/json', '.md': 'text/markdown' };

http.createServer((req, res) => {
  const { pathname } = new URL(req.url, 'http://x');
  const api = pathname.match(/^\/api\/([a-z-]+)$/);
  if (api) {
    const file = path.join(__dirname, 'api', api[1] + '.js');
    if (fs.existsSync(file)) return require(file)(req, res);
  }
  const rel = pathname === '/' ? 'index.html' : path.normalize(pathname).replace(/^([/\\])+/, '').replace(/^(\.\.[/\\])+/, '');
  const file = path.join(__dirname, 'public', rel);
  if (!file.startsWith(path.join(__dirname, 'public'))) { res.statusCode = 403; return res.end(); }
  fs.readFile(file, (err, buf) => {
    if (err) { res.statusCode = 404; return res.end('not found'); }
    res.setHeader('content-type', TYPES[path.extname(file)] || 'application/octet-stream');
    res.end(buf);
  });
}).listen(PORT, () => console.log(`StoreScore Lite on http://localhost:${PORT}`));
