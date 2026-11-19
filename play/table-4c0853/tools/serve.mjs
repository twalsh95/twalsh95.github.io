// Tiny local static server for previewing (ES modules don't load from file://).
//   node tools/serve.mjs [port]     then open http://localhost:8765/play/<this folder>/
// Serves the repo root so paths match the live site. Local only (binds 127.0.0.1).
import http from 'http';
import fs from 'fs';
import path from 'path';
import { REPO, GAME } from './packlib.mjs';

const port = +(process.argv[2] || process.env.PORT || 8765);
const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.ico': 'image/x-icon' };
http.createServer((req, res) => {
  const url = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  let file = path.join(REPO, url);
  if (!file.startsWith(REPO) || file.includes(`${path.sep}private`) || file.includes(`${path.sep}.git`)) { res.writeHead(403).end('Forbidden'); return; }
  if (fs.existsSync(file) && fs.statSync(file).isDirectory()) file = path.join(file, 'index.html');
  fs.readFile(file, (err, buf) => {
    if (err) { res.writeHead(404).end('Not found'); return; }
    res.writeHead(200, { 'Content-Type': types[path.extname(file)] || 'application/octet-stream', 'Cache-Control': 'no-store' }).end(buf);
  });
}).listen(port, '127.0.0.1', () => console.log(`Serving at http://localhost:${port}/${path.relative(REPO, GAME).replace(/\\/g, '/')}/`));
