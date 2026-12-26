// What a shared store (#92) would change: every trip request waits, so two requests can now overlap anywhere.
// A store that waits stands in for Postgres here. Its updateTrip still changes a trip all at once, as the contract asks.
import test from 'node:test';
import assert from 'node:assert/strict';
import { chooseSites } from '../../js/trust.js';
import { createLimit } from '../limits.js';
import { createRoutes } from '../routes.js';
import { createStore } from '../store.js';
import { serve } from './serve.js';

const pause = (ms) => new Promise((done) => setTimeout(done, ms));
const TRIP = { from: 'New York', to: 'Lisbon', day: '2027-01-07', budget: 600 };
const WAITS = ['createTrip', 'getTrip', 'findByFlight', 'updateTrip'];

/** The same store, but every trip request takes a moment, as one on another machine would. */
const slow = (store, ms = 4) => Object.fromEntries(Object.entries(store).map(([name, fn]) => [name, WAITS.includes(name) ? async (...args) => { await pause(ms); return fn(...args); } : fn]));

/** A server on a slow store, with one trip already checked, ready to book. The clock ticks, so a second write is easy to see. */
async function ready(t, { delay = 0 } = {}) {
  let time = Date.parse('2026-12-28T14:00:00Z');
  const now = () => (time += 1000);
  const store = slow(createStore({ now }));
  const send = await serve(t, { routes: createRoutes(store, { now }) });
  const ask = async (method, path, body) => {
    const reply = await send(path, { method, body: body === undefined ? undefined : JSON.stringify(body) });
    return { status: reply.status, body: await reply.json() };
  };
  const trip = await store.createTrip(TRIP);
  const choices = chooseSites(store.getOffers());
  await store.updateTrip(trip.tripId, (draft) => {
    draft.check = { checkId: 'chk_1', checkedAt: '2026-12-28T14:00:00Z', total: choices.reduce((sum, c) => sum + c.site.quote, 0), choices };
    draft.status = 'checked';
  });
  const path = `/trips/${trip.tripId}`;
  if (delay) {
    await ask('POST', `${path}/bookings`, { checkId: 'chk_1', expectedTotal: 534 });
    await ask('PUT', `${path}/delay`, { delay });
  }
  return { store, ask, path, tripId: trip.tripId };
}

test('two presses at once book once, however slow the store is', async (t) => {
  const { store, ask, path, tripId } = await ready(t);
  const press = () => ask('POST', `${path}/bookings`, { checkId: 'chk_1', expectedTotal: 534 });
  const both = await Promise.all([press(), press()]);
  assert.deepEqual(both.map((r) => r.status).sort(), [200, 201], 'one booked it, the other was told about it');
  assert.deepEqual(both[0].body, both[1].body, 'both visitors see the same booking');
  const saved = await store.getTrip(tripId);
  assert.equal(saved.booking.total, 534);
  assert.equal(saved.booking.bookings.length, 4, 'four bookings, not eight');
});

test('five presses at once still book once', async (t) => {
  const { store, ask, path, tripId } = await ready(t);
  const all = await Promise.all(Array.from({ length: 5 }, () => ask('POST', `${path}/bookings`, { checkId: 'chk_1', expectedTotal: 534 })));
  assert.equal(all.filter((r) => r.status === 201).length, 1, 'exactly one press did the booking');
  assert.equal(new Set(all.map((r) => r.body.bookedAt)).size, 1, 'and they all show that one');
  assert.equal((await store.getTrip(tripId)).booking.bookings.length, 4);
});

test('two approvals at once approve once', async (t) => {
  const { store, ask, path, tripId } = await ready(t, { delay: 180 });
  const { body: plan } = await ask('POST', `${path}/plans`);
  const approve = () => ask('POST', `${path}/plans/${plan.planId}/approval`, { expectedCost: plan.cost });
  const both = await Promise.all([approve(), approve()]);
  for (const reply of both) assert.equal(reply.status, 200);
  assert.deepEqual(both[0].body.receipt, both[1].body.receipt, 'one receipt, not two');
  const saved = await store.getTrip(tripId);
  assert.equal(saved.status, 'repaired');
  assert.equal(saved.receipt.planId, plan.planId);
  // The clock ticks, so a second approval would leave a later time here than the one both visitors were shown.
  assert.deepEqual(saved.receipt, both[0].body.receipt, 'the trip keeps the receipt they saw');
});

test('a trip booked while the sites were read is not checked again', async (t) => {
  const { store, ask, path, tripId } = await ready(t);
  await ask('POST', `${path}/bookings`, { checkId: 'chk_1', expectedTotal: 534 });
  const { status, body } = await ask('POST', `${path}/checks`);
  assert.deepEqual([status, body.error.code], [409, 'wrong_step']);
  assert.equal((await store.getTrip(tripId)).check.checkId, 'chk_1', 'the checks it was booked from are untouched');
});

test('a change that cancels saves nothing and gives back the trip as it is', async () => {
  const store = createStore();
  const trip = await store.createTrip(TRIP);
  const same = await store.updateTrip(trip.tripId, (draft) => { draft.status = 'booked'; return false; });
  assert.deepEqual(same, trip);
  assert.deepEqual(await store.getTrip(trip.tripId), trip);
  assert.equal(await store.updateTrip('trp_unknown', () => {}), null, 'and no trip means no answer');
});

test('counting waits, so a shared count can take its place', async () => {
  const limit = createLimit(2, { now: () => 0 });
  const waits = await Promise.all([limit('a'), limit('a'), limit('a'), limit('b')]);
  assert.deepEqual([waits[0], waits[1], waits[3]], [0, 0, 0]);
  assert.ok(waits[2] > 0, 'the third from one visitor waits');
});
