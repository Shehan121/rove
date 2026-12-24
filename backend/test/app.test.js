import test from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { createApp, readOrigins } from '../app.js';

const PAGE = 'https://shehan121.github.io';

/** Runs a real server on a free port for one test. */
async function serve(t, options) {
  const app = createApp({ origins: [PAGE], ...options }).listen(0, '127.0.0.1');
  await once(app, 'listening');
  t.after(() => { app.closeAllConnections(); app.close(); });
  return (path, init) => fetch(`http://127.0.0.1:${app.address().port}${path}`, init);
}

test('health says the server is running', async (t) => {
  const reply = await (await serve(t))('/health');
  assert.equal(reply.status, 200);
  assert.match(reply.headers.get('content-type'), /^application\/json/);
  assert.equal(reply.headers.get('cache-control'), 'no-store');
  assert.deepEqual(await reply.json(), { status: 'ok' });
});

test('an unknown address or method gets the agreed error shape', async (t) => {
  const get = await serve(t);
  for (const reply of [await get('/nothing'), await get('/health', { method: 'POST' }), await get('/constructor')]) {
    assert.equal(reply.status, 404);
    const { error } = await reply.json();
    assert.equal(error.code, 'not_found');
    assert.ok(error.message);
  }
});

test('an unexpected problem never reveals its details', async (t) => {
  t.mock.method(console, 'error', () => {});
  const get = await serve(t, { handlers: { 'GET /broken': () => { throw new Error('secret path'); } } });
  const reply = await get('/broken');
  const text = await reply.text();
  assert.equal(reply.status, 500);
  assert.equal(JSON.parse(text).error.code, 'server_error');
  assert.ok(!text.includes('secret'));
});

test('browsers may read replies only from the listed sites', async (t) => {
  const get = await serve(t);
  const allowed = async (origin, method) => (await get('/health', { method, headers: { Origin: origin } })).headers.get('access-control-allow-origin');
  for (const method of ['GET', 'OPTIONS']) {
    assert.equal(await allowed(PAGE, method), PAGE);
    assert.equal(await allowed('https://elsewhere.example', method), null);
  }
});

test('the list of sites is read carefully', () => {
  assert.deepEqual(readOrigins(`${PAGE}, http://localhost:4330,`), [PAGE, 'http://localhost:4330']);
  for (const wrong of [`${PAGE}/`, `${PAGE}/rove`, 'shehan121.github.io', '*']) assert.throws(() => readOrigins(wrong), /ALLOWED_ORIGINS/);
});
