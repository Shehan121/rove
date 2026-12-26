// Starts everything a whole trip needs: the page, the demo sites and the backend. Usage: npm start
// It is all one program, so Ctrl+C stops everything together.
import { fileURLToPath } from 'node:url';
import { SITES, serveSite } from './demo-sites.mjs';
import { isTaken, serveFolder } from './files.mjs';

const PAGE = 4330;
const backend = Number(process.env.PORT || 4331);
const needs = [{ name: 'The page', port: PAGE }, { name: 'The backend', port: backend }, ...SITES];
const taken = [];
for (const need of needs) if (await isTaken(need.port)) taken.push(need);
if (taken.length) {
  console.error(`Rove can't start, because these ports are already in use:\n${taken.map(({ name, port }) => `  ${port}  ${name}`).join('\n')}\nIs Rove already running in another window? Stop it there with Ctrl+C, then try again.`);
  process.exit(1);
}
const page = await serveFolder(fileURLToPath(new URL('../', import.meta.url)), PAGE);
await Promise.all(SITES.map(({ name, port }) => serveSite(name, port)));
await import('../backend/server.js');
console.log(`
Rove is running.
  With the backend and demo sites  ${page.address}/?backend
  With sample data only            ${page.address}
  The demo sites                   ${SITES.map(({ port }) => `http://localhost:${port}`).join('\n                                   ')}
Press Ctrl+C to stop everything.
`);
