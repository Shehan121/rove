// Serves each demo site at its own address on this computer, because Rove treats every address as a separate site.
// Usage: npm run demo-sites
import { existsSync } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { isTaken, serveFolder } from './files.mjs';

const repo = fileURLToPath(new URL('../', import.meta.url));
const folderOf = (name) => fileURLToPath(new URL(`../demo-sites/${name}/`, import.meta.url));
const PORTS = { northline: 4341, 'tejo-cars': 4342, 'azul-palace': 4343, 'casa-alba': 4344, 'mesa-nove': 4345, starter: 4349 };
export const SITES = Object.entries(PORTS).filter(([name]) => existsSync(folderOf(name))).map(([name, port]) => ({ name, port }));

/** The challenge's runtime is kept once in the repo. Online, tools/build-demo-site.sh gives each site its own copy. */
export const serveSite = (name, port) => serveFolder(folderOf(name), port, { find: ([first]) => (first === 'runtime' ? repo : folderOf(name)) });

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  for (const { name, port } of SITES) {
    if (await isTaken(port)) { console.error(`${name} can't start: port ${port} is already in use.`); process.exit(1); }
  }
  for (const { name, port } of SITES) console.log(`${name}: ${(await serveSite(name, port)).address}`);
}
