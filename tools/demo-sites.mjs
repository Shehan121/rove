// Serves each demo site at its own address on this computer, because Rove treats every address as a separate site.
// Usage: npm run demo-sites
import { createServer } from 'node:http';
import { existsSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { extname } from 'node:path';

const PORTS = { northline: 4341, 'tejo-cars': 4342, 'azul-palace': 4343, 'casa-alba': 4344, 'mesa-nove': 4345, starter: 4349 };
const repo = new URL('../', import.meta.url);
const TYPES = { '.mjs': 'text/javascript', '.html': 'text/html', '.css': 'text/css', '.js': 'text/javascript', '.json': 'application/json', '.svg': 'image/svg+xml' };

for (const [name, port] of Object.entries(PORTS)) {
  const folder = new URL(`../demo-sites/${name}/`, import.meta.url);
  if (!existsSync(folder)) continue;
  createServer(async (request, response) => {
    const path = request.url.split('?')[0].slice(1);
    const file = !path || path.endsWith('/') ? `${path}index.html` : path;
    // Only plain names, at most three deep and never "..", so nothing outside the folder can be read.
    const plain = /^(?:\.?[\w-]+\/){0,2}[\w-]+(?:\.[\w-]+)+$/.test(file);
    // The challenge's runtime is kept once in the repo. Online, tools/build-demo-site.sh gives each site its own copy.
    const body = plain ? await readFile(new URL(file, file.startsWith('runtime/') ? repo : folder)).catch(() => null) : null;
    response.writeHead(body ? 200 : 404, { 'Content-Type': `${TYPES[extname(file)] ?? 'text/plain'}; charset=utf-8`, 'Cache-Control': 'no-store', 'Access-Control-Allow-Origin': '*' });
    response.end(body ?? 'Not found');
  }).listen(port, '127.0.0.1', () => console.log(`${name}: http://localhost:${port}`));
}
