// A small file server for this computer. It works the same on Windows, Mac and Linux, and needs only Node.js.
import { createServer } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { once } from 'node:events';
import { extname, join } from 'node:path';

const TYPES = {
  '.html': 'text/html', '.css': 'text/css', '.js': 'text/javascript', '.mjs': 'text/javascript', '.json': 'application/json', '.txt': 'text/plain', '.md': 'text/plain',
  '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.woff2': 'font/woff2', '.wasm': 'application/wasm',
};
const TEXT = /^text\/|json|javascript|svg/;

/** The parts of a plain path inside the folder, or null. Hidden files such as .env and .git are never served, only .well-known. */
export function readPath(address) {
  let path;
  try { path = decodeURIComponent(address.split(/[?#]/)[0]); } catch { return null; }
  const parts = path.split('/').slice(1);
  const plain = parts.every((part, i) => !/[\\:\0]/.test(part) && (!part.startsWith('.') || (i === 0 && part === '.well-known')) && (part || i === parts.length - 1));
  return path.startsWith('/') && plain ? parts : null;
}

/** Serves `folder` at a port, or at a free one for port 0. `find` may send a path to another folder, and `change` may edit a page on its way out. */
export async function serveFolder(folder, port, { find = () => folder, change = (page) => page } = {}) {
  const server = createServer(async (request, response) => {
    // Never kept by the browser, so a change shows at once. Open to other sites as on GitHub Pages, so their agents can read ours.
    const send = (status, body, more) => { response.writeHead(status, { 'Cache-Control': 'no-store', 'Access-Control-Allow-Origin': '*', ...more }); response.end(request.method === 'HEAD' ? undefined : body); };
    if (!['GET', 'HEAD'].includes(request.method)) return send(405, 'Only reading works here', { Allow: 'GET, HEAD' });
    const parts = readPath(request.url);
    if (!parts) return send(404, 'Not found');
    let file = join(find(parts), ...parts);
    try {
      if ((await stat(file)).isDirectory()) {
        if (parts.at(-1)) return send(301, '', { Location: `/${parts.map(encodeURIComponent).join('/')}/` });
        file = join(file, 'index.html');
      }
      const type = TYPES[extname(file).toLowerCase()] ?? 'application/octet-stream';
      const body = await readFile(file);
      return send(200, type === 'text/html' ? change(String(body)) : body, { 'Content-Type': TEXT.test(type) ? `${type}; charset=utf-8` : type });
    } catch { return send(404, 'Not found'); }
  });
  server.listen(port, '127.0.0.1');
  await once(server, 'listening');
  return { address: `http://localhost:${server.address().port}`, stop: () => { server.closeAllConnections(); server.close(); } };
}

/** Whether something else already listens at a port. */
export async function isTaken(port, host = '127.0.0.1') {
  const probe = createServer().listen(port, host);
  try { await once(probe, 'listening'); } catch (problem) {
    if (problem.code === 'EADDRINUSE') return true;
    throw problem;
  }
  probe.close();
  await once(probe, 'close');
  return false;
}
