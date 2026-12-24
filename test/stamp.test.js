import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { stampPage, stampScript } from '../tools/stamp.mjs';

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');
test('every script and style gets the same version, so no file is loaded twice', () => {
  const page = stampPage(read('index.html'), 'abc');
  assert.match(page, /css\/style\.css\?v=abc"/);
  assert.match(page, /js\/app\.js\?v=abc"/);
  for (const name of readdirSync(new URL('../js/', import.meta.url))) {
    const code = stampScript(read(`js/${name}`), 'abc');
    for (const [line] of code.matchAll(/^.*from '\.{1,2}\/.*$/gm)) assert.match(line, /\.js\?v=abc';$/, `${name}: ${line}`);
  }
});
