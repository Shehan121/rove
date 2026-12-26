import test from 'node:test';
import assert from 'node:assert/strict';
import { serve } from './serve.js';
import { createRoutes } from '../routes.js';
import { createStore } from '../store.js';

/** A server that keeps its log lines. */
const watched = async (t, options) => {
  const lines = [];
  return { lines, get: await serve(t, { log: (line) => lines.push(line), ...options }) };
};

test('each request is one line: method, address, status and time taken', async (t) => {
  const { lines, get } = await watched(t);
  await get('/offers');
  await get('/nothing', { method: 'PUT' });
  assert.match(lines[0], /^GET \/offers 200 \d+ms$/);
  assert.match(lines[1], /^PUT \/:x 404 \d+ms$/);
  assert.equal(lines.length, 2);
});

test('the question a browser asks first is logged too', async (t) => {
  const { lines, get } = await watched(t, { origins: ['https://rove.test'] });
  await get('/trips', { method: 'OPTIONS', headers: { Origin: 'https://rove.test' } });
  assert.match(lines[0], /^OPTIONS \/trips 204 \d+ms$/);
});

test('health is left out, because the host asks all the time', async (t) => {
  const { lines, get } = await watched(t);
  await get('/health');
  await get('/health?now', { method: 'OPTIONS' });
  assert.deepEqual(lines, []);
});

test('nothing in the log can open a trip', async (t) => {
  const store = createStore();
  const { lines, get } = await watched(t, { routes: createRoutes(store) });
  const secret = 'a-very-secret-word';
  const made = await (await get('/trips', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ from: 'New York', to: 'Lisbon', day: '2027-01-08', budget: 600 }) })).json();
  const trip = store.getTrip(made.tripId);
  await get(`/trips/${trip.tripId}`);
  await get(`/trips/${trip.tripId}/checks`, { method: 'POST' });
  await get(`/flights/${trip.flightRef}`);
  await get(`/trips/${trip.tripId}?who=${secret}`, { headers: { 'X-Forwarded-For': '203.0.113.9', Cookie: `name=${secret}` } });
  const log = lines.join('\n');
  for (const held of [trip.tripId, trip.flightRef, secret, '203.0.113.9', 'New York', 'Lisbon', '600']) {
    assert.ok(!log.includes(held), `the log shows ${held}:\n${log}`);
  }
  assert.deepEqual(lines.map((line) => line.replace(/ \d+ms$/, '')), [
    'POST /trips 201', 'GET /trips/:x 200', 'POST /trips/:x/checks 200', 'GET /flights/:x 200', 'GET /trips/:x 200',
  ]);
});

test('a request that is turned away or goes wrong is in the log too', async (t) => {
  t.mock.method(console, 'error', () => {});
  const routes = { 'GET /broken': () => { throw new Error('secret path'); } };
  const { lines, get } = await watched(t, { routes, origins: ['https://rove.test'], limits: { requests: 1 } });
  await get('/broken');
  await get('/broken', { headers: { Origin: 'https://elsewhere.test' } });
  await get('/broken');
  assert.deepEqual(lines.map((line) => line.replace(/ \d+ms$/, '')), ['GET /broken 500', 'GET /broken 403', 'GET /broken 429']);
});
