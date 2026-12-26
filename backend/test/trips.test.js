import test from 'node:test';
import assert from 'node:assert/strict';
import { serve } from './serve.js';
import { createRoutes } from '../routes.js';
import { createStore } from '../store.js';

const now = () => Date.parse('2026-12-28T14:00:00Z');
const answers = { from: 'New York (JFK)', to: 'lisbon', day: '2027-01-07', budget: 600 };

async function open(t) {
  const store = createStore({ now });
  const send = await serve(t, { routes: createRoutes(store, { now }) });
  const post = (path, body) => send(path, { method: 'POST', body: typeof body === 'string' ? body : JSON.stringify(body) });
  return { store, send, post, begin: async (change) => post('/trips', { ...answers, ...change }) };
}

test('a trip can be started, read and reset', async (t) => {
  const { store, send, post, begin } = await open(t);
  const reply = await begin();
  const trip = await reply.json();
  assert.equal(reply.status, 201);
  assert.match(trip.tripId, /^trp_[0-9a-f]{32}$/);
  assert.match(trip.flightRef, /^flt_[0-9a-f]{32}$/);
  assert.deepEqual(Object.keys(trip), ['tripId', 'flightRef', 'status', 'request', 'stops', 'expires', 'demo']);
  assert.deepEqual([trip.status, trip.expires, trip.demo], ['planned', '2026-12-29T14:00:00Z', true]);
  assert.deepEqual(trip.request, { from: 'New York', to: 'Lisbon', day: '2027-01-07', budget: 600 });

  await store.updateTrip(trip.tripId, (draft) => { draft.status = 'booked'; draft.delay = 60; });
  const read = await (await send(`/trips/${trip.tripId}`)).json();
  assert.deepEqual(read, { ...trip, status: 'booked', check: null, booking: null, delay: 60, plan: null, receipt: null });

  const reset = await post(`/trips/${trip.tripId}/reset`);
  assert.equal(reset.status, 200);
  assert.deepEqual(await reset.json(), trip);
});

test('personal details are never kept or sent back', async (t) => {
  const { store, begin } = await open(t);
  const text = await (await begin({ name: 'Ada', email: 'ada@example.com', card: '4242 4242' })).text();
  const kept = JSON.stringify(await store.getTrip(JSON.parse(text).tripId));
  for (const detail of ['Ada', 'ada@example.com', '4242 4242']) assert.ok(!text.includes(detail) && !kept.includes(detail));
});

test('answers that need a change are named, as on the form', async (t) => {
  const { begin } = await open(t);
  const reply = await begin({ from: 'Paris', budget: 0 });
  assert.equal(reply.status, 422);
  const { error } = await reply.json();
  assert.equal(error.code, 'invalid_fields');
  assert.deepEqual(error.fields, { from: 'This demo can only book from New York (JFK).', budget: 'Add a budget of at least €1.' });
});

test('days are one day looser at each end than the form', async (t) => {
  const { begin } = await open(t);
  // 331 days after 28 December 2026 is 24 November 2027.
  for (const [day, status] of [['2026-12-27', 422], ['2026-12-28', 201], ['2026-12-29', 201], ['2027-11-24', 201], ['2027-11-25', 422], ['2027-02-30', 422]]) {
    assert.equal((await begin({ day })).status, status, day);
  }
  const { error } = await (await begin({ day: '2026-12-28', from: 'Paris' })).json();
  assert.deepEqual(Object.keys(error.fields), ['from']);
});

test('a request that makes no sense is refused', async (t) => {
  const { post } = await open(t);
  for (const body of ['', '{', 'null', '[]', '{"from":1}', { ...answers, budget: '600' }, { ...answers, extra: 'x'.repeat(20000) }]) {
    const reply = await post('/trips', body);
    assert.equal(reply.status, 400);
    assert.equal((await reply.json()).error.code, 'bad_request');
  }
});

test('an unknown trip is not found', async (t) => {
  const { send, post } = await open(t);
  for (const reply of [await send('/trips/trp_unknown'), await send('/trips/'), await post('/trips/trp_unknown/reset')]) {
    assert.equal(reply.status, 404);
    assert.equal((await reply.json()).error.code, 'not_found');
  }
});
