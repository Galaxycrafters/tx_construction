// Preview server: serves public/ at the same path as the live site, on a port of its own.
//   node tools/serve.mjs [port]
import { createServer } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { extname, join, normalize, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

export const BASE = '/tx_construction/';
const ROOT = fileURLToPath(new URL('../public/', import.meta.url));
const TYPES = {
  '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp'
};

async function handle(req, res, extra) {
  const send = (code, body, headers = {}) => { res.writeHead(code, { 'cache-control': 'no-store', ...headers }); res.end(body); };
  let path;
  try { path = decodeURIComponent(new URL(req.url, 'http://localhost').pathname); } catch { return send(400, 'Bad request'); }
  if (extra && await extra(req, res, path, send)) return undefined;
  if (path === '/' || path + '/' === BASE) return send(302, '', { location: BASE });
  if (!path.startsWith(BASE)) return send(404, 'Not found');
  let file = normalize(join(ROOT, path.slice(BASE.length)));
  if (file !== ROOT && !file.startsWith(ROOT.endsWith(sep) ? ROOT : ROOT + sep)) return send(403, 'Forbidden');
  try {
    if ((await stat(file)).isDirectory()) file = join(file, 'index.html');
    send(200, await readFile(file), { 'content-type': typeOf(file) });
  } catch { send(404, 'Not found'); }
}

/** The type a file is sent as. */
export const typeOf = (file) => TYPES[extname(file)] || 'application/octet-stream';

/**
 * Starts the server and resolves to { url, close }. Port 0 picks a free one. `extra(req, res, path, send)` can answer
 * more addresses, and returns true when it did.
 */
export function serve(port = 0, extra = null) {
  return new Promise((resolve, reject) => {
    const server = createServer((req, res) => handle(req, res, extra).catch((e) => { console.error(e); res.writeHead(500); res.end('Something went wrong'); }));
    server.once('error', reject);
    server.listen(port, '127.0.0.1', () => resolve({ url: `http://localhost:${server.address().port}${BASE}`, close: () => server.close() }));
  });
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const { url } = await serve(Number(process.argv[2]) || 8160);
  console.log(`Serving public/ at ${url}`);
}
