// The file server and the one command that starts everything.
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { createServer, request } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { isTaken, readPath, serveFolder } from '../tools/files.mjs';
import { serveSite } from '../tools/demo-sites.mjs';

/** Asks for exactly this path. fetch would tidy up the dots first. */
const ask = async (address, path, method = 'GET') => {
  const sent = request(address, { path, method }).end();
  const [reply] = await once(sent, 'response');
  let body = '';
  for await (const part of reply) body += part;
  return { status: reply.statusCode, headers: reply.headers, body };
};

test('it serves pages fresh and open, and nothing hidden or outside the folder', async (t) => {
  const outer = mkdtempSync(join(tmpdir(), 'rove-')), folder = join(outer, 'site');
  t.after(() => rmSync(outer, { recursive: true }));
  for (const part of ['.well-known', '.git', 'a b']) mkdirSync(join(folder, part), { recursive: true });
  for (const [file, text] of Object.entries({ 'index.html': 'Home é', '.env': 'SECRET', '.git/config': 'SECRET', '.well-known/x.json': '{}', 'a b/index.html': 'Inner', 'js.js': '1' })) writeFileSync(join(folder, file), text);
  writeFileSync(join(outer, 'secret.txt'), 'SECRET');
  const { address, stop } = await serveFolder(folder, 0);
  t.after(stop);
  const home = await ask(address, '/?q=1');
  assert.deepEqual([home.status, home.body, home.headers['cache-control'], home.headers['access-control-allow-origin'], home.headers['content-type']], [200, 'Home é', 'no-store', '*', 'text/html; charset=utf-8']);
  assert.equal((await ask(address, '/.well-known/x.json')).status, 200);
  assert.equal((await ask(address, '/js.js')).headers['content-type'], 'text/javascript; charset=utf-8');
  assert.deepEqual([(await ask(address, '/a%20b')).headers.location, (await ask(address, '/a%20b/')).body], ['/a%20b/', 'Inner']);
  assert.equal((await ask(address, '/', 'HEAD')).body, '');
  assert.equal((await ask(address, '/', 'POST')).status, 405);
  for (const path of ['/.env', '/%2eenv', '/.git/config', '/../secret.txt', '/%2e%2e/secret.txt', '/..%5csecret.txt', '/..%2fsecret.txt', '/.well-known/../.env', '//etc/hosts', '/%', '/C:/x', '/missing']) {
    const { status, body } = await ask(address, path);
    assert.equal(status, 404, path);
    assert.doesNotMatch(body, /SECRET/);
  }
  assert.equal(readPath('http://other/'), null);
});
test('a demo site gets the shared runtime', async (t) => {
  const { address, stop } = await serveSite('casa-alba', 0);
  t.after(stop);
  for (const path of ['/', '/runtime/index.js', '/agent-manifest.json']) assert.equal((await ask(address, path)).status, 200, path);
});
test('npm start says which port is in use, and starts nothing', async (t) => {
  const other = createServer().listen(4349, '127.0.0.1');
  await new Promise((done) => { other.once('listening', done).once('error', done); }); // already taken is fine too
  t.after(() => other.close());
  assert.equal(await isTaken(4349), true);
  const run = spawn(process.execPath, ['tools/start.mjs'], { cwd: new URL('../', import.meta.url) });
  let said = '';
  run.stderr.on('data', (part) => { said += part; });
  const [code] = await once(run, 'close');
  assert.equal(code, 1);
  assert.match(said, /already in use:[\s\S]*4349 {2}starter/);
});
