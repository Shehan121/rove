// One test or more for each point of issue #30.
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createLimit, readVisitor } from '../limits.js';
import { createRoutes } from '../routes.js';
import { createStore } from '../store.js';
import { serve } from './serve.js';
import { withServer } from './booked.js';

const PAGE = 'https://shehan121.github.io';
const TRIP = { from: 'New York', to: 'Lisbon', day: '2027-01-07', budget: 600 };
const now = () => Date.parse('2026-12-28T14:00:00Z');
const names = Object.keys(createRoutes(createStore()));

test('another site’s page can’t change anything, even without asking the browser first', async (t) => {
  let created = 0;
  const store = createStore({ now });
  const ask = await serve(t, { origins: [PAGE], routes: createRoutes({ ...store, createTrip: async (request) => { created++; return store.createTrip(request); } }, { now }) });
  const post = (headers) => ask('/trips', { method: 'POST', headers: { 'Content-Type': 'text/plain', ...headers }, body: JSON.stringify(TRIP) });
  for (const Origin of ['https://elsewhere.example', `${PAGE}.elsewhere.example`, 'http://shehan121.github.io', 'null', '']) {
    const reply = await post({ Origin });
    assert.deepEqual([reply.status, (await reply.json()).error.code, reply.headers.get('access-control-allow-origin')], [403, 'forbidden', null], Origin);
  }
  assert.equal(created, 0);
  assert.equal((await post({ Origin: PAGE })).status, 201);
  assert.equal((await post({})).status, 201, 'the host and curl send no origin');
});

test('no request can be made to crash by what is sent', async (t) => {
  const errors = t.mock.method(console, 'error', () => {});
  const store = createStore({ now });
  const ask = await serve(t, { routes: createRoutes(store, { now }), limits: { requests: Infinity, trips: Infinity } });
  const bodies = ['null', '[]', '1', '"text"', '{}', '{"__proto__":{"status":"booked"}}', '{', '\u0000', JSON.stringify({ from: {}, to: [], day: 1, budget: '1' }),
    JSON.stringify({ checkId: {}, expectedTotal: null, expectedCost: '12', delay: [60], nightRate: 1e99 }), JSON.stringify({ ...TRIP, budget: 1e308 }), JSON.stringify({ text: 'x'.repeat(20_000) })];
  const values = ['x', '..', '%00', '%zz', '__proto__', 'constructor', 'x'.repeat(2000)];
  for (const name of names) {
    const [method, path] = name.split(' ');
    const { tripId, flightRef } = await store.createTrip(TRIP);
    for (const value of [...values, tripId, flightRef]) for (const body of method === 'GET' ? [undefined] : bodies) {
      const reply = await ask(path.replace(/:\w+/g, () => value), { method, body });
      assert.ok(reply.status < 500, `${name} with ${value.slice(0, 40)} and ${body?.slice(0, 60)} gave ${reply.status}`);
    }
  }
  assert.equal(errors.mock.callCount(), 0);
});

test('a budget under €1 is refused, not rounded down to nothing', async (t) => {
  const { send } = await withServer(t);
  const { status, body } = await send('POST', '/trips', { ...TRIP, budget: 0.5 });
  assert.deepEqual([status, Object.keys(body.error.fields)], [422, ['budget']]);
});

test('no request with one trip’s name reaches another trip', async (t) => {
  const { send, book, store } = await withServer(t);
  const [mine, other] = [await book(), await book()];
  for (const trip of [mine, other]) await send('PUT', `/trips/${trip.tripId}/delay`, { delay: 180 });
  const { body: plan } = await send('POST', `/trips/${other.tripId}/plans`);
  const before = await store.getTrip(other.tripId);
  for (const name of names.filter((n) => n.includes(':tripId'))) {
    const [method, path] = name.split(' ');
    const body = method === 'GET' ? undefined : { delay: 60, nightRate: 50, expectedCost: plan.cost, checkId: 'chk_1', expectedTotal: 534 };
    const { body: reply } = await send(method, path.replace(':tripId', mine.tripId).replace(':planId', plan.planId), body);
    for (const secret of [other.tripId, other.flightRef]) assert.ok(!JSON.stringify(reply).includes(secret), name);
    // The airline site knows the flight reference. It must not open the trip.
    assert.equal((await send(method, path.replace(':tripId', other.flightRef).replace(':planId', plan.planId), body)).status, 404, name);
  }
  assert.deepEqual(await store.getTrip(other.tripId), before);
  assert.ok(!JSON.stringify((await send('GET', `/flights/${other.flightRef}`)).body).includes('trp_'));
});

test('asking too often has to wait, and only for whoever did it', async (t) => {
  const clock = { time: now() };
  const ask = await serve(t, { origins: [PAGE], proxies: 1, limits: { requests: 4, trips: 2 }, now: () => clock.time, routes: createRoutes(createStore({ now }), { now }) });
  const from = (address, path = '/offers', init = {}) => ask(path, { ...init, headers: { Origin: PAGE, 'X-Forwarded-For': address } });
  const start = (address) => from(address, '/trips', { method: 'POST', body: JSON.stringify(TRIP) });
  assert.deepEqual([(await start('1.1.1.1')).status, (await start('1.1.1.1')).status], [201, 201]);
  clock.time += 45_000;
  const reply = await start('1.1.1.1');
  assert.equal(reply.status, 429);
  assert.deepEqual([(await reply.json()).error.retryAfter, reply.headers.get('access-control-allow-origin')], [15, PAGE]);
  assert.equal((await from('1.1.1.1')).status, 200);
  assert.equal((await from('1.1.1.1')).status, 429, 'every request counts');
  assert.equal((await from('9.9.9.9, 1.1.1.1')).status, 429, 'an invented address changes nothing');
  assert.equal((await from('2.2.2.2')).status, 200);
  for (let i = 0; i < 9; i++) assert.equal((await from('1.1.1.1', '/health')).status, 200);
  assert.equal((await from('1.1.1.1', '/trips', { method: 'OPTIONS' })).status, 204);
  clock.time += 15_000;
  assert.equal((await from('1.1.1.1')).status, 200);
});

test('without a proxy the header is ignored', async () => {
  const request = (header) => ({ headers: header ? { 'x-forwarded-for': header } : {}, socket: { remoteAddress: '10.0.0.1' } });
  assert.equal(readVisitor(request('1.1.1.1'), 0), '10.0.0.1');
  assert.equal(readVisitor(request('8.8.8.8, 1.1.1.1, 172.16.0.1'), 2), '1.1.1.1');
  for (const [header, proxies] of [[undefined, 1], ['1.1.1.1', 2]]) assert.equal(readVisitor(request(header), proxies), '10.0.0.1');
});

test('the memory stays small, whatever arrives', async () => {
  const limit = createLimit(1, { now: () => 0 });
  for (let i = 0; i < 10_000; i++) await limit(`v${i}`);
  assert.equal(await limit('v0') > 0, true);
  assert.equal(await limit('new'), 0);
  assert.equal(await limit('new'), 0, 'no room left to count this one, so it is let through');
  const store = createStore({ most: 2 });
  const made = [];
  for (const _ of [1, 2, 3]) made.push(await store.createTrip(TRIP));
  const there = await Promise.all(made.map(({ tripId }) => store.getTrip(tripId)));
  assert.deepEqual(there.map(Boolean), [false, true, true]);
});

test('no keys are in the code', async () => {
  const { status, stdout } = spawnSync('sh', ['tools/check-keys.sh'], { cwd: new URL('../../', import.meta.url), encoding: 'utf8' });
  assert.equal(status, 0, stdout);
});
