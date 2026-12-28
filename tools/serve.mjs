// Tiny static server for web/. `npm start`, then open the address it prints.
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'web');
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.webp': 'image/webp' };
export const serve = (port = 0) => new Promise(ok => {
  const s = http.createServer((q, r) => {
    const f = path.join(ROOT, path.normalize(decodeURIComponent(new URL(q.url, 'http://x').pathname)).replace(/\/$/, '/index.html'));
    if (!f.startsWith(ROOT) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404).end(); return; }
    r.writeHead(200, { 'Content-Type': TYPES[path.extname(f)] ?? 'application/octet-stream', 'Cache-Control': 'no-store' }); fs.createReadStream(f).pipe(r);
  }).listen(port, () => ok({ url: `http://localhost:${s.address().port}/`, close: () => s.close() }));
});
if (process.argv[1] === fileURLToPath(import.meta.url)) console.log('Red Clay Run on', (await serve(+process.env.PORT || 8080)).url);
