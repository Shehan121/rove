import test from 'node:test';
import assert from 'node:assert/strict';
import { withBookedTrip } from './booked.js';
import { describe, isFlight } from '../../demo-sites/northline/arrival.js';

test('a delay shows on the airline site and in Rove', async (t) => {
  const { send, trip } = await withBookedTrip(t);
  const flight = `/flights/${trip.flightRef}`;
  assert.deepEqual((await send('GET', flight)).body, { name: 'Northline 204', day: '2027-01-07', scheduled: 1085, landing: 1085, delay: 0 });
  const set = await send('PUT', `/trips/${trip.tripId}/delay`, { delay: 180 });
  assert.equal(set.status, 200);
  assert.deepEqual(set.body, { name: 'Northline 204', day: '2027-01-07', scheduled: 1085, landing: 1265, delay: 180 });
  const seen = (await send('GET', flight)).body;
  assert.deepEqual(seen, set.body);
  assert.ok(isFlight(seen));
  assert.equal(describe(seen).status, 'Delayed by 3 hours.');
  assert.equal((await send('GET', `/trips/${trip.tripId}`)).body.delay, 180);
});

test('six hours late lands after midnight, as in docs/api.md', async (t) => {
  const { send, trip } = await withBookedTrip(t);
  const { body } = await send('PUT', `/trips/${trip.tripId}/delay`, { delay: 360 });
  assert.deepEqual([body.day, body.landing], ['2027-01-07', 1445]);
  assert.deepEqual([describe(body).landing, describe(body).nextDay], ['00:05', 'the next day']);
});

test('one visitor’s delay never reaches another', async (t) => {
  const { send, trip, book } = await withBookedTrip(t);
  const other = await book();
  await send('PUT', `/trips/${trip.tripId}/delay`, { delay: 60 });
  assert.equal((await send('GET', `/flights/${other.flightRef}`)).body.delay, 0);
});

test('a delay is set, not added, and only a new one cancels the plan', async (t) => {
  const { send, store, trip } = await withBookedTrip(t);
  const delay = (minutes) => send('PUT', `/trips/${trip.tripId}/delay`, { delay: minutes });
  await delay(180);
  await store.updateTrip(trip.tripId, (draft) => { draft.plan = { planId: 'pln_1' }; });
  assert.equal((await delay(180)).body.landing, 1265);
  assert.equal((await store.getTrip(trip.tripId)).plan.planId, 'pln_1');
  await delay(60);
  assert.equal((await store.getTrip(trip.tripId)).plan, null);
});

test('only the three demo delays are accepted', async (t) => {
  const { send, store, trip } = await withBookedTrip(t);
  for (const body of [undefined, null, {}, { delay: '60' }, { delay: 90 }, { delay: -60 }]) {
    const reply = await send('PUT', `/trips/${trip.tripId}/delay`, body);
    assert.deepEqual([reply.status, reply.body.error.code], [400, 'bad_request']);
  }
  assert.equal((await store.getTrip(trip.tripId)).delay, null);
});

test('only a booked trip can be delayed', async (t) => {
  const { send, start, store, trip } = await withBookedTrip(t);
  await store.updateTrip(trip.tripId, (draft) => { draft.status = 'repaired'; });
  for (const { tripId } of [await start(), trip]) {
    const reply = await send('PUT', `/trips/${tripId}/delay`, { delay: 60 });
    assert.deepEqual([reply.status, reply.body.error.code], [409, 'wrong_step']);
  }
});

test('the flight reference can’t change the trip, and unknown ones are not found', async (t) => {
  const { send, trip } = await withBookedTrip(t);
  for (const [method, path] of [['PUT', `/trips/${trip.flightRef}/delay`], ['GET', `/trips/${trip.flightRef}`], ['GET', `/flights/${trip.tripId}`], ['GET', '/flights/flt_unknown']]) {
    const reply = await send(method, path, method === 'PUT' ? { delay: 60 } : undefined);
    assert.deepEqual([reply.status, reply.body.error.code], [404, 'not_found']);
  }
});
