// Adds a version to every script and style address in a copy of the site, so browsers load a new release straight away.
// Usage: node tools/stamp.mjs <folder> <version>
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

export const stampPage = (html, version) => html.replace(/((?:href|src)="(?:css|js)\/[\w-]+\.(?:css|js))"/g, `$1?v=${version}"`);
export const stampScript = (code, version) => code.replace(/^(import .* from '\.{1,2}\/[\w./-]+\.js)';/gm, `$1?v=${version}';`);

const [, script, folder, version] = process.argv;
if (script?.endsWith('stamp.mjs')) {
  if (!folder || !/^\w+$/.test(version ?? '')) throw new Error('Give a folder and a version');
  const change = (file, stamp) => writeFileSync(file, stamp(readFileSync(file, 'utf8'), version));
  change(join(folder, 'index.html'), stampPage);
  for (const name of readdirSync(join(folder, 'js'))) change(join(folder, 'js', name), stampScript);
}
