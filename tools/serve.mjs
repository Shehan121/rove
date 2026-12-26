// Serves one folder on this computer. Usage: node tools/serve.mjs [port] [folder]
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { isTaken, serveFolder } from './files.mjs';

const port = Number(process.argv[2] ?? 4330);
const folder = process.argv[3] ? resolve(process.argv[3]) : fileURLToPath(new URL('../', import.meta.url));
if (await isTaken(port)) {
  console.error(`Port ${port} is already in use. Stop the other program first.`);
  process.exit(1);
}
console.log(`Serving at ${(await serveFolder(folder, port)).address}`);
