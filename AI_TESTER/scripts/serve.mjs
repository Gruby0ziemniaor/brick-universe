/**
 * A small file server for the finished build, used instead of "vite preview": two of these can run side by side,
 * and it can never rebuild or change anything. Usage: node AI_TESTER/scripts/serve.mjs <folder> <port>
 */
import { createServer } from 'node:http';
import { createReadStream, existsSync, statSync } from 'node:fs';
import { extname, join, normalize, resolve, sep } from 'node:path';

const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
  '.wasm': 'application/wasm',
  '.woff2': 'font/woff2',
  '.txt': 'text/plain; charset=utf-8',
  '.webmanifest': 'application/manifest+json',
};
export function serve(folder, port) {
  const root = resolve(folder);
  if (!existsSync(join(root, 'index.html'))) throw new Error(`${root} holds no index.html: build the program first (see RUN_TESTS.md)`);
  const s = createServer((q, r) => {
    let f;
    try {
      f = normalize(join(root, decodeURIComponent(new URL(q.url ?? '/', 'http://x').pathname)));
    } catch {
      r.writeHead(400).end();
      return;
    }
    if (f !== root && !f.startsWith(root + sep)) {
      r.writeHead(403).end();
      return;
    }
    if (existsSync(f) && statSync(f).isDirectory()) f = join(f, 'index.html');
    if (!existsSync(f)) {
      r.writeHead(404, { 'content-type': 'text/plain' }).end('not found');
      return;
    }
    r.writeHead(200, {
      'content-type': TYPES[extname(f)] ?? 'application/octet-stream',
      'content-length': statSync(f).size,
      'cache-control': 'no-cache',
    });
    if (q.method === 'HEAD') r.end();
    else createReadStream(f).pipe(r);
  });
  return new Promise((ok, no) => {
    s.once('error', no);
    s.listen(port, '127.0.0.1', () => ok(s));
  });
}
if (process.argv[1] && import.meta.url.endsWith('/serve.mjs') && process.argv[1].endsWith('serve.mjs')) {
  const [, , folder = 'dist', port = '4173'] = process.argv;
  await serve(folder, +port);
  console.log(`http://localhost:${port}/ shows ${folder}`);
}
